# 076 — Daniel Rosenwasser

**Cluster:** C10 — TypeScript & Effect ecosystem
**Roster role:** TS type-system documentation
**PRD anchors:** §18.1 subset, §39 diagnostics

## Why this engineer
Rosenwasser authored the documentation that defines how narrowing, inference, and control-flow analysis are actually understood — the semantic reference for interpreting TS code during extraction and for writing diagnostics developers accept.

## References for Effect Lean
**Key works**
- [The TypeScript Handbook (PM/lead-editorial role across releases)](https://www.typescriptlang.org/docs/handbook/) — typescriptlang.org/docs/handbook, 2021. Best reference for TS type-system semantics the extractor must respect (narrowing, generics, inference) when interpreting Effect code.
- **TypeScript release announcements 2.x–5.x** — TypeScript blog. Feature-by-feature explanations (e.g. template literal types, satisfies) that explain the surface syntax an extractor will encounter.

**Repos & tools**
- [microsoft/TypeScript](https://github.com/microsoft/TypeScript) — Docs and releases ship from here; handbook sources under the TS-Website repo microsoft/TypeScript-Website.

## Study first
1. TypeScript Handbook: narrowing + generics chapters
