---
id: T-OUT-20
title: "A constant that reads a function declared with `const` after it (`export const H = laterArrow; export const laterArrow = (x) => x + 1`) is emitted although Node throws a ReferenceError at module load"
phase: OUT
lane: translate
status: in-progress
owner: impl-T-OUT-20
claimed_at: 2026-10-11T06:31:57Z
size: S
priority: critical-path
depends_on: [T-OUT-16, T-OUT-18, T-PIPE-07]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.17]
fulfils: []
relates: [T-OUT-18, T-OUT-16, T-OUT-15]
---

# T-OUT-20 — A constant that reads a `const` function declared after it

> **Filed 2026-10-10 under PROTOCOL §6.5** from T-OUT-18 (`[impl-out18]`). Soundness: Lean accepts a module that Node refuses to load. Pre-existing on `main`; T-OUT-18 closed the constant half, T-OUT-15 the through-a-call half.

## Goal
A module constant whose initialiser READS (no call) an arrow `const` function declared after it, directly (`export const H = laterArrow`) or at load through a call argument, is a located refusal (`TSL-E502`, same dead-zone detail as T-OUT-18), because JavaScript throws a `ReferenceError` when the module loads. A hoisted `function` declaration read above its declaration stays accepted (valid JavaScript).

## Why
- Reproduced on the T-OUT-18 branch (verified 2026-10-10: front + `translate` + Node): `export const H: (x: number) => number = laterArrow; export const laterArrow = (x: number): number => x + 1` -> Node: `ReferenceError: Cannot access 'laterArrow' before initialization`; `translate` emits both (`H:ok laterArrow:ok`). Control, `export const H = hoisted; export function hoisted(...) {...}`: Node loads, emitted.
- T-OUT-18's `deadZoneBlocker` (`funs.ts`) flags only a later declaration of kind `constant`: the TSIR gives an arrow `const` the kind `function`, indistinguishable from a hoisted `function` declaration (finding C10.13), and T-OUT-18 must leave the hoisted case to T-OUT-16. The CALL of a later function is already refused by `evaluationBlocker` (T-OUT-15); the pure-term READ (`H = laterArrow`, no bindings, so `evaluationBlocker` never runs) is not.

## Findings addressed
- **C10.17**: closed by Deliverables.

## Decision
- **D-05:** after T-OUT-16 lands the `hoisted` fact on `TsirFunction`, extend `deadZoneBlocker` so that a later declaration of kind `function` with `hoisted` false is a hit like a later constant. Where else it must be applied (the `evaluationBlocker` `declared after` rule, which T-OUT-16 relaxes for hoisted ones) is the implementer's, recorded in the handoff.

## Read first
- `packages/translate/src/funs.ts#deadZoneBlocker` (T-OUT-18: the `decl.kind === "constant"` test) and `#evaluationBlocker`; the T-OUT-16 handoff (the `hoisted` field); T-OUT-18 handoff.

## Deliverables
1. The rule: a later non-hoisted function read at load is a dead-zone hit.
2. Tests in `constant-calls-function.test.ts` + fixtures, Node vs real Lean: the pure read, the read as a `map` argument, the hoisted control (emitted, Node loads), the declaration-order control.

## Instructions
1. Reproduce. 2. Test first, then the fix; `pnpm exec vitest run packages/translate`; the five `scripts/gen-*.mjs --check`; `pnpm check` once. Extend the registered test file.

## Tests replaced (deleted / moved)
- **New at the interface:** the rows above. **Kept:** the T-OUT-18 rows.

## Acceptance criteria
- [ ] The refused shapes fail to load in Node and are `TSL-E502`; the hoisted control agrees with Node — `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED, at least 10.
- [ ] Corpus and TSIR goldens byte-identical or each change justified.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Out of scope
- The `hoisted` field itself (T-OUT-16); model failures (T-OUT-17).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
