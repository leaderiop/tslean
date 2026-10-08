---
id: T-CHK-31
title: "A `switch` with case arms evaluates its scrutinee once, exactly as JavaScript does, and compares the bound value"
phase: CHK
lane: translate
status: in-progress
owner: claude-chk31-implementer
claimed_at: 2026-10-08T11:03:33Z
size: S
priority: normal
depends_on: [T-CHK-22]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/switch-scrutinee-once.test.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/translate/test/fixtures/switch-default-only/input.ts"
  - "lean/TsLeanCorpus/Apps/SimplifyPolicy.lean"
  - "lean/TsLeanCorpus/Apps/TaggedDataUnion.lean"
  - "lean/TsLeanCorpus/Apps/TaggedDataUnion.sourcemap.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C09.31]
fulfils: []
relates: [T-CHK-22]
---

# T-CHK-31 — A case-ful `switch` binds its scrutinee once

> **Filed 2026-10-08 under PROTOCOL §6.5** (`[claude-reviewer-T-CHK-22]`), from the T-CHK-22 implementer's gap and the reviewer's confirmation. **Checked first:** no open task covers `emitSwitch`'s arm tests (`rg "emitSwitch" .tasks` only hits T-CHK-22). Pre-existing on `main` before and after T-CHK-22; T-CHK-22 changed only the no-arm path. `depends_on` T-CHK-22 orders both edits of `emitSwitch` (no other open task touches `packages/translate/src/stmt.ts`).

## Goal
`emitSwitch` (`packages/translate/src/stmt.ts`) evaluates the scrutinee exactly once, whatever the number of case arms, and every arm test compares that bound value, with the comparison the JavaScript `===` of the scrutinee's type (not a blanket `==`).

## Why
JavaScript evaluates `switch (f(x))` once. `emitSwitch` binds `subject = emitExpr(stmt.scrutinee)` up front, then builds each arm's test by emitting a fresh `eq` node over `stmt.scrutinee` (the EXPRESSION, not the bound value), so every arm re-emits the scrutinee with its own bindings. Reproduced on `main` at 3d0ab5f2 from source:

```ts
const check = (x: number): number => { if (x < 0) { throw x } return x }
export const multiEval = (x: number, c: boolean): number => {
  let r = 0
  switch (check(x)) { case 1: r = 1; break; case 2: r = 2; break; default: r = 3 }
  if (c) { r += 1 }
  return r
}
```

emits `let check_88 ← …check x` (unused), `let check_89 ← …check x` before the first `if`, and `let check_90 ← …check x` inside the `else` of the second arm: three calls for one `switch`, the first one dead, and `==` between the bound value and the literal. With N arms the call runs N+1 times. A scrutinee with an observable effect or a failure order is wrong; a pure one is only slower and larger. From source the effect cannot be a counter (an interior write is refused `TSL-E314`, and a throwing scrutinee throws on its first evaluation), so the observable difference is on hand-built TSIR and on a scrutinee that is expensive or whose call is later modelled with an effect; that is why the priority is `normal`. The shape is latent soundness: do not rely on the front refusing it.

## Findings addressed
- C09.31: closed.

## Decision
- D-05 (a declaration translates to Lean that does what the JavaScript does, or is refused): the arm test reads the scrutinee's value once. Read `compareLiteral`/the `eq` emission in `expr.ts` first: what the strict-equality emission does for a number, a string, a boolean, an option (`JsNum.strictEq` through a binding, T-P0-35) and a number scrutinee holding `NaN` or an infinity must be preserved or improved, never weakened (`==` on `JsNum` is structural: decide, with a Node-vs-Lean row, whether it is right for every case label the front admits, `NaN` and `-0` included).

## Deliverables
- `emitSwitch`: bind the scrutinee once to a local (`subject.bindings` already do) and build each arm test over a `var`/`local` node that stands for that bound value, with the scrutinee's type; no arm re-emits `stmt.scrutinee`. If the scrutinee is already atomic (a local or a literal) nothing new is bound. A name for the bound value comes from the same fresh-name path the other bindings use (`scoped-names.ts`).
- `packages/translate/test/switch-scrutinee-once.test.ts` (no process spawn, no `vitest.config.ts` edit): the repro above and a hand-built TSIR `switch (f(x)) { case 1: case 2: …; default: }` bind `f` exactly once, first, and the arm tests mention only the bound name; zero, one and many arms; a number, a string, a boolean and an optional-number scrutinee; the default-only path of T-CHK-22 unchanged.
- Node-vs-Lean rows in `switch-default-only.test.ts` (it is already in SPAWNING_TESTS, so `vitest.config.ts` stays untouched) with new functions in its fixture: a case-ful switch over a throwing scrutinee, over a pure call, over a string, with `NaN` and infinities as the scrutinee (`#guard`s against fresh Node runs).

## Instructions
1. Reproduce the 3 calls from source first and record the text.
2. Change only the arm-test construction; leave T-CHK-22's no-arm path and the `else`/`pad` chain alone.
3. Run the five `gen-*.mjs --check` (the corpus may hold a case-ful switch over a call: if it moves, regenerate in D-11 order and justify each change), typecheck, hygiene, `stmt`/`loops`/`switch-*` tests, and `pnpm check` once (the diff changes the translator).

## Acceptance criteria
- [ ] The repro binds the call once; `npx vitest run packages/translate/test/switch-scrutinee-once.test.ts packages/translate/test/switch-default-only.test.ts` exit 0.
- [ ] Mutation: re-emit the scrutinee in the first arm only, in every arm, bind it twice, compare the expression instead of the bound name, drop the bound name for an option scrutinee: each fails a named test; report killed/survivors.
- [ ] Goldens, corpus and digest unchanged, or each change justified (R3); the five generators `--check` exit 0.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- A default-only switch (T-CHK-22, done). A default in the middle that falls through (T-CHK-32). A case label that is not a literal (refused `TSL-E235`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
