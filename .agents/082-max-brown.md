# 082 — Max Brown

**Cluster:** C10 — TypeScript & Effect ecosystem
**Roster role:** Effect core; Schema
**PRD anchors:** §16 Use Case F, §24 types

## Why this engineer
Brown's Schema work is the future bridge PRD §16 describes: one schema definition yielding runtime validation, TS types, and — in this product's roadmap — Lean inductive types. Schema-derived types are the cleanest extraction path in the whole system.

## References for Effect Lean
**Key works**
- **Effect Schema documentation (@effect/schema module docs on effect.website)** — effect.website, 2024. Schema encodes data invariants (validation, codecs) — prime source of machine-checkable business invariants for the Lean side.
- **Effect core + @effect/platform maintenance (commits/releases)** — Effect-TS org. Tracks how Service/Layer idioms evolve, which the extractor's pattern matcher must track.

**Repos & tools**
- [Effect-TS/effect](https://github.com/Effect-TS/effect) — Schema lives here (packages/schema); extractor should read Schema ASTs for invariants.

## Study first
1. effect.website Schema docs
2. packages/schema source
