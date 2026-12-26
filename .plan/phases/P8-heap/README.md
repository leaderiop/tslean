# P8 — Tier-2 heap model (research track)

> **Goal:** turn Tier-1 refusals for **shared mutable state** (aliasing, identity, mutation through captured references) into verifiable translations, through a heap model (`StateT Heap` with references and separation-logic-style specs). Aeneas is heading the same way for unsafe Rust, and Strata's Laurel has heap parameterization.
>
> **Status:** research. Tasks produce memos and prototypes, and are re-planned into implementation tasks only after the memo is accepted.

> **2026-12-26 ([D-31](../../../.tasks/decisions/D-31-coverage-programme.md), H-20):** the decision to build is taken: a heap for the types that need it, never for all code. The implementation tasks are in [P12](../P12-classes-and-heap/README.md); this phase settles how.

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P8-01](tasks/T-P8-01-heap-memo.md) | Research memo: Tier-2 heap model options | lean | M | critical-path | — |
| [T-P8-02](tasks/T-P8-02-heap-prototype.md) | Prototype: verify three refused aliasing examples | lean | L | critical-path | T-P8-01 |
| [T-P8-03](tasks/T-P8-03-tag-correlated-any-narrowing-memo.md) | Research memo (ADR candidate): tag-correlated narrowing of written `any` (zod `getParsedType` pattern; filed by D-18, H-19; not heap work, post-P6) | front | M | normal | T-P6-332 |
| [T-P8-EXIT](tasks/T-P8-EXIT-p8-exit.md) | P8 research exit memo | lean | S | normal | T-P8-02 |
