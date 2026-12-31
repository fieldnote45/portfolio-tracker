import { feedbackHandler } from './handler.mjs';

Deno.serve(feedbackHandler((name: string) => Deno.env.get(name)));
