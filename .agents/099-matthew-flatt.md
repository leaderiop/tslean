# 099 — Matthew Flatt

**Cluster:** C13 — Delivery, DX & process
**Roster role:** Racket; language-tower & diagnostics engineering
**PRD anchors:** §39 diagnostics, §40 CLI

## Why this engineer
Flatt builds languages as layered towers with rigorous phase discipline and famously engineered error messages. The Racket Manifesto's 'programming-language-oriented programming' is the design stance for a toolchain that is really a small stack of languages (TS subset → IR → Lean vernacular).

## References for Effect Lean
**Key works**
- **Composable and Compilable Macros: You Want It When?**. Phase separation (compile-time vs. run-time) discipline; informs how Effect Lean must stage TS extraction, IR transformation, and Lean elaboration without circular dependencies between tool phases.
- [The Racket Manifesto (with Matthias Felleisen)](https://drops.dagstuhl.de/entities/paper/10.4230/LIPIcs.SNAPL.2015.113). Articulates 'programming-language-oriented programming' and treating the toolchain as a set of languages layered deliberately — a template for Effect Lean's TS-subset extraction language and its IR as a small, orthogonal language.
- **Submodules in Racket: You Want It When, Again?**. Module/namespace engineering for large language systems; guides structuring Effect Lean's Lean proof library into module trees with controlled visibility of lemmas and IR definitions.
- **Scribble: Closing the Book on Ad Hoc Documentation Tools (with Eli Barzilay)**. Documentation as a language embedded in the source language — directly applicable to writing Effect Lean's invariant specs and proof-side documentation in the same artifact as the code.

**Repos & tools**
- [racket/racket](https://github.com/racket/racket) — Reference implementation of layered-language tooling, macro expansion, and error-message machinery (source-location tracking through expansion) that Effect Lean's diagnostics UX can imitate.

## Study first
1. Composable and Compilable Macros: You Want It When? (ICFP 2002)
2. The Racket Manifesto (2015)
