# 079 — Nathan Shively-Sanders

**Cluster:** C10 — TypeScript & Effect ecosystem
**Roster role:** TS checker engineering
**PRD anchors:** §20.1 extractor, §6.2

## Why this engineer
Shively-Sanders' checker work informs how to query types without triggering fragile inference paths — the difference between an extractor that scales to 143 files (PRD's example) and one that times out.

## References for Effect Lean
**Key works**
- **microsoft/TypeScript lib/*.d.ts files (long-time maintainer role)** — microsoft/TypeScript src/lib. lib.esnext.d.ts declarations define the ambient shapes (Promise, Generator, Symbol) that Effect's types build upon — extractor must load matching libs.
- **TypeScript Wiki / issues on checking .js files and checkJs** — GitHub microsoft/TypeScript. Guidance for extractors that must also ingest untyped JS Effect code.

**Repos & tools**
- [microsoft/TypeScript](https://github.com/microsoft/TypeScript) — Library declarations and JS-checking support live here.

## Study first
1. src/lib in microsoft/TypeScript + compiler options lib docs
