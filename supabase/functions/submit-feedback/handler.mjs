// Verify the session transiently. No user data or user token reaches the feedback RPC.
export function feedbackHandler(env, send = fetch) {
  const origin = env('FEEDBACK_ORIGIN');
  const headers = {
    'Access-Control-Allow-Origin': origin || 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, authorization',
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json'
  };
  const reply = (status, saved = false) => Response.json({saved}, {status, headers});
  let attempts = [];
  return async request => {
    if (!origin || request.headers.get('origin') !== origin) return reply(403);
    if (request.method === 'OPTIONS') return new Response(null, {status:204, headers});
    if (request.method !== 'POST') return reply(405);
    if (env('FEEDBACK_ENABLED') !== 'true') return reply(503);
    // Cheap isolate-local burst guard. SQL enforces the shared rolling limits.
    const now = Date.now();
    attempts = attempts.filter(t => now - t < 60000);
    if (attempts.length >= 60) return reply(429);
    attempts.push(now);
    const bearer = request.headers.get('authorization') || '';
    if (!/^Bearer [^\s,]+$/i.test(bearer)) return reply(401);
    try {
      const auth = await send(env('SUPABASE_URL') + '/auth/v1/user', {
        headers: {apikey:env('SUPABASE_ANON_KEY'), Authorization:bearer},
        redirect:'error', signal:AbortSignal.timeout(5000)
      });
      if (!auth.ok) return reply(auth.status >= 500 ? 503 : 401);
      const user = await auth.json();
      if (!user?.id || user.role !== 'authenticated' || user.is_anonymous !== false) return reply(401);
    } catch { return reply(503); }
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return reply(415);
    let input;
    try {
      const reader = request.body?.getReader();
      if (!reader) return reply(400);
      const buffer = new Uint8Array(4096);
      let size = 0;
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        if (size + value.length > buffer.length) {
          void reader.cancel().catch(() => {});
          return reply(413);
        }
        buffer.set(value,size);
        size += value.length;
      }
      input = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,size)));
    } catch { return reply(400); }
    if (!input || Object.keys(input).length !== 2 ||
        !['bug','suggestion','confusing feature'].includes(input.category) ||
        typeof input.message !== 'string' || !input.message.trim() ||
        [...input.message].length > 500 || /[\u0000\uD800-\uDFFF]/u.test(input.message)) return reply(400);

    try {
      const key = env('SUPABASE_SERVICE_ROLE_KEY');
      if (!key) return reply(503);
      const result = await send(env('SUPABASE_URL') + '/rest/v1/rpc/receive_feedback', {
        method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
        headers:{apikey:key, Authorization:'Bearer ' + key, 'Content-Type':'application/json'},
        body:JSON.stringify({p_category:input.category,p_message:input.message.trim()})
      });
      if (!result.ok) return reply(503);
      switch (await result.json()) {
        case 'saved': return reply(201,true);
        case 'limited': return reply(429);
        case 'duplicate': return reply(409);
        case 'invalid': return reply(400);
        default: return reply(503);
      }
    } catch { return reply(503); }
  };
}
