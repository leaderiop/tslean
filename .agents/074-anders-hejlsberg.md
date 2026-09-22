# 074 — Anders Hejlsberg

**Cluster:** C10 — TypeScript & Effect ecosystem
**Roster role:** TypeScript creator; TS native port
**PRD anchors:** §6.2 TS compiler evidence, §18.1 MVP subset

## Why this engineer
Hejlsberg's design decisions — structural typing, erasure, inference-first — constrain what a static extractor can soundly infer: patterns must be recognized by shape and symbol identity, not nominal types. The native-port roadmap also defines the extractor's future API surface.

## References for Effect Lean
**Key works**
- [A 10x Faster TypeScript](https://devblogs.microsoft.com/typescript/a-10x-faster-typescript/) — Microsoft DevBlogs, 2025. The canonical writeup of the native Go port's architecture (concurrent checker, symbol/alias representation) — the backend an extractor will eventually target if it rides TS7.
- **Anders Hejlsberg: TypeScript (Computerphile interview/talks on TS design)** — YouTube / build conference talks, 2017. Explains TS's structural-typing and erasure design decisions that constrain what a static extractor can soundly infer.
- [TypeScript Handbook: Type Compatibility / structural typing chapters (led by Hejlsberg's design)](https://github.com/microsoft/TypeScript) — microsoft/TypeScript docs, 2014. Structural typing means Effect patterns must be recognized by shape+symbol identity, not nominal class names — core extractor design constraint.

**Repos & tools**
- [microsoft/TypeScript](https://github.com/microsoft/TypeScript) — The compiler source; TypeChecker and checker/*.ts internals are the ground truth for resolving Effect calls.
- [microsoft/typescript-go](https://github.com/microsoft/typescript-go) — The Go native port (staging repo for TS 7.0); long-term API surface the extractor may need to port to.

## Study first
1. The TypeScript Compiler API handbook section on Program/TypeChecker
2. microsoft/typescript-go README + 'A 10x Faster TypeScript' blog
