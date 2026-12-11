const allowedOrigin = "https://fieldnote45.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

type Envelope = {
  status?: string;
  data?: Record<string, any>;
  error?: string | null;
  reason_code?: string | null;
  as_of?: string;
  cached_at?: string;
  source?: string;
  stale?: boolean;
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function safeNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function inCrore(value: unknown): number | null {
  const amount = safeNumber(value);
  return amount === null ? null : amount / 10_000_000;
}

function asPercent(value: unknown): number | null {
  const fraction = safeNumber(value);
  return fraction === null ? null : fraction * 100;
}

function userIdFromVerifiedJwt(request: Request): string | null {
  // Supabase's Edge Function gateway verifies the JWT before this handler runs.
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")));
    if (claims.role !== "authenticated" || !claims.sub || Number(claims.exp) * 1000 <= Date.now()) return null;
    return String(claims.sub);
  } catch (_) {
    return null;
  }
}

async function providerGet(path: string, key: string): Promise<Envelope> {
  const response = await fetch(`https://mcp.dalalos.in/v1${path}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json().catch(() => null) as Envelope | null;
  if (!response.ok || !body || body.status !== "success" || !body.data) {
    const code = body?.reason_code || `http_${response.status}`;
    const safeMessage = response.status === 401 ? "The DalalOS key is missing or invalid. Add it as the DALALOS_API_KEY Supabase secret." :
      response.status === 402 ? "The DalalOS monthly API credits are used up." :
      response.status === 403 ? "The DalalOS plan does not allow this request." :
      response.status === 429 ? "DalalOS is rate-limiting requests. Try again later." :
      (body?.error || `DalalOS returned ${response.status}.`);
    throw new Error(`${code}: ${safeMessage}`);
  }
  return body;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.headers.get("Origin") !== allowedOrigin) return reply({ error: "This Fieldnote address is not allowed to use the fundamentals service." }, 403);
  if (request.method !== "POST") return reply({ error: "Use POST to request company fundamentals." }, 405);

  const userId = userIdFromVerifiedJwt(request);
  const allowedUserId = Deno.env.get("FIELDNOTE_ALLOWED_USER_ID");
  if (!userId || !allowedUserId || userId !== allowedUserId) {
    return reply({ error: "This account is not enabled for the private fundamentals service." }, 403);
  }

  const apiKey = Deno.env.get("DALALOS_API_KEY");
  if (!apiKey) return reply({ error: "Add the DALALOS_API_KEY secret to the Supabase project to enable fundamentals." }, 503);

  let input: { ticker?: string };
  try { input = await request.json(); }
  catch (_) { return reply({ error: "The ticker request was not valid JSON." }, 400); }
  const ticker = String(input.ticker || "").trim().toUpperCase();
  const symbol = ticker.replace(/\.(NS|BO)$/i, "");
  if (!/^[A-Z0-9&.-]{1,24}$/.test(symbol)) return reply({ error: "Choose a valid NSE or BSE stock first." }, 400);

  const encoded = encodeURIComponent(symbol);
  const results = await Promise.allSettled([
    providerGet(`/stocks/${encoded}/profile`, apiKey),
    providerGet(`/stocks/${encoded}/financials?period_type=quarterly&limit=1&statement_type=auto`, apiKey),
    providerGet(`/stocks/${encoded}/shareholding?limit=1`, apiKey),
  ]);
  const profile = results[0].status === "fulfilled" ? results[0].value : null;
  const financials = results[1].status === "fulfilled" ? results[1].value : null;
  const shareholding = results[2].status === "fulfilled" ? results[2].value : null;
  if (!profile && !financials && !shareholding) {
    const failure = results.find((item): item is PromiseRejectedResult => item.status === "rejected");
    return reply({ error: failure?.reason instanceof Error ? failure.reason.message : "No fundamentals were returned." }, 502);
  }

  const identity = profile?.data?.identity || {};
  const market = profile?.data?.market || {};
  const latest = financials?.data?.periods?.[0] || {};
  const income = latest.income || {};
  const balance = latest.balance_sheet || {};
  const ratios = latest.ratios || {};
  const growth = financials?.data?.growth || {};
  const holding = shareholding?.data?.periods?.[0] || {};
  const fields: Record<string, number | string | null> = {
    sector: identity.sector || identity.industry ? [identity.sector, identity.industry].filter(Boolean).join(" / ") : null,
    marketCap: inCrore(market.market_cap),
    revenue: inCrore(income.revenue ?? income.revenue_from_operations),
    reportingPeriod: latest.fiscal_label || latest.period_end || null,
    sourceUrl: latest.source_document_url || null,
    revenueGrowth: asPercent(growth.revenue?.yoy),
    operatingProfit: inCrore(income.operating_income),
    operatingMargin: asPercent(ratios.operating_margin),
    netProfit: inCrore(income.net_income_owners ?? income.net_income),
    netProfitGrowth: asPercent(growth.net_income?.yoy),
    eps: safeNumber(income.eps_adjusted ?? income.eps),
    roe: asPercent(market.bse_reported?.roe),
    debtToEquity: safeNumber(balance.total_debt) !== null && safeNumber(balance.stockholders_equity) > 0
      ? safeNumber(balance.total_debt)! / safeNumber(balance.stockholders_equity)!
      : null,
    promoterHolding: safeNumber(holding.promoter_pct),
    fiiHolding: safeNumber(holding.fii_pct),
    diiHolding: safeNumber(holding.dii_pct),
    pe: safeNumber(market.pe),
    pb: safeNumber(market.pb),
    evEbitda: safeNumber(market.ev_to_ebitda ?? market.ev_ebitda),
  };

  const marketAsOf = market.trade_date || profile?.as_of || null;
  const filingAsOf = latest.period_end || financials?.as_of || null;
  const shareholdingAsOf = holding.period_end || shareholding?.as_of || null;
  const filledCount = Object.values(fields).filter(value => value !== null && value !== "").length;
  if (!filledCount) return reply({ error: "No matching fundamentals were available for this ticker." }, 404);

  return reply({
    fields,
    provider: "DalalOS",
    retrievedAt: new Date().toISOString(),
    marketAsOf,
    filingAsOf,
    shareholdingAsOf,
    filingSource: financials?.source || null,
    stale: Boolean(profile?.stale || financials?.stale || shareholding?.stale),
    partial: results.some(result => result.status === "rejected"),
  });
});

