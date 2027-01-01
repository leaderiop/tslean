---
id: T-P6-346
title: "A literal whose tag a conditional spread decides after a property that may fail (`{ n: f(m), ...(x ? { k: \"a\" } : { k: \"b\" }) }`) is refused TSL-E214"
phase: P6
lane: translate
status: done
owner: obj-O5
claimed_at: 2026-12-31T20:40Z
size: M
priority: normal
depends_on: [T-P6-287, T-P6-360, T-P6-361, T-P6-362]
human_gate: null
touches:
  - "packages/front/src/lower/expr/object-type.ts"
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/src/model-run/expr/spread-merge.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/front/test/conditional-spread-of-literals.test.ts"
  - "packages/translate/test/fixtures/conditional-spread-of-literals/refused.ts"
  - "packages/translate/test/tag-decided-in-order.test.ts"
  - "packages/translate/test/fixtures/tag-decided-in-order/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/changes/CCR-EL-799.md"
  - "packages/tsir/src/union-merge.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/translate/test/support/answers-as-node.ts"
  - "scripts/check-fixture-provenance.mjs"
  - "scripts/check-steps/12-fixture-provenance.mjs"
  - "scripts/fixtures-without-provenance.json"
  - "scripts/lib/gate-rules.mjs"
  - "tests/check-fixture-provenance.test.ts"
  - "tests/check-steps-fail.test.ts"
  - "fixtures/README.md"
  - "packages/front/test/literal-at-a-union.test.ts"
  - "packages/translate/test/literal-at-a-union.test.ts"
  - "packages/translate/test/fixtures/literal-at-a-union/**"
  - "spec/process/definitions-of-done.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-799                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-346 — a tag decided after a property that may fail

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by `wf190-impl-T-P6-287`, from its own limit. Loud: a located refusal.

## Goal
An object literal at a tagged union is translated whatever its properties do before the conditional spread that gives its tag.

## Why
```ts
type V = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly n: number }
export const v = (m: number, x: boolean): V => ({ n: positive(m), ...(x ? { k: "a" } : { k: "b" }) })
```
T-P6-287 lowers such a literal as `x ? { n, k: "a" } : { n, k: "b" }`, which evaluates the test first. That is JavaScript only when nobody can tell (`isPureSource`), so a property before the conditional that may fail or throw is refused. TSIR has no binding inside an expression, and `spreadMerge` has one record as its type.

## Read first
- `splitLiteral` and `tagConditional` in `packages/front/src/lower/expr.ts`; `emitSpreadMerge` in `packages/translate/src/expr.ts`, which already splits the rest of a literal at each conditional with the bindings in the order of JavaScript; the `spreadMerge` case of `packages/translate/src/model-run.ts`

