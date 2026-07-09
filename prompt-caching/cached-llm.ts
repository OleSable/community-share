// cached-llm.ts
// A minimal wrapper around the Anthropic Messages API that turns on PROMPT CACHING.
//
// The whole point: your big, stable instructions are sent once and READ FROM CACHE on
// every later call (cached reads bill at ~10% of a normal input token), so a run that
// reuses the same prefix saves up to ~90% on that part (about 85% overall for us).
//
// HOW TO USE (see README.md):
//   1. Set MODEL below and make your API key available.
//   2. Call complete({ system: <STABLE prefix>, user: <VOLATILE per-item body>, cacheSystem: true }).
//   3. Keep `system` BYTE-IDENTICAL across calls; keep every per-item detail in `user`.

import Anthropic from '@anthropic-ai/sdk';

// PUT YOUR API KEY HERE, or leave this and set the ANTHROPIC_API_KEY env var (the default).
const anthropic = new Anthropic({ /* apiKey: process.env.ANTHROPIC_API_KEY */ });

// PUT YOUR MODEL HERE: any current Claude model id (a Haiku / Sonnet / Opus id, etc.).
export const MODEL = 'PUT-YOUR-CLAUDE-MODEL-ID-HERE';

export type CompletionRequest = {
  system: string;        // the STABLE prefix: instructions, rules, examples, reference data
  user: string;          // the VOLATILE per-item body: the thing you are processing THIS call
  maxTokens: number;
  cacheSystem?: boolean; // set true to cache the system prefix
  model?: string;
  temperature?: number;  // optional, see the note in samplingSpread() below
  label?: string;        // optional log tag
};

export type Usage = {
  input_tokens: number;
  cache_creation_input_tokens: number; // tokens WRITTEN to cache (first call, ~1.25x)
  cache_read_input_tokens: number;     // tokens READ from cache (later calls, ~0.1x)  <-- the savings
};

// THE ONE IMPORTANT LINE: attach cache_control to the stable system text so the provider
// caches it. Everything reusable belongs here; nothing per-item does.
function systemBlockFor(req: CompletionRequest) {
  return req.cacheSystem
    ? [{ type: 'text' as const, text: req.system, cache_control: { type: 'ephemeral' as const } }]
    : [{ type: 'text' as const, text: req.system }];
}

// Some newer Claude models REJECT sampling params (temperature/top_p/top_k) with a 400.
// If your model does, leave temperature unset. This helper forwards it only when given.
// PUT YOUR MODEL'S RULE HERE if needed (e.g. strip params for a specific model id).
function samplingSpread(req: CompletionRequest): { temperature?: number } {
  return req.temperature !== undefined ? { temperature: req.temperature } : {};
}

export async function complete(req: CompletionRequest): Promise<{ text: string; usage: Usage }> {
  const model = req.model ?? MODEL;

  const res = await anthropic.messages.create({
    model,
    max_tokens: req.maxTokens,
    ...samplingSpread(req),
    system: systemBlockFor(req),
    messages: [{ role: 'user', content: req.user }],
  });

  const u = res.usage as { input_tokens: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number };
  const usage: Usage = {
    input_tokens: u.input_tokens,
    cache_creation_input_tokens: u.cache_creation_input_tokens ?? 0,
    cache_read_input_tokens: u.cache_read_input_tokens ?? 0,
  };

  // Watch these numbers. On call 2 and after, you want cache_read_input_tokens > 0.
  if (req.label) {
    console.log(`[${req.label}] input=${usage.input_tokens} cache_write=${usage.cache_creation_input_tokens} cache_read=${usage.cache_read_input_tokens}`);
  }

  // Concatenate all text blocks (some models emit a thinking block first, so content[0] is not always the answer).
  const text = res.content.filter(b => b.type === 'text').map(b => (b as { text: string }).text).join('');
  return { text, usage };
}
