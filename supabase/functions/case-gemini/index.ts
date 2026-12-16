import { createHandler } from './handler.ts';

const publishableKeys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}');

Deno.serve(createHandler({
  supabaseUrl: Deno.env.get('SUPABASE_URL'),
  supabaseKey: publishableKeys.default || Deno.env.get('SUPABASE_ANON_KEY'),
  geminiKey: Deno.env.get('GEMINI_API_KEY'),
  model: Deno.env.get('GEMINI_MODEL') || 'gemini-3.1-flash-lite',
}));
