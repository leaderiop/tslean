# 077 — Andrew Branch

**Cluster:** C10 — TypeScript & Effect ecosystem
**Roster role:** TS compiler internals; module resolution
**PRD anchors:** §20.1 extractor, §18.1

## Why this engineer
Branch maintains core checker and module-resolution machinery — the two areas where an extractor most easily goes wrong. Correct project loading (§11-style discovery) depends on reusing his resolution semantics, never reimplementing them.

## References for Effect Lean
**Key works**
- [TypeScript 5.0 release notes: bundler moduleResolution & ESM work (Andrew Branch's contributions)](https://www.typescriptlang.org/tsconfig/#moduleResolution) — TypeScript blog / microsoft/TypeScript, 2023. Module resolution semantics decide whether the extractor's Program even sees the real Effect package sources/types.
- **'Exploring TypeScript's module resolution' talks / issue threads on ESM interop** — GitHub / conference talks. Practical guidance for configuring createProgram (paths, node16/bundler) in third-party tooling.

**Repos & tools**
- [microsoft/TypeScript](https://github.com/microsoft/TypeScript) — His work lands here; tests under tests/cases/compiler are executable spec of resolution behavior.

## Study first
1. tsconfig moduleResolution docs + TS compiler tests for node16/bundler
