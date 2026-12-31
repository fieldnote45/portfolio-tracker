import { feedbackHandler } from './handler.mjs';

// Only this reviewed deployment defaults to enabled. Environment overrides win.
const production = Deno.env.get('SUPABASE_URL') === 'https://hcpvwqmlcglfvwkhtjsf.supabase.co';
const defaults: Record<string, string> = production ? {
  FEEDBACK_ORIGIN: 'https://fieldnote45.github.io',
  FEEDBACK_ENABLED: 'true',
} : {};

Deno.serve(feedbackHandler((name: string) => Deno.env.get(name) ?? defaults[name]));
