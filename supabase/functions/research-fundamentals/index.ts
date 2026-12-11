const allowedOrigin = "https://fieldnote45.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

type JsonObject = Record<string, unknown>;
type McpEnvelope = { result?: JsonObject; error?: { message?: string } };
const responseCache = new Map<string, { expiresAt: number; body: JsonObject }>();

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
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

async function mcpCall(id: number, name: string, args: JsonObject): Promise<JsonObject> {
  const response = await fetch("https://cityfort.in/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await response.text();
  if (!response.ok) {
    if (response.status === 429) throw new Error("Cityfort is temporarily rate-limiting lookups. Wait a minute, then try again.");
    throw new Error(`Cityfort returned ${response.status}. Try again later.`);
  }
  let body: McpEnvelope;
  try { body = JSON.parse(text) as McpEnvelope; }
  catch (_) { throw new Error("Cityfort returned an unreadable response."); }
  if (body.error) throw new Error(body.error.message || "Cityfort could not complete the lookup.");
  if (!body.result) throw new Error("Cityfort returned no company data.");
  return body.result;
}

function decodeToolResult(result: JsonObject): JsonObject {
  if (result.structuredContent && typeof result.structuredContent === "object") {
    return result.structuredContent as JsonObject;
  }
  const content = Array.isArray(result.content) ? result.content as Array<JsonObject> : [];
  for (const item of content) {
    if (typeof item.text !== "string") continue;
    try {
      const parsed = JSON.parse(item.text);
      if (parsed && typeof parsed === "object") return parsed as JsonObject;
    } catch (_) { /* MCP may include a human-readable text block before structured data. */ }
  }
  return result;
}

function findObjects(value: unknown, predicate: (candidate: JsonObject) => boolean, out: JsonObject[] = []): JsonObject[] {
  if (!value || typeof value !== "object") return out;
  if (Array.isArray(value)) {
    for (const item of value) findObjects(item, predicate, out);
    return out;
  }
  const candidate = value as JsonObject;
  if (predicate(candidate)) out.push(candidate);
  for (const nested of Object.values(candidate)) findObjects(nested, predicate, out);
  return out;
}

function safeNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.headers.get("Origin") !== allowedOrigin) return reply({ error: "This Fieldnote address is not allowed to use the fundamentals service." }, 403);
  if (request.method !== "POST") return reply({ error: "Use POST to request company fundamentals." }, 405);
  if (!userIdFromVerifiedJwt(request)) return reply({ error: "Sign in to load company fundamentals." }, 401);

  let input: { ticker?: string };
  try { input = await request.json(); }
  catch (_) { return reply({ error: "The ticker request was not valid JSON." }, 400); }
  const ticker = String(input.ticker || "").trim().toUpperCase();
  const symbol = ticker.replace(/\.(NS|BO)$/i, "");
  if (!/^[A-Z0-9&.-]{1,24}$/.test(symbol)) return reply({ error: "Choose a valid NSE or BSE stock first." }, 400);

  const cached = responseCache.get(symbol);
  if (cached && cached.expiresAt > Date.now()) return reply(cached.body);

  try {
    const rawSearch = await mcpCall(1, "search_companies", { query: symbol });
    const search = decodeToolResult(rawSearch);
    const matches = findObjects(search, (candidate) => typeof candidate.slug === "string" && typeof candidate.ticker === "string");
    const match = matches.find((candidate) => String(candidate.ticker).toUpperCase() === symbol) ||
      matches.find((candidate) => String(candidate.name || "").toUpperCase() === symbol);
    if (!match || typeof match.slug !== "string") {
      return reply({ error: "Cityfort does not currently cover this company. Fundamentals are available for a limited set of Indian listed companies." }, 404);
    }

    const rawCompany = await mcpCall(2, "get_company", { slug: match.slug });
    const companyResult = decodeToolResult(rawCompany);
    const candidates = findObjects(companyResult, (candidate) =>
      typeof candidate.ticker === "string" && ("revenue" in candidate || "netProfit" in candidate || "annual" in candidate));
    const company = candidates.find((candidate) => String(candidate.ticker).toUpperCase() === symbol) || candidates[0];
    if (!company) return reply({ error: "Cityfort found the company but returned no fundamentals." }, 502);

    const annual = Array.isArray(company.annual) ? company.annual as Array<JsonObject> : [];
    const latestAnnual = annual.find((period) => period.fy === company.fy) || annual[0] || {};
    const sourceUrl = typeof company.url === "string" ? company.url : `https://cityfort.in/stocks/${encodeURIComponent(String(company.slug || match.slug))}`;
    const fields: Record<string, number | string | null> = {
      sector: [company.sector, company.industry].filter((value) => typeof value === "string" && value).join(" / ") || null,
      reportingPeriod: typeof company.fy === "string" ? company.fy : null,
      sourceUrl,
      revenue: safeNumber(company.revenue),
      revenueGrowth: safeNumber(company.revenueGrowthPct),
      netProfit: safeNumber(company.netProfit),
      netProfitGrowth: safeNumber(company.netProfitGrowthPct),
      eps: safeNumber(latestAnnual.eps),
      roe: safeNumber(company.returnOnEquityPct),
      debtToEquity: safeNumber(company.debtToEquity),
      promoterHolding: safeNumber(company.promoterPct),
      // Cityfort does not supply market cap, price, P/E, P/B, EV/EBITDA, FII/DII,
      // or an operating-profit figure. Those must stay blank rather than be guessed.
    };
    const filledCount = Object.values(fields).filter((value) => value !== null && value !== "").length;
    if (!filledCount) return reply({ error: "No fundamentals were available for this company." }, 404);

    const responseBody: JsonObject = {
      fields,
      provider: "Cityfort",
      providerUrl: sourceUrl,
      attribution: "Data: Cityfort",
      termsUrl: "https://cityfort.in/api-terms",
      retrievedAt: new Date().toISOString(),
      filingAsOf: company.fy || company.lastUpdated || null,
      balanceSheetAsOf: company.balanceSheetAsOf || null,
      shareholdingAsOf: company.ownershipAsOf || null,
      dataUpdatedAt: company.lastUpdated || null,
      stale: false,
      partial: false,
      disclaimer: "For learning only. Check the cited company filing; this is not investment advice.",
    };
    if (responseCache.size >= 500) responseCache.delete(responseCache.keys().next().value!);
    responseCache.set(symbol, { expiresAt: Date.now() + 12 * 60 * 60 * 1000, body: responseBody });
    return reply(responseBody);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The public fundamentals source could not be reached.";
    return reply({ error: message }, 502);
  }
});