## Instructions
1. Red first: the `mayFail…` functions of `packages/translate/test/fixtures/conditional-spread-of-literals/refused.ts`, with two properties that throw different errors, and a test that throws.
2. Let a `spreadMerge` be typed by a tagged union: each path through its conditionals builds the variant its tag names. List every reader of the node's type first (exactness, flows, the reference run) and amend `touches`. Then `splitLiteral` has no more reason to exist: delete it with its purity condition.
3. T-P6-274 changes the same function: order the two.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/tag-decided-in-order.test.ts packages/front/test/conditional-spread-of-literals.test.ts` → exit 0, red before the change, with Node-vs-Lean rows for the value and for which error is thrown
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-361, T-P6-362: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T22:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `model-run.ts` was split by T-P6-362. The task now names `model-run/expr/spread-merge.ts`; the table old name → new module is in the handoff of T-P6-362. The claim narrows or adds as the code asks.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/spread-merge.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/object.ts`, `expr/spread-merge.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-31T20:40Z · obj-O5 · claimed
- One stack with T-P6-347, branch `tsl/T-P6-346` on T-P6-338 and T-P6-790, by order of the coordinator. Neither of the two serves this task: the literal needs a merge whose type is the union.
- `literalAtUnion` stays for literals of plain sources: it writes only the conditional that gives the tag twice, and `many-conditional-spreads` has such a literal with 256 ways. The merge takes what it leaves.
- `exact.ts` is shared with T-P6-786 and `object.ts` with T-P6-330. Their changes are in other functions; the second to land merges.

### 2026-12-31T21:04Z · obj-O5 · touches: where the ways of a merge are read, and the check of the provenance files
- The ways of a merge at a union are read in one place, `packages/tsir/src/union-merge.ts`, by the front end, the translator and the model.
- By the coordinator's word a quick check comes with this slice: every new fixture folder has its file in `fixtures/provenance/`, and the sources that such a file names are there. The folders that are older stand in one list, which only gets shorter.

### 2026-12-31T23:01Z · obj-O5 · touches: the seven refused literals of T-P6-462 that this task admits
- `literal-at-a-union/refused.ts` held seven literals with a call in a source. The front end takes them now, so they move to `input.ts`, where the test compares them with Node.

### 2027-01-01T02:17Z · obj-O5 · handoff
- **Rule.** An object literal at a tagged union is one merge at the union where a source beside the conditional that decides the tag may fail. Each source is evaluated once, in the order of JavaScript, and each way through the conditionals makes the variant its tag names. Up to 64 ways.
- **One place for the ways.** `packages/tsir/src/union-merge.ts`; the front end, the emission and the reference run ask it.
- **Limits, all refused.** More than 64 ways; a side whose member the program does not fix; a written key at two types across the variants (TSL-E214, `twoTypes`); a value that may have another key of the variant (TSL-E305).
- **Rows.** 36 functions at 8 arguments, equal to Node in Lean, with the first error where two may be thrown; a false claim of a tag is a model failure; one false module constant.
- **Corrected by its own mutants.** The first run left 6 of 19 alive. Five needed rows: `tagFirst`, `twoValues`, `exact`, `claimedConstant`, and `hidden` in `refused.ts`. The sixth was a condition of mine in `held-types.ts` that refused true programs (`heldInside`, `heldMade`) and protected nothing; it is gone, and `claimedLater` holds what stays refused.
- **Seven older rows changed, for you to judge.** `literal-at-a-union/refused.ts` (T-P6-462) held `callAfter`, `callBefore`, `testAfterRead`, `testOfAnother`, `armOfAnother`, `inItem` and `inField`, refused with TSL-E214 because a source calls. They are accepted now, so they moved to `input.ts`, where the test compares them with Node at four arguments. The recordings check found them; my earlier choice of tests had not.
- **One recording of another fixture changed.** In `unsound-programs`, `h27s` has one of its two TSL-E305 less (T-P6-347). It stays refused.
- **The check of the provenance files** (by the coordinator's word, in this slice). `scripts/check-fixture-provenance.mjs`, check-step `12-fixture-provenance`, among the quick checks of the gate. 331 older folders are in `scripts/fixtures-without-provenance.json`, which only gets shorter. `constants-of-a-type` named a source that is not there: repaired. T-P6-343's fixture has its file. No branch of today with a new fixture lacks one.
- **Users.** 0 uses in qadi, the vendored libraries, `fixtures/apps` and `fixtures/corpus`.
- **Mutants by hand:** 19 for both tasks. The first run left 6 alive: 5 are red with the new rows, the sixth was the needless condition. Two of the red ones ("one type", "slot constant") stop the front end with an internal error on a literal of `input.ts`, so the test finds no recording; I checked both directly.
- **Whole suites.** `packages/front` on c5cb107ea: 384 files, 22691 tests. `packages/translate` on 91d68d94c: 453 files, 5837 tests. Both green. `packages/tsir` was green on 43fa165f4 (62 files, 2704 tests); its run on the joined source still waits for a slot, and its number follows in an entry of its own. `done` should wait for it.
- **Between the two heads** the branch only took main in (T-P6-596, T-P6-356, T-P6-794, T-P6-797), so the front suite has not run whole with those. One conflict in `landing.ts`: main's text is taken whole. The recording of `unsound-programs` is made again.
- **After 91d68d94c** one test commit, ab02a382e: the row `twoTypes`. Its test files are green again; the whole suites were not repeated for it.
- **Checks on 91d68d94c, green:** types, test types, front hygiene, spec changes, goldens, corpus, guards (557 tests), gate readers, all recordings, the generality, translate and qadi censuses, Lean scenarios, panic and construct coverage (456 tests), and 170 tests in the changed test files with the four files of cli and drt that name a changed module.
- **Left to the gate:** `packages/cli` and `packages/drt` whole, and `pnpm check`.
- **Touches.** One stack for T-P6-346 and T-P6-347: each path is inside the touches of one of the two, so `--touches-diff` with one id names the files of the other.

### 2027-01-01T03:54Z · obj-O1 (reviewer) · review → done (336466f6b)
- **Accepted, no finding.** One review for T-P6-346 and T-P6-347. I read the source at aa8b789c1; no file of `packages/*/src` or `lean` differs between the head that I read on main's side (4180aaa0a) and 336466f6b, and place 2 compared the source patch too. The extra commit, merge gate row 62 with CCR-EL-799, is read and right.
- **Random programs.** 33,280 cases against Node: 13,268 values and 11,293 errors equal, 0 different. In the other 8,719 the model stops at a number that it does not hold (5,173 not integral, 3,546 not safe), so they compare nothing. About 50 programs by hand.
- **The seven older rows of `literal-at-a-union/refused.ts`** that the author gave me to judge are rightly accepted now: the test compares them with Node.
- **Mutants.** Of 8 that I sampled, 4 are red in the tests. The other 4 showed in my own programs only; 2 of them have no row, and the author has the programs for his next branch.
- **Whole suites: run by landing place 2 in its gate on 336466f6b, not by me.** 31 checks, none red: the suites of tsir, front, translate, cli, drt and smt, the script tests, the recordings (609 of 609 fresh), the generality census, qadi end to end, Lean scenarios and the gate readers. This is the run of `packages/tsir` on the joined source that the handoff said `done` should wait for.
- **Limits** stay as in the handoff, all refused: more than 64 ways, a member that the program does not fix, a key at two types, a value that may have another key.
- **Not run:** `pnpm check`; its box is ticked as deferred to the sentinel (PROTOCOL §9.2).
