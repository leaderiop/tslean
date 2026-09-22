# 078 — Ron Buckton

**Cluster:** C10 — TypeScript & Effect ecosystem
**Roster role:** TS language features; ECMAScript proposals
**PRD anchors:** §18.1 subset evolution

## Why this engineer
Buckton works where TS meets ECMAScript proposals (decorators, class fields) — the moving surface that decides which constructs the supported subset can admit next and which must stay EL1000 diagnostics.

## References for Effect Lean
**Key works**
- [TC39 Decorators proposal (champion)](https://github.com/tc39/proposal-decorators) — tc39/proposal-decorators, 2022. Effect and other frameworks increasingly use decorators; extractor must parse both legacy-experimental and ES2022 decorators.
- **TypeScript 5.0 release notes: Standardized Decorators** — TypeScript blog, 2023. Documents how TS models the new decorators — the node shapes the extractor sees.
- **Earlier proposals: class fields, private fields, 'do' expressions etc. (Buckton authorship)** — tc39/*. Syntax surface the extractor must tolerate in modern Effect codebases.

**Repos & tools**
- [tc39/proposal-decorators](https://github.com/tc39/proposal-decorators) — Canonical decorator semantics.
- [rbuckton/grammarkdown](https://github.com/rbuckton/grammarkdown) — His grammar tooling used in TC39 spec work; useful if formalizing recognized Effect patterns.

## Study first
1. TS 5.0 decorators release note + tc39 decorators spec
