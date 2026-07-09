# Community post: prompt caching (ready to paste)

**Suggested title:** How we cut our LLM token bill by ~85% with one idea: prompt caching

---

Hi ladies!

Sharing something that saved us a lot of money this month, because this is exactly the kind of thing we should be passing around.

If you build anything on top of an LLM and you send it the same big instructions over and over, you are probably paying full price for those instructions every single time. You do not have to.

The idea is **prompt caching**. You split every call into two parts:

1. **The stable part** that never changes between calls: your instructions, your rules, your examples, your reference data. This goes in the system prompt, and you mark it as cacheable.
2. **The volatile part** that changes every call: the actual item you are processing right now. This goes in the user message.

The provider stores the stable part after the first call. Every call after that reads it from cache instead of reprocessing it. Cached reads are billed at roughly 10% of a normal input token. So if most of your prompt is that stable block (and it usually is), your input cost on it drops by up to ~90%. Across a real run it came out to about **85% saved** for us.

**Three things that make or break it:**

- **The stable block must be byte-identical between calls.** One character different (a timestamp, an id, a reordered example) and the cache misses. Keep every per-item detail out of it.
- **There is a minimum size.** Below a certain number of tokens the provider will not cache at all, and it fails silently. You just pay full price and never know. Measure it once for your model.
- **Always read the usage numbers the API returns.** You want cache_read going up on the second call. If it stays zero, your cache is not engaging.

I packaged the whole thing as a tiny drop-in skill so you do not have to figure it out from scratch:

- A short **adapter** that wraps the API call, marks the stable block as cacheable, and logs the cache numbers for you.
- A little **probe script** that proves caching is engaging and finds the minimum cacheable size for your model, so you never silently pay full price.

Everything project-specific is stripped out and replaced with clear `PUT YOUR ... HERE` markers, so you drop in your own prompt and go.

If it saves you even a little, pay it forward and share your own wins here. That is what this community is for.

---

*Note: written model-neutral on purpose. If your community is Claude-heavy you can say Claude; the same idea works on any provider that supports prompt caching.*
