// probe-cache.ts
// Proves prompt caching ENGAGES for your model and measures the MINIMUM cacheable
// prefix size ("cacheable floor"). Below the floor, caching fails SILENTLY: you pay
// full price and cache_read stays 0. Worth running once per model.
//
// Run:  npx tsx probe-cache.ts        (needs your API key available; see cached-llm.ts)

import { complete } from './cached-llm';

// A byte-stable filler so the system prefix is IDENTICAL across calls. No timestamps,
// ids, or random content, that would break the cache and hide the result.
const UNIT = 'Stable filler sentence used only to size a cacheable prefix for measurement. ';
const prefixOfChars = (n: number): string => {
  let s = '';
  while (s.length < n) s += UNIT;
  return s.slice(0, n);
};

async function call(system: string, tag: string) {
  const { usage } = await complete({
    system,
    user: `Reply with the single word OK. (${tag})`, // tiny volatile body, kept OUT of the cached prefix
    maxTokens: 16,
    cacheSystem: true,
    label: tag,
  });
  return usage;
}

async function main() {
  // 1) ENGAGEMENT: two identical large prefixes. Call 2 must report cache_read > 0.
  const prefix = prefixOfChars(24000) + '\n\nYou are a caching probe. Answer with OK only.';
  await call(prefix, 'engage-1');
  const second = await call(prefix, 'engage-2');
  console.log(second.cache_read_input_tokens > 0 ? '\nENGAGEMENT: PASS' : '\nENGAGEMENT: FAIL (cache not holding)');

  // 2) FLOOR SWEEP: the smallest prefix whose 2nd call shows cache_read > 0.
  //    (~4 characters is roughly 1 token.)
  console.log('\nCacheable-floor sweep:');
  for (const chars of [400, 800, 1200, 1600, 2400, 4000]) {
    const p = prefixOfChars(chars) + '\n\nCaching probe prefix. Answer OK.';
    await call(p, `sweep-${chars}-a`);
    const b = await call(p, `sweep-${chars}-b`);
    const status =
      b.cache_read_input_tokens > 0 ? 'CACHED'
      : (b.cache_creation_input_tokens === 0 && b.cache_read_input_tokens === 0) ? 'silent-no-cache'
      : 'no-read';
    console.log(`  chars=${chars} (~${Math.round(chars / 4)} tokens) -> ${status}`);
  }
  console.log('\nSize your real stable prefix comfortably above the smallest CACHED size above.');
}

main().catch((e) => { console.error(e); process.exit(1); });
