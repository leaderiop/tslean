---
id: T-P6-180
title: "A constant whose initialiser casts a union to a member it is not, or claims a nil of a present value, is emitted and Lean rejects the module"
phase: P6
lane: translate
status: done
owner: wf164-impl-T-P6-180
claimed_at: 2026-12-25T05:12Z
size: S
priority: normal
depends_on: [T-P6-172]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/claimed-nil-constant.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/fixtures/claimed-nil-constant/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-180 — the reference run of a constant checks a cast and a claimed nil

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf158-impl-T-P6-172`.

## Goal
A constant whose initialiser holds a false cast of a union, or a false claim to a nil, is a located refusal (`TSL-E502`).

## Why
T-P6-172 checks a read narrowed to a variant, to some variants or to a kind. Two more narrowings of the emission can fail. Each constant below is emitted and Lean rejects its `rfl`, so the whole module fails to elaborate (measured on T-P6-172's branch). Loud, never a wrong value:

```ts
type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string }
type A = Extract<Shape, { k: "a" }>
function castA(u: Shape): A { return u as A }
function castStr(x: string | number | boolean): string { return x as string }
const isNull = (x: string | null): x is null => x !== ""
function nil(x: string | null): null { return isNull(x) ? x : null }
export const KA = castA({ k: "b", s: "x" })
export const KS = castStr(1)
export const KN = nil("q")
```

- The cast: `Run.ev`, form `assumeCast`, checks only an absent value (`convert.ts#projection` and `typeofNarrowing` fail on another member).
- The nil: `Run.claims` lets every read narrowed to a nil through, because the emission passes the held option on where it lands at the declared option (`expr.ts#heldNilLands`) and checks it elsewhere (`narrowedNil`). Telling them apart needs the flow site of the read, which `checkConstant` does not receive.

## Read first
- `Run.claims` and the `assumeCast` form in `packages/translate/src/model-run.ts`; `heldNilLands` and `narrowedNil` in `packages/translate/src/expr.ts`; `emitConstant` in `packages/translate/src/funs.ts`; T-P6-133, T-P6-172

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/claimed-nil-constant.test.ts` → exit 0, against the real Lean compiler: without the reference run Lean rejects exactly the refused constants, and a nil claim that lands at the declared option stays emitted
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The value the emission gives in a function: it already fails the model.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T05:39Z · wf164-impl-T-P6-180 · in-progress → review
- Did (`packages/translate/src/model-run.ts`; `funs.ts` needed no change):
  - The cast: a present value of a union asserted to a variant or a kind it is not fails the run (`Run.claims`, called by the `assumeCast` form). `tagOf` reads the tag of a member two unions share by the field of the union cast from.
  - The nil: `Run.claimsNil` judges a read narrowed to a nil. It passes when the value is that nil, or when the read lands at the very option its place holds. `landingOf` finds the landing from the flow site (`siteOf`) of the declaration the scope belongs to (`Scope.home`).
  - A unit of a string has a declared place in `Run.stored`, as in `expr.ts#storedType`.
