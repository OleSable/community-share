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

## What to replace (your info goes here)

Search the files for `PUT YOUR` and fill in:
- your model id,
- your API key handling,
- your own stable prefix (the rubric/examples/reference data that used to be our project's).

Nothing else is project-specific.
