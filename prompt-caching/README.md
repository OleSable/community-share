# Prompt Caching Skill

Cut your LLM input-token cost by up to ~90% on the reused part of your prompt (about **85% overall** in a real run) with one structural change: cache the stable part of every call.

This folder is a **sanitized, drop-in** version of a caching setup that has been measured in production. All project-specific content has been removed and replaced with `PUT YOUR ... HERE` markers.

## What it is

Every LLM call = **stable prefix** (instructions, rules, examples, reference data) + **volatile body** (the one item you are processing). Prompt caching stores the stable prefix after the first call, and later calls read it from cache at ~10% of the normal input price.

## The one rule

**Everything reusable goes in the cached `system` prefix. Everything per-item goes in the `user` body. The `system` prefix must be byte-identical across calls in a run,** or the cache misses.

```
   call 1:  [ system: big stable prefix  (WRITE to cache, ~1.25x) ] + [ user: item #1 ]
   call 2:  [ system: SAME stable prefix (READ from cache, ~0.1x) ] + [ user: item #2 ]
   call 3:  [ system: SAME stable prefix (READ from cache, ~0.1x) ] + [ user: item #3 ]
             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is where the savings come from
```

## Files

- **`cached-llm.ts`**: the adapter. ~50 lines. Wraps the Messages API, marks the system block as cacheable, and logs the cache numbers. Put your model id + API key at the top.
- **`probe-cache.ts`**: the measurement tool. Proves caching engages for your model and finds the minimum cacheable prefix size (below it, caching fails silently).

## How to use (3 steps)

1. **Configure.** Open `cached-llm.ts`, set `MODEL` to your model id, and make sure your API key is available (the SDK reads `ANTHROPIC_API_KEY` by default).
2. **Split your prompt.** Put your rubric, rules, examples, and any reference data in `system`. Put only the per-item content in `user`. Call `complete({ system, user, cacheSystem: true })`.
3. **Verify.** Run `npx tsx probe-cache.ts`. You want `ENGAGEMENT: PASS` and a `CACHED` row at the size your real prefix will be.

## Gotchas (the things that silently cost you money)

- **Byte-identical prefix.** No timestamps, ids, counters, or reordered examples in the `system` block. Any drift = cache miss = full price.
- **Minimum size.** There is a floor below which nothing caches. The probe finds it. Size your stable prefix comfortably above it.
- **Silent failure.** If the prefix is too small or not identical, you do not get an error, you just quietly pay full price. The only tell is `cache_read` staying at 0. Watch it.
- **Cache lifetime.** The cache is short-lived (a few minutes of idle). It is for bursts of calls that share a prefix, not for once-a-day calls.
- **Sampling params.** Some newer models reject `temperature`/`top_p`/`top_k` with a 400. If yours does, leave them unset (see the note in `cached-llm.ts`).

## Caching economics (the real numbers)

These are the standard Anthropic prompt-caching rates, shown as multiples of a model's base input price so the ratios are clear. Check current pricing for your model, the multiples are what matter.

| Operation | Cost vs. base input | What it means |
|---|---|---|
| Cache **read** | **0.1x** | the ~90% saving lives here |
| 5-minute TTL **write** | 1.25x | small one-time premium to store the prefix |
| 1-hour TTL **write** | 2.0x | larger premium, longer-lived cache |
| Output | not cacheable | generation is billed normally |

Key numbers and rules:

- **Minimum cacheable prefix: 512 tokens** (Claude API; 1,024 on Bedrock). Below it, nothing caches, and it fails silently. Size your stable prefix comfortably above this.
- **Break-even.** A 5-minute write pays for itself after **one** cache read; a 1-hour write after **two**. Zero-reuse penalty: +25% on an unused 5-minute write, +100% on an unused 1-hour write.
- **The TTL trap (this one bites people).** The 5-minute cache is the default, but if your calls are more than 5 minutes apart, every call re-writes the prefix and you get a ~25% **overage instead of a saving**. If your cadence has gaps over 5 minutes (anything human-in-the-loop), use the **1-hour TTL**. Worked example: a flow with 8-minute gaps was *losing* 25% on the 5-minute TTL; the 1-hour TTL turned it into **77% savings**.
- **Batch stacking.** Cache reads inside a Batch job get an extra 50% off (down to 0.05x of base input). Ideal for bulk, non-urgent runs.
- **Structure for cache hits.** Order the stable prefix first: tools, then system, then static context/examples. Put the volatile content (the user turn, retrieved chunks that change) **last**, and place `cache_control` on the **last block of the stable prefix**. Never reorder or edit anything above that point, it invalidates the cache from there down.
- **Worked example (why it matters).** A 50-iteration agent loop reusing a 200K-token prefix: about **$100 uncached to about $12 cached, roughly 88% saved**. That is where the "~85%" comes from.
- **Tokenizer note.** Some newer models count tokens ~30 to 35% higher than older ones. Re-baseline your token and cost estimates when you migrate.

Source: Anthropic prompt-caching documentation (rates and the 512-token floor) plus published caching-economics worked examples.

## What to replace (your info goes here)

Search the files for `PUT YOUR` and fill in:
- your model id,
- your API key handling,
- your own stable prefix (the rubric/examples/reference data that used to be our project's).

Nothing else is project-specific.
