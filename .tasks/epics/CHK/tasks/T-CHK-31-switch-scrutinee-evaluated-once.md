---
id: T-CHK-31
title: "A `switch` with case arms evaluates its scrutinee once, exactly as JavaScript does, and compares the bound value"
phase: CHK
lane: translate
status: review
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
- [x] The repro binds the call once; `npx vitest run packages/translate/test/switch-scrutinee-once.test.ts packages/translate/test/switch-default-only.test.ts` exit 0.
- [x] Mutation: re-emit the scrutinee in the first arm only, in every arm, bind it twice, compare the expression instead of the bound name, drop the bound name for an option scrutinee: each fails a named test; report killed/survivors.
- [x] Goldens, corpus and digest unchanged, or each change justified (R3); the five generators `--check` exit 0.
- [x] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- A default-only switch (T-CHK-22, done). A default in the middle that falls through (T-CHK-32). A case label that is not a literal (refused `TSL-E235`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T13:35Z · claude-chk31-implementer · in-progress → review
- Did: `packages/translate/src/stmt.ts`: new `boundScrutinee` + `emitSwitch` builds every arm test over a `var` of the bound value. A local or a literal scrutinee is atomic and stays as it was; any other scrutinee is bound once (the name its own last binding already is when that is one of our fresh names, else `let switch_<n> := <doc>`) and the tests read that name at the scrutinee's type; no case arm: nothing is bound (T-CHK-22's default-only path unchanged). `==`/`strictEq` decision documented in the code: every label the front end admits is a non-negative integer literal (`JsNum.int n`; `NaN`, `Infinity`, `-0`, negative, fractional, `undefined` and bigint labels are refused `TSL-E235`, probed), and `nan`/`frac`/the infinities equal no `int`, so `JsNum` `==` is JavaScript `===` for every admitted label; an optional number keeps `JsNum.strictEq` (T-P0-35). New `switch-scrutinee-once.test.ts` (27 tests, no process spawn): the reproduction from source, hand-built TSIR with a number, string, boolean and optional-number scrutinee at 1, 2, 3 and 5 arms with and without default, a grouped arm, zero arms (default-only and bare), a non-identifier scrutinee (string concatenation), a narrowed optional local, a `none` constant, atomic controls. `switch-default-only.test.ts` + fixture: 11 new functions (`swRepro`, `swThrowing`, `swPure`, `swString`, `swNumber`, `swNegZero`, `swOptional`, `swOptString`, `swNullish`, `swBoolean`, `swThenCode`) with Node-vs-Lean `#guard` rows (NaN, +/-Infinity, `-0` via `x * -1`, undefined, a throwing scrutinee; Node 1 call, Lean 1 call); the shape test now partitions default-only from case-ful functions. `lean/TsLeanCorpus/Apps/{SimplifyPolicy,TaggedDataUnion}.lean` and `TaggedDataUnion.sourcemap.json` regenerated (touches amended, R1).
- Acceptance:
  - reproduction on `main` (before the change), `multiEval`: `let check_2 ← …check x` (dead), `let check_3 ← …check x` before the first `if`, `let check_4 ← …check x` in the `else` of arm 2: 3 calls; after: 1 call `check_2`, both tests read it
  - `npx vitest run packages/translate/test/switch-scrutinee-once.test.ts packages/translate/test/switch-default-only.test.ts` -> exit 0, 2 files, 39 passed (final tree, 3.3 s; the Lean rows ran in the real compiler)
  - `npx vitest run packages/translate tests/vitest-projects.test.ts` -> exit 0, 66 files, 707 passed
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0; `node scripts/check-plan.mjs` -> exit 0 (479 tasks; trackers stale on the branch by design)
  - `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,loop-examples,lean-grids,lean-tokens}.mjs --check` -> all exit 0 (after regenerating the corpus; before: 3 stale files)
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` -> exit 0, verdict pass, 586/586 PROVEN, lake build of TsLeanCorpus ok with the regenerated Lean
  - `pnpm check` (one full run, load 19-33) -> exit 0 with exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential); no §11.10 load timeout occurred
- Tree: 1bc83c8442628a50dfc3412f2c8342aa56d692c9 (base 3059461d, branched from main c8a08b41)
- Baseline-only: yes (the 3 known evaluate-decision failures, nothing else)
- Probes: 13 mutants of `stmt.ts` run against the two test files: first arm re-emits the scrutinee, every arm re-emits it, `let` twice, subject bindings twice, compare the expression with the `let` kept, option scrutinee not bound, atomic var rebound, always-fresh `let` (no name reuse), bind with zero arms, var with narrowing bindings not rebound, literal rebound, drop the "name is ours" check, wrong type on the bound var. 13 killed, 0 survivors (one survivor, the "name is ours" check, was killed by adding the `none` constant test). The control is real: with `stmt.ts` restored to `main`, 22 of the 24 tests of the first version of the new file fail (the 2 passing are the atomic and zero-arm controls). The Lean rows are live: changing the expected value makes both Lean-running tests fail.
- Regenerated artifacts: changed, corpus only. `lean/TsLeanCorpus/Apps/SimplifyPolicy.lean` (`simplify` switches over a union tag: the `tsTag policy` call is bound once as `switch_11`, each of the 9 arm tests reads it; the fresh counter shifts by one for the rest of the function), `TaggedDataUnion.lean` + `.sourcemap.json` (same, 3 lines). TSIR goldens unchanged. Corpus digest: file byte-identical after the digest generator; claims part (`verdict, steps, summary, register, theorems`) identical to main. Lake builds the regenerated Lean.
- Flakes: none
- Evidence: commit 3059461d on `tsl/T-CHK-31-switch-scrutinee-once`
- Deviations: (1) `touches` gained the three regenerated corpus files (PROTOCOL §8 R1), accepted. (2) The brief's note "no `vitest.config.ts` edit" holds: the new test is Lean-free (own `moduleText` over `translate()`, not `support/lean-probe.ts`), so it is in the `unit` project. (3) The arm literal keeps the fixed `num` type it had (only its value is read; a string or boolean value is emitted from the value); not changed.
- Open: filed T-CHK-33 / C09.33 (normal): `case -1:` is refused `TSL-E235` as a non-literal (sound, but a common shape; `-0`, NaN, Infinity, undefined, bigint labels are correctly refused). Hand-built only, not filed: a `lit null` case label over a NON-optional number scrutinee compares with `JsNum.nan` (`nan == nan` is structurally true); the front cannot produce it (TypeScript rejects `case null` over `number`). `let switch_n := none` for a bare `undefined` constant scrutinee would not elaborate (no type); the shape is vacuous (`switch (undefined)`), unchanged in kind from before.
- Next: reviewer: re-run the two test files, the five generators `--check`, `pnpm ts-lean verify --gate` for the digest claims, then rebase and one `pnpm check`. T-CHK-32 (front) is claimed by another agent and disjoint; if it lands first the rebase is clean (no shared file).