- **Found: a tested nil gives a silent wrong value.** `isNull(x) ? (x ? 1 : 2) : 0` with `x = "q"` is 1 in Node and 2 in Lean; the same for `!x`, `x === null`, `x === y`, `typeof x` and an operand of a tested `||`. Lean does not reject these constants. The run now refuses them (8 constants `wrong…`). A function still gives the wrong value: filed as T-P6-191 (critical-path).
- Acceptance, on the branch rebased onto `4d5a380cc`:
  - `npx vitest run packages/translate/test/claimed-nil-constant.test.ts` → exit 0, 3 passed: 56 constants emitted with Node's values, 41 refused; without the run Lean rejects exactly the 33 `lied…` and holds another value than Node's for the 8 `wrong…`
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: below, all killed
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-180` (8 paths), `gen-loop-examples.mjs --check` → each exit 0. The ten static steps of §9.2 rule 3 → exit 3 (its pass). The `*guard*` files → exit 0, 259 passed.
- Affected tests: 42 files (model-run, constant, narrow, nil, tag, typeof, cast, convert, guard and similar, `tests/vitest-projects`) → exit 0, 1063 passed. The package suite was not run (§9.2 rule 1).
- Mutants (C = `claimed-nil-constant.test.ts`, E = `mutation-model-run-exprs.test.ts`):
  - cast check off → C; a nil judged at a cast → E
  - nil claim never judged → C; the claimed nil not accepted → C; any nil accepted → C
  - held read accepted → C; held read judged by its landing → C (survived first; row `wrongHeldOr` added)
  - lands nowhere → C; lands anywhere → C; signature of a missing callee → C
  - `===` at a nil unjudged → C; string unit without a place → C
  - `tagOf`: variant's own tag always first → C (survived first; the shared-member rows rewritten); held tag only → C; no held tag → C
  - Removed because no input reached them: a last-resort tag in `tagOf`, and a looser rule for places with one nil. The reads that would tell them apart are refused by the emission (`TSL-E500`).
- Deviations:
  1. `touches` + `packages/translate/test/conversion-point-guard.test.ts` (plan commit `3f7ec5618`). Rule R3 lists the callers of `siteOf`; `model-run.ts#landingOf` is a third one. It converts nothing.
  2. The second acceptance half reads "Lean rejects exactly the refused constants". That holds for the 33 `lied…`; the 8 `wrong…` are refused although Lean accepts them, because their value is wrong.
  3. The first rebase stopped on `fixtures/README.md` (append-only, both rows kept); every result above is from after it.
- Hubs: none held. Spec: no change.
- Next: T-P6-191.

### 2026-12-25T05:59Z · wf164-rev-T-P6-180 · review → done
- Verdict: approved, merged under §9.2. No change to the behaviour of the code.
- Diff: inside `touches`, no tracker edit. Deviations accepted: 1 (`landingOf` only reads a site, it converts nothing), 2 (refusing a constant whose Lean value is not Node's is the sound side; reproduced), 3 (append-only).
- Added by the reviewer (tests and one comment):
  - After the rebase onto T-P6-179 the control test failed: Lean now rejects `typeof` of a false nil claim. `wrongHeldTypeof` and `wrongKindOf` are now `liedHeldTypeof` and `liedKindOf`, and the comment of `claimsNil` says so. The run refused both before and after.
  - Rows `wrongHeldIsUndef` / `trueHeldIsUndef` (`x === undefined` of a value claimed `undefined`): the mutant "`compared` keeps the nil guard for `null` only" survived without them and is killed with them. Now 35 `lied`, 7 `wrong`, 57 `true`.
- Acceptance, rebased tree: the task test → exit 0, 3 passed; `gen-corpus-lean --check` → exit 0, 158 files byte-identical; `pnpm check` → deferred to the sentinel (§9.2).
- Mutations (independent; task test, `narrowed-constant`, `mutation-model-run-exprs`): 23 run, 22 killed. Survivor: the cast judged as `held`. Equivalent: it differs only for a cast to an option narrower than the union, which the emission refuses (`TSL-E512`, probed with 6 functions).
- Probe (thrown away): about 100 more functions with casts and nil claims (`??`, `||`, `&&`, loops, closures, `try`, generics, optional parameters, tuples, fields, elements, both nils). Of 112 constants with an emission, the run refuses exactly the 43 that Lean rejects or gives another value than Node's; the other 69 have Node's value.
- Pre-merge gate, rebased tree: `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 272 files, 4019 passed (record e85346f8e6a7b626); guards and the listed test files → exit 0, 571 passed; steps 74, 75 → exit 0; the ten static steps → exit 3 (their pass); typecheck, front hygiene, check-plan, `--touches-diff`, `gen-loop-examples --check` → exit 0.
- Rebase conflicts: `fixtures/README.md` and the `SPAWNING_TESTS` list only (all rows kept).
- Regenerated artifacts: unchanged. Baseline-only: yes (no failure). Flakes: none.
- Open: `landingOf` caches the flows of a declaration by its node, not by the program. A caller that puts the same node in two programs with different callee signatures would read the first one's landing; no caller outside a test can. T-P6-189 and T-P6-191 describe one defect.
