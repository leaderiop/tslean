# 083 — Giulio Canti

**Cluster:** C10 — TypeScript & Effect ecosystem
**Roster role:** fp-ts / io-ts creator (Effect lineage)
**PRD anchors:** §24 types, §16 Use Case F

## Why this engineer
Canti's io-ts established the decoder→type discipline — derive static types from runtime validation definitions — that Schema and this toolchain extend. The fp-ts ecosystem is also where much TS typed-FP vocabulary (Either, these) the IR must model came from.

## References for Effect Lean
**Key works**
- [fp-ts: Functional programming in TypeScript](https://github.com/gcanti/fp-ts) — github.com/gcanti/fp-ts, 2017. Established the typeclass/HKT encoding and monadic chains (chain/flatMap idiom) that Effect extends — background for reading Effect's types.
- [io-ts: Runtime type system / validation codecs](https://github.com/gcanti/io-ts) — github.com/gcanti/io-ts, 2018. Predecessor of Effect Schema; shows how runtime codecs double as logical specifications.
- **'Interoperability between fp-ts and Effect' era blog posts / the fp-ts-to-effect migration discussions** — gcanti blog / community, 2023. Documents mapping between fp-ts abstractions and Effect, useful when generalizing the extractor beyond Effect brand names.

**Repos & tools**
- [gcanti/fp-ts](https://github.com/gcanti/fp-ts) — Canonical fp-ts repo.
- [gcanti/io-ts](https://github.com/gcanti/io-ts) — Canonical io-ts repo.

## Study first
1. fp-ts README/functional-programming docs
2. gcanti blog on HKT simulation in TS
