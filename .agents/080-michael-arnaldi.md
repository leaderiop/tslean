# 080 — Michael Arnaldi

**Cluster:** C10 — TypeScript & Effect ecosystem
**Roster role:** Effect creator
**PRD anchors:** §5 why Effect is viable, §25 model, §26 services

## Why this engineer
Arnaldi designed the `Effect<A, E, R>` model, Context, and Layers being formalized. The PRD's entire thesis — that Effect's structure narrows the semantic problem — rests on his design; the runtime's actual semantics are the spec the Lean model must match.

## References for Effect Lean
**Key works**
- [The Origin Story (Effect Days 2024)](https://www.youtube.com/watch?v=7sJc3Z4mh1w) — YouTube (Effect community channel), 2024. First-person account of Effect's design goals — why services/Context/Layer exist, which the extractor must model.
- [Effect: A Functional Foundation For TypeScript](https://www.youtube.com/watch?v=BHuY6w9ed5o) — YouTube, 2024. Systematic tour of core primitives (Effect.succeed, flatMap, gen, error channels) — direct extraction targets.
- [Building Effect 4.0 (Effect Days 2025)](https://www.youtube.com/watch?v=nyvB6nRe5x0) — YouTube, 2025. Where the language is heading (V4); the tsgo language-service targets V4, so extraction should too.

**Repos & tools**
- [Effect-TS/effect](https://github.com/Effect-TS/effect) — The core repo; source of Context, Layer, Schema, and the surface patterns an extractor recognizes.
- [Effect-TS/tsgo](https://github.com/Effect-TS/tsgo) — Verified: Effect org's wrapper around TypeScript-Go providing the Effect Language Service (diagnostics/quick fixes), targeting Effect V4 — precedent for Effect-aware compiler tooling and a model for the extractor.

## Study first
1. Effect website docs (effect.website) essentials modules
2. Effect-TS/tsgo README
3. The Origin Story talk
