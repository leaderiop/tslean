---
id: T-OUT-19
title: "A constant that calls a module function using a library call (`Math.floor`, `reduce`, `filter`, `some`, `sort`) is refused as a \"library effect\" although the call is total and pure"
phase: OUT
lane: translate
status: in-progress
owner: wf2-impl-T-OUT-19
claimed_at: 2026-11-29T11:22:35Z
size: S
priority: normal
depends_on: [T-OUT-15, T-OUT-16, T-OUT-17, T-OUT-18, T-OUT-20]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/**"
  - "packages/translate/test/constant-initialiser-17.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.16]
fulfils: []
relates: [T-OUT-15, T-OUT-17, T-OUT-18]
---

# T-OUT-19 — A constant that calls a module function using a pure library call

> **Filed 2026-10-10** from the T-OUT-15 review (`[reviewer-out15]`). Coverage (conservative over-refusal), not soundness.

## Goal
`export function half(n: number): number { return Math.floor(n / 2) }; export const H: number = half(10)` and its `reduce`/`filter`/`some`/`sort` relatives elaborate and agree with Node, or the refusal says exactly which library call has no value Lean can compute. A pure library call in a callee is judged as it already is when written directly in the initialiser.

## Why
- Reproduced on `main` plus T-OUT-15 (verified 2026-10-10: front + `translate` + Node): `half(10)` -> `H:refused/TSL-E502`, `total([1,2,3])` (`xs.reduce(...)`) -> `T:refused/TSL-E502`, `evens([1,2,3,4])` (`xs.filter(...)`) -> `E:refused/TSL-E502`, while `export const F: number = Math.floor(10 / 2)` written directly is emitted. Node loads all of them.
- `evaluationBlocker` (`funs.ts`) refuses any callee whose `fn.effects.libEffects` is non-empty ("it calls X, which uses the library effect ..."). A library call that is pure and total (a modelled `Math` function, an array method with a pure callback) carries a non-empty `libEffects` without being an effect of the kind the rule fears (randomness, time, I/O), so most real callees stay `TSL-E502` while the same call in the initialiser is accepted. Conservative, not unsound.

## Findings addressed
- **C10.16**: closed by Deliverables.

## Decision
- **D-05:** the choice is the implementer's, recorded in the handoff: refuse only the library effects that are impure or unmodelled (an allow-list from the builtins table, or a `pure` fact on the entry) and let the pure ones through, keeping the `rfl` proof as the guard.

## Read first
- `packages/translate/src/funs.ts#evaluationBlocker` (the `libEffects` line); T-OUT-15 handoff and review (gap (c)); T-OUT-17 (model failures such as `Math.floor(1.5)` are its class and must stay loud/located); the builtins registry for which entries are pure.

## Deliverables
1. The narrowed `libEffects` rule in `funs.ts`.
2. Tests in `constant-calls-function.test.ts` + fixtures, Node vs real Lean: a callee using `Math.floor`, `reduce`, `filter`, `some`, `sort`; a callee using an impure/unmodelled library call (still refused, detail names it); the direct-call control unchanged.

## Instructions
1. Reproduce. 2. Test first (rows fail on `main`), then the fix; `pnpm exec vitest run packages/translate`; five `scripts/gen-*.mjs --check`; `pnpm check` once. Extend the registered test file (no `vitest.config.ts` edit).

## Tests replaced (deleted / moved)
- **New at the interface:** the rows above. **Kept:** the T-OUT-15 `external`/`thrower` refusals.

## Acceptance criteria
- [ ] The shapes agree with Node in real Lean; the impure ones are refused with a detail naming the call — `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED, at least 10.
- [ ] Corpus and TSIR goldens byte-identical or each change justified.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A library call that is partial in the model (`Math.floor(1.5)`, array index past the end) is T-OUT-17's class: it must not turn into silently different values.

## Out of scope
- Model failures (T-OUT-17); the order of constants (T-OUT-13, T-OUT-18).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-OUT-19-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.
