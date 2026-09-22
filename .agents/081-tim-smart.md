# 081 — Tim Smart

**Cluster:** C10 — TypeScript & Effect ecosystem
**Roster role:** Effect core; runtime & fibers
**PRD anchors:** §25 model, §31 concurrency

## Why this engineer
Smart maintains the runtime machinery (fibers, scheduling, interruption) that the formal model abstracts. His implementation choices decide what differential testing (§46) can compare and what the MVP must explicitly exclude.

## References for Effect Lean
**Key works**
- **Effect core repository — runtime/scheduler/fiber implementation (maintainer)** — Effect-TS/effect. Runtime semantics (fiber, scheduler, interruption) define the operational meaning the Lean side must mirror for proofs to transfer.
- **Cause & Effect podcast episodes / Effect community streams (guest/host appearances)** — effect.website/podcast and YouTube, 2024. Practical discussions of Effect internals and usage idioms the extractor will encounter in real code.

**Repos & tools**
- [Effect-TS/effect](https://github.com/Effect-TS/effect) — His maintainer venue; internals docs for runtime semantics.

## Study first
1. Effect-TS/effect src/internal (fiber, runtime, layer)
