---
id: T-BLT-14
title: "`xs.at(i)` and `s.at(i)` get their own lowering row: negative counts from the end, through `atIndex` / `atIdx`"
phase: BLT
lane: translate
status: done
owner: impl-T-BLT-14
claimed_at: 2026-10-08T07:27:06Z
size: M
priority: normal
depends_on: [T-BLT-13, T-BLT-07, T-BLT-08, T-BLT-12, T-OUT-03, T-BLT-17]
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/at-call.test.ts"
  - "packages/translate/test/fixtures/at-call/**"
  - "lean/TsLean/Tests/IndexSemantics.lean"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/array.ts"
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/translate/test/facade.test.ts"
  - "vitest.config.ts"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-223
decision: [D-03]
findings: [C03.15]
fulfils: []
relates: [T-BLT-13, T-BLT-07, T-BLT-12, T-BLT-15]
---

# T-BLT-14 — `.at()` as its own row

> **Filed 2026-10-04 under PROTOCOL §6.5** from the T-BLT-10 reviewer's report, as the second half of C03.15. T-BLT-13 stops the bracket `index` node from using `atIndex`/`atIdx`; this task gives the construct that those functions actually model, the `.at(i)` call, its own catalogue row and `FACADE` entry, so that "bracket: `undefined` for negative; `.at()`: from the end" is true of both constructs and tested for both. It is separate because it adds a built-in (T-BLT-07's `FACADE` and T-BLT-08's forms must exist first), whereas T-BLT-13 is a critical-path soundness fix that must not wait for them.

## Goal
`xs.at(i)` (array and readonly array) and `s.at(i)` (string) translate to Lean that elaborates and agrees with Node: a negative integer counts from the end, an index out of range is `undefined`, `NaN` reads the first element, infinities are out of range. The fractional-index case follows the Lean library (`failModel .nonIntegral`, a loud model failure) and is documented as such. No other construct uses these functions.

## Why
`TsLean.Array.atIndex` (`lean/TsLean/Array.lean:55`, "JS `a.at(i)`, ECMA-262 section 23.1.3.1") and `TsLean.JsString.atIdx` (`lean/TsLean/String.lean:385`) exist, with grid rows (`GridArray.lean`, 24 `atIndex` rows) and spec text (014 section 3, 012 section 4), but the only translator reference to them is `emitIndex` (the bracket node, wrong; T-BLT-13). The `.at()` **call** has no row: `rg -n "prototype.at"` finds no `lib:es/Array#prototype.at` in `translate/src/expr.ts` `LIB_ROWS`, the catalogue or `externals.ts`; the catalogue lists `at` only as an element-reader fact (`ELEMENT_READERS`, `packages/tsir/src/builtins/catalogue.ts`), and `front/src/lower/module-init.ts` knows it as an element read. So today `xs.at(-1)` is either refused as an unmodelled call or, if it reaches the translator as an `extCall`, emitted without a row. T-BLT-13 must not "fix" the bracket by leaving `.at()` nowhere; and the reviewer's requirement is that the two constructs be separately tested with Node.

## Findings addressed
- **C03.15** (new, `.tasks/FINDINGS.md`): the `.at()` half, closed in full together with T-BLT-13.

## Decision
- **D-03:** one catalogue row per built-in keyed by resolved origin, one `FACADE` entry per form (T-BLT-07). This task adds rows; it does not change the mechanism.

## Read first
- `packages/translate/src/facade.ts` (T-BLT-07): the row shape (`emit`, `monadic`, `receiver`), how `Array#prototype.indexOf`/`slice` rows are written; and the forms recorded by T-BLT-06 (`libCall.form`).
- `packages/tsir/src/builtins/catalogue.ts`: `ELEMENT_READERS` (`at` already there as a fact), the result relation, `throws` semantics (T-BLT-04: "can this call throw for an operand the front admits", the same reading under which `Array#at` was classified).
- `packages/front/src/lower/expr.ts` `lowerCall` / `unmodelledCallShape`: what `xs.at(0)` becomes today (record the actual output first).
- `lean/TsLean/Array.lean:55`, `lean/TsLean/String.lean:385`, spec 014 section 3 and 012 section 4, `GridArray.lean` atIndex rows.
- T-BLT-13's `Tests/IndexSemantics.lean` (the differential row between `getIndex` and `atIndex`).

## Deliverables
1. **Audit first (in the handoff):** what `xs.at(i)` and `s.at(i)` do on `main` after T-BLT-13 (refused with which code, or emitted with which text). If a lowering already exists by then (filed work landed since), this task converts the existing path into the catalogue row and does not add a second one.
2. **Catalogue and facade:** a row for `lib:es/Array#prototype.at`, `lib:es/ReadonlyArray#prototype.at` and `lib:es/String#prototype.at`: result type `T | undefined`, result relation consistent with `ELEMENT_READERS` (an element of the receiver), `throws` per T-BLT-04's reading, and a `FACADE` entry that emits `TsLean.Array.atIndex` / `TsLean.JsString.atIdx` (monadic, because both are `JsResult`).
3. **Consumers of the catalogue stay in agreement:** ownership facts (the element-reader fact already exists; the parity/classification tests of T-BLT-04 and the exhaustive-lib gate must pass with the new rows), and the SMT encoder either encodes `.at()` or reports it as unsupported as it does for other unmodelled rows; the choice is recorded.
4. **`packages/translate/test/at-call.test.ts` and `fixtures/at-call/`:** the Node-vs-Lean differential test (Interface), including the rows that put `.at()` and `[]` side by side on the same inputs.
5. **`lean/TsLean/Tests/IndexSemantics.lean`:** the `.at()`/bracket differential rows added by T-BLT-13 are extended with the `s.at(i)` string rows if T-BLT-13 did not include them; no existing row changes.

## Interface
```ts
// packages/translate/src/facade.ts (shape per T-BLT-07)
// FACADE["Array#prototype.at"]  -> TsLean.Array.atIndex  (monadic, receiver first)
// FACADE["String#prototype.at"] -> TsLean.JsString.atIdx (monadic, receiver first)
// Invariants: .at(-k) counts from the end; out of range => none; the bracket `index`
// node never reaches these rows (T-BLT-13).
```
Tests (`at-call.test.ts`, Lean-compiled through `lean()`; Node value computed fresh):
- `last(xs: number[])` = `xs.at(-1)`: non-empty (the last element), empty (`undefined`).
- `atIdx(xs: number[], i: number)` = `xs.at(i)` over `{0, 1, 2, 3, -1, -3, -4, NaN, Infinity, -Infinity}`.
- The fractional index: Node truncates, Lean fails `nonIntegral`; the test asserts the documented Lean outcome and that the declaration is not silently given a value (this is the one row where the two intentionally differ, labelled as such, matching `GridArray.lean`).
- `strLast(s: string)` = `s.at(-1)` and `s.at(i)` over the same index set.
- **The pair row:** `both(xs: number[]) = [xs[-1], xs.at(-1)]` and the string equivalent: Node gives `[undefined, last]`, Lean must give `[none, some last]`. This pins "each construct has its own semantics" in one place.
- Under a chain: `o?.a.at(-1)` follows T-BLT-12's chain helper if merged (the row is `todo`-skipped with a pointer otherwise); `xs[0]?.at(-1)` on `string[]`.
- Lean-side control: the probe rejects a guard that gives `none` for `xs.at(-1)`.

## Instructions
1. Rebase on merged T-BLT-13, T-BLT-07 and T-BLT-08. Record the audit (Deliverable 1) and the current output for `xs.at(-1)`.
2. Write the fixture and test first; the `.at(-1)` rows must fail (refusal or missing row).
3. Add the catalogue row and the `FACADE` entry; keep the exhaustive-lib and catalogue-parity gates green.
4. Run `pnpm exec vitest run packages/translate packages/tsir packages/front`; check corpus/golden movement and regenerate with the D-11 generators if it moves (justify digest claims-part changes). Regenerate the trackers.

## Tests replaced (deleted / moved)
- **New at the interface:** `at-call.test.ts`.
- **Deleted:** none; a test that pins `.at()` as unmodelled or refused (`rg -n "\\.at\\(" packages/*/test --glob "*refus*"`) is rewritten to the emitted expectation and listed in the handoff.
- **Kept unchanged (regression guards):** `index-semantics.test.ts` (T-BLT-13), `GridArray.lean`, the catalogue classification and exhaustive-lib tests, `facade.test.ts` (extended only by the new rows).

## Acceptance criteria
- [x] `pnpm exec vitest run packages/translate/test/at-call.test.ts` -> passes; every `#guard` agrees with the Node value except the labelled fractional row; the pair row is `[undefined, last]` in Node and `[none, some last]` in Lean.
- [x] The test fails before the change (refusal or missing row), control recorded in the handoff.
- [x] `rg -n "atIndex|atIdx" packages/translate/src` -> matches only in the `.at()` `FACADE` entries (the bracket path was moved off them by T-BLT-13).
- [x] The exhaustive-lib gate and catalogue tests pass: `pnpm exec vitest run packages/tsir packages/front` exits 0.
- [x] Mutation expectations, each recorded with KILLED or SURVIVED and a reason for any survivor: (M1) point the `.at()` row at `getIndex` KILLED by the `xs.at(-1)` and pair rows; (M2) point the string row at `JsString.get` KILLED by `s.at(-1)`; (M3) swap array and string function names KILLED by the string rows; (M4) emit the row non-monadic KILLED by Lean elaboration; (M5) remove the catalogue row KILLED by the exhaustive-lib gate and the test; (M6) fold `NaN` to out-of-range KILLED by the `NaN` row.
- [x] `pnpm exec vitest run packages/translate` exits 0; no unjustified change under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/`.
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **Do not reintroduce the bracket bug through the row.** The `index` node must never route through the `.at()` row (T-BLT-13 asserts it); the pair row is the guard.
- **Fractional index.** `atIndex` fails `nonIntegral` for `frac` (a model failure, by design: JS truncates and the model erased the value). Do not "fix" it here; it is a documented limit, labelled in the test.
- **Element-reader facts.** The catalogue already treats `at` as an element reader for ownership; the new row must not change that fact (a changed ownership fact is a separate decision).
- **Chains.** `o?.a.at(i)` is T-BLT-12's helper's job; this task adds no chain-specific code.

## Out of scope
- The bracket `index` node (T-BLT-13) and nested options from element-returning rows (T-BLT-15).
- Other missing array/string rows (`with`, `findLastIndex` variants, ...): each its own catalogue row.
- Changing `atIndex`/`atIdx` semantics (fractional index) or the SMT index encoding.
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T08:15Z · impl-T-BLT-14 · in-progress → review
- Audit (Deliverable 1), on `main` after T-BLT-13/12 (probed with the new fixture before any source change): `xs.at(-1)`, `xs.at(i)`, `ro.at(i)` and `s.at(i)` were NOT refused. The catalogue row (`Array#prototype.at`, `ReadonlyArray#prototype.at`, `String#prototype.at`) had no form, so the front recorded an opaque `extCall` (`x:es/Array#prototype.at`, `x:es/ReadonlyArray#prototype.at`, `x:es/String#prototype.at`), status `emitted`: `let es_Array_prototype_at_25 <- TsLeanCorpus.External.ext_es_Array_prototype_at_e430b787 xs neg_24`, error type the opaque `TslValue` carrier, no value computable (`opaque`), and no row in `LIB_ROWS`/`FACADE` (there is no `LIB_ROWS` any more: `FACADE` is keyed by form). No filed lowering existed, so this task adds one row per member, not a second path.
- Did: (1) `packages/tsir/src/builtins/forms.ts`: two `FormId`s, `Array.at` (one plain-number index over an ARRAY; a tuple, an option receiver, another arity and a non-number index are not modelled) and `String.at` (string value or string-literal receiver); no `throws` (a number index cannot make `ToIntegerOrInfinity` throw; a fractional index is a model failure, not a throw). (2) Catalogue rows: `es/array.ts` explicit rows `at` for `Array` and `ReadonlyArray` (`forms: ["Array.at"]`), `es/string.ts` explicit row `String#at` (`["String.at"]`); `at` removed from the two classified name lists (explicit rows win; a name in both is skipped, removed for clarity). No fact is overridden: `Array`/`ReadonlyArray` `at` keep `result: part(receiver)` (the `ELEMENT_READERS` fact), `throws: never`; `String#at` keeps the conservative `opaque` result (not an element reader; changing it is a separate ownership decision). (3) `packages/translate/src/facade.ts`: `FACADE["Array.at"]` = `receiverFirst("TsLean.Array.atIndex")`, `FACADE["String.at"]` = `receiverFirst("TsLean.JsString.atIdx")`, both monadic (`JsResult`) and `optionalResult: true` (the Lean result is already `T | undefined`, so T-BLT-12's chain helper flattens instead of wrapping). `expr.ts`: only a comment (the `emitIndex` doc no longer names `atIndex`/`atIdx`, so `rg -n "atIndex|atIdx" packages/translate/src` matches only the `.at()` FACADE entries). No emitter logic changed: the generic `libCall` path emits the rows. (4) SMT: unchanged, the encoder reports a `libCall` it has no numeric row for as `unsupported` (`library call lib:es/Array#prototype.at`, same as before for the `extCall`); recorded and pinned in `at-call.test.ts` (`encodeFunction(...).unsupported`). (5) Tests: `packages/translate/test/at-call.test.ts` + `fixtures/at-call/{input.ts,tsconfig.json,chain/}` (7 tests, see below); `facade.test.ts` (+3: the `optionalResult` pin now lists the two `at` forms, per-form emission and the only users of `atIndex`/`atIdx`, a tuple receiver `libCall`, `isMonadic`); `packages/tsir/test/builtins-forms.test.ts` (+1: acceptance and rejection shapes, no throw, the element-reader and `throws` facts unchanged); `vitest.config.ts` SPAWNING_TESTS +1. (6) Lean: `lean/TsLean/Tests/IndexSemantics.lean` +30 `#guard` rows (the rest of the array `.at()` index set, the whole string `atIdx` set incl. NaN, infinities, empty string, fractional failure, UTF-16 units, and `get` beside `atIdx`); no library definition or theorem changed (`atIndex`/`atIdx` untouched). (7) Spec (CCR-EL-223): EL-COMP-014 revision 1.8 (§6.3 form table and call-shape table: `at` / `Array.at`), EL-COMP-012 revision 1.3 (§6 names `String.at`: the form gate, `scripts/check-builtin-ids.mjs`, reads §6 of 012), spec/README revision 1.222.
- Tests in `at-call.test.ts` (Lean-compiled through `lean()`, Node values fresh): (a) the front records `libCall` + form for `Array` / `ReadonlyArray` / `String` and the pair functions contain a bracket `index` node beside exactly one `.at()` call; (b) every plain row (about 330 guards: `arrAt`/`roAt`/`bothAt`/`orZero`/`narrowed` over 3 arrays x 12 indexes {0,1,2,3,-1,-3,-4,NaN,+-Infinity,+-2^53}, `last`/`roLast`, `strAt` over 4 strings (incl. an astral one, UTF-16 units) x 12, `strLast`, `lastLength`, `fromEnd` (computed index), `sliceLast`/`lastField` (call-result receivers)) agrees with a fresh Node run; (c) the fractional rows (1.5, -0.5, 0.5) are labelled: Node truncates and returns a value (asserted real: `[10,20,30].at(1.5) === 20`), Lean must be `.error (.model .nonIntegral)`; (d) the pair rows `bothArr`/`bothStr`/`bothAt` = `[xs[i], xs.at(i)]`: Node `[undefined, 3]`, Lean `(none, some 3)`, also spelled out as three hand-written guards and pinned by regexes on the emitted text (`getIndex` for the bracket, `atIndex` for the call, never swapped); (e) control: a guard `last [1,2,3] = none` and a guard "both constructs agree" are rejected by the probe, the right guard passes; (f) the SMT unsupported record; (g) chains, in two passes as in T-BLT-12: the extractor's own module (the front still records every member call on an option receiver as an opaque `extCall`; externals implemented on `atIndex`/`atIdx`) and the same module with the `extCall`s re-typed into the `libCall`s a payload-selecting front would record, run through the real FACADE rows with the flatten (`chainLast`, `chainAt`, `chainStr`, `chainStrAt`, `optArr`, `headLast` = `xs[0]?.at(-1)`, `lazyIdx` (the argument `i + 0.5` is a model failure that an absent chain never reaches)), plus a chain control.
- Acceptance (real exit codes, branch tree, load 8 to 25):
  - `pnpm exec vitest run packages/translate/test/at-call.test.ts` exit 0, 7 passed.
  - Pre-change control: the same test with `packages/tsir/src` and `packages/translate/src` put back (stashed): exit 1, 5 failed / 2 passed (the two passing are the chain pass on externals and the chain control, which never needed the row). First failures: `expected [ 'extCall' ] to deeply equal [ 'lib:es/Array#prototype.at', ... ]` and Lean `Unknown identifier TsLeanCorpus.External.ext_es_Array_prototype_at_e430b787`. Sources restored (`git stash pop`).
  - `rg -n "atIndex|atIdx" packages/translate/src` -> only `facade.ts` lines 114/116/148/149 (the two entries and their comments).
  - `rg -n "\.at\(" packages/*/test --glob "*refus*"` -> one hit, `fixtures/tuples/refused.ts:79` (`p.at(0) ?? 0` on a TUPLE): still refused (a tuple is not an `Array.at` receiver; `tuples.test.ts` row `tupleIsArrayIndexed` unchanged, passes). No test pinned `.at()` as unmodelled, none rewritten or deleted.
  - `pnpm exec vitest run packages/tsir packages/front packages/smt` exit 0 (107 files, 6581 tests); `pnpm exec vitest run packages/translate` exit 0 (61 files, 641 tests); `packages/tsir/test/builtins-forms.test.ts` 24 passed. Exhaustive-lib gate (`builtins-lib.test.ts`) and catalogue tests green with the new rows.
  - `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (470 tasks; the two tracker-stale warnings are the by-design branch state); `node .tasks/tracker.mjs` exit 1 only for the stale TRACKER.md (T-BLT-10/12/13 precedent, regenerated on main at merge).
  - Generators, check form: `gen-corpus-lean` 0 (129 byte-identical), `gen-tsir-goldens` 0 (48 byte-identical), `gen-loop-examples` 0, `gen-lean-grids` 0, `gen-lean-tokens` 0. Nothing moved: no regeneration, no D-11 digest step, no `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/` change.
  - `lake build TsLean TsLeanCorpus TsLeanProofs` 0 (105 jobs); `lake build TsLean.Tests.IndexSemantics` 0; `node scripts/check-lean-axioms.mjs TsLean|TsLeanCorpus|TsLeanProofs` 0 each; `rg sorry|admit|native_decide lean/TsLean/Tests/IndexSemantics.lean` no match. `node spec/scripts/check-registries.mjs` 0, `check-links.mjs` 0, `check-ccr.mjs` 0; `node scripts/check-builtin-ids.mjs` 0 (the id gate: every `FormId` named by the specs, both ways).
  - DRT: `pnpm ts-lean drt --profile pr` exit 0 (16603 cases, PASS), `.reports/tsl/drt/pr.json` unchanged; the run rewrites `divergences.json` with `"profile": "pr"` (restored with `git checkout`, as the nightly run would). The nightly run (1000070 cases) was NOT run: the corpus and goldens are byte-identical and `pr.json` is identical, so no report can move (the DRT inputs are the corpus and the library; the library definitions are unchanged).
  - Census: `node scripts/tsl-census.mjs` on this branch, then on a clean main worktree (4db179b9), back to back: `.reports/tsl/census/qadi.json` `cmp` exit 0 (byte-identical). Tracked qadi.json restored in both worktrees, not committed. Writes outside the worktrees: only `../qadi/node_modules/.cache/tsl-census/*.json` (70 per-file tsconfigs, the known T-TRK-16 cache; nothing else under `../qadi`). The clean-main worktree was removed.
  - `pnpm check` exit 0 (`run-check: all steps passed`), ratchet "8842 tests, 0 unexpected failure(s), 3 known failure(s) still failing" (exactly 3 KNOWN-FAILURE lines, the evaluate-decision differential). Required: the diff touches `vitest.config.ts`. Load average at start 21, between 8 and 25 during the run (< 50).
- Tree: see `git rev-parse HEAD^{tree}` at the merge; base: main 4db179b9 (claim commit). Code at d84d5b8a.
- Baseline-only: yes (the 3 known failures only).
- Probes (mutations; 21, all KILLED, 0 survivors): M1 array row -> `getIndex` KILLED (plain rows, control, chain libCall pass: ill-typed `←` on a pure `Option`); M2 string row -> `JsString.get` KILLED (plain, chain libCall); M3 swap array/string function names KILLED (plain + chain); M4 / M4b array / string row emitted non-monadic KILLED (Lean elaboration); M5 remove the catalogue row KILLED (5 failures: `builtins-lib` "has a catalogue row for every member", the form-recording test, the plain rows, ...); M6 `atIndex` NaN -> out of range KILLED (plain NaN rows, both chain passes; and L1 below by `IndexSemantics.lean`); M7 `Array.at` accepts a tuple KILLED (`builtins-forms`); M8 accepts any index type KILLED (`builtins-forms`); M9 / M10 `Array.at` / `String.at` loses `optionalResult` KILLED (facade pin, chain libCall pass: `Option (Option _)`); M11 `atIdx` index never counts from the end KILLED (plain, chains); M12 `String.at` accepts an array receiver KILLED (`builtins-forms`); M13 index-first argument order KILLED (plain, control, chain). Lean library rows: L1 `atIndex NaN -> none`, L2 `atIdx NaN -> nonIntegral`, L3 `atIdx` negative from start, L4 `atIndex +Infinity -> first element`: each KILLED by `lake build TsLean.Tests.IndexSemantics` (exit 1). Tests: T1 fixture `bothArr` uses `.at` twice KILLED (the hand-written pair guard and the generated pair row), T2 fixture `last` avoids `.at` KILLED (the form-recording test), T3 the pair guard flipped KILLED (Lean `#guard`). Sources restored byte-identical after each (`git status` clean).
- Regenerated artifacts: unchanged (goldens, corpus, digest; claims-part diff: not applicable).
- Flakes: none.
- Evidence: this entry; commits a711b3c5, d84d5b8a on `tsl/T-BLT-14-at-call-row`.
- Deviations: (1) The Interface sketch keys `FACADE["Array#prototype.at"]` / `["String#prototype.at"]`; since T-BLT-07 `FACADE` is keyed by `FormId`, so the entries are `FACADE["Array.at"]` (shared by the `Array` and `ReadonlyArray` rows) and `FACADE["String.at"]`. Accepted (the mechanism, not the intent). (2) `touches` amended (PROTOCOL §6.3), nothing claimed by another open task: `packages/tsir/src/builtins/{forms,es/array,es/string}.ts` (the form and rows, the only place a form can be added), `packages/tsir/test/builtins-forms.test.ts`, `packages/translate/test/facade.test.ts`, `vitest.config.ts` (SPAWNING_TESTS), `spec/components/{012,014}-*.md` and `spec/README.md` (the form gate requires every `FormId` to be named in EL-COMP-014 §6.3 / 012 §6: CCR-EL-223, README 1.223, 014 1.8, 012 1.3; (as claimed: CCR-EL-221 / README 1.222; renumbered at the merge, see the review entry) 1.221 was held by the approved T-RUN-06 branch, not yet on main). (3) The chain rows are tested through the extractor's externals and through re-typed `libCall`s, not through a front that selects the form on an option receiver (none exists: T-BLT-12 open item 1). So `o?.a.at(-1)`, `xs[0]?.at(-1)` in a real run are still the opaque `extCall` (sound, incomplete); the FACADE rows with the flatten are proven correct for the node a payload-selecting front would record. (4) `String#at` keeps its conservative `opaque` result relation (task text: "consistent with ELEMENT_READERS"): `ELEMENT_READERS` has no `String` entry and a string's `at` is a primitive, so the ownership fact is unchanged; recorded, not changed (the task's own pitfall: a changed ownership fact is a separate decision). (5) Full nightly DRT not run (above).
- Open (for the filer): (1) FRONT, completeness (the same as T-BLT-12 Open 1): select the form on the payload of an option receiver so `o?.a.at(i)` and `xs[0]?.at(-1)` become `libCall`s with the `Array.at` / `String.at` rows instead of opaque externals; when it lands, flip the second pass of `at-call.test.ts` (`withForms`) to the extractor's own module. (2) T-BLT-15 (nested option) must list `Array.at` / `String.at` in its element-reader audit: over `(W | undefined)[]` the row's Lean result is `Option (Option W)` while the node's TSIR type is `W | undefined` (not exercised here; the flatten is its deliverable). (3) The tuple `.at()` (`p.at(0)` on a fixed tuple) stays refused (`fixtures/tuples/refused.ts`); a tuple row would need the element-type union and is not filed.
- Next: T-BLT-15 builds on the `Array.at` / `String.at` rows (the element-reader flatten point). A later form row whose Lean result is an option needs `optionalResult: true` in `FACADE` (the pin in `facade.test.ts` lists them).

### 2026-10-08T10:50Z · reviewer-T-BLT-14 · review → done (approved, with one review fix)
- Rebased twice. First onto b8cbd041 (conflict in `spec/README.md` Document Control). Then onto 1daaee1c after T-OUT-07 merged first with CCR-EL-222 and README 1.222: this task is renumbered CCR-EL-221 -> CCR-EL-223 and README 1.222 -> 1.223 (task `ccr:`, README Change History row and revision row, EL-COMP-012 1.3 and EL-COMP-014 1.8 rows; the DoD document needs no row for this CCR: `spec/scripts/check-ccr.mjs` 0). CCR-EL-223 is unique across `.tasks`, `spec` and `.plan`. `git diff --name-only main...` shows no tracker edit.
- Review finding, FIXED in `43ce7f21` (soundness): for `xs: (W | undefined)[]` the `Array.at` row gave Lean `Option (Option W)` while an element `undefined` and a missing index are one JavaScript value. Probed through `translate()` and real Lean: a returned result, `?? d`, `x !== undefined` narrowing and a pair do not elaborate (loud `Type mismatch`), but `const x = xs.at(i); return x === undefined` and `xs.at(i) === undefined` elaborate and are SILENTLY WRONG for an element `undefined` (`isNone` of the outer option: `[1, undefined].at(1) === undefined` is `true` in Node, `false` in Lean). Before this task the call was the opaque external (sound), so the row introduced a silent-wrong path. Fix: `FORMS["Array.at"].accepts` refuses an element type that may be undefined (`option`, `undef`, `void`, `opaque`, `lib`, an unresolved `ref`), so the call stays the opaque external until T-BLT-15's flatten, which lifts the guard. Pins: `builtins-forms.test.ts` (option, undef and null-option elements unmodelled, string elements modelled) and `at-call.test.ts` (8th test, fixture `at-call/optional`: `(number | undefined)[]` stays an `extCall`, `number[]` is `Array.at`). The bracket read has the same class on main (`const x = xs[i]; x === undefined` over `(number | undefined)[]` is silently wrong too: T-BLT-15's `index` half; its text calls the class "loud", which is false for the `=== undefined` shape).
- Own probes (Node vs real Lean through `translate()`, about 220 guards, all agree except the labelled ones): index 0, -1, -n, n, past the end both ways, `NaN`, +-Infinity, -0, +-2^53, +-1e21, empty array and string, readonly arrays, string-literal receivers (parameter and `const S = "abcdef"`), emoji and surrogate pairs (UTF-16 units), `.at` in a `map` callback with the callback index, a closure index, the generic `gen<T>(xs: T[], i)` (monomorphised), arrays of arrays and of records, `xs.at(-1)?.length`, `xs.at(-1)?.length ?? -1`, `xs.at(0) ?? d`, `xs.at(i ?? -1)`, `xs.at(xs.length - 1)`, `xs.at(xs.length)`, `s.at(s.length - 1)`, a call-result receiver, `xs.at(-1)!`. `xs.at(-1)!` on an empty array: Node gives `undefined`, Lean fails `.model .unsupported` (the existing non-null assumeCast: loud, no value). Opaque and sound (incomplete): `xs.at(-1)?.toFixed(1)` (member on an option receiver: T-BLT-31), a `"ab" | "cde"` literal-union receiver, `xs?.at(i)`; refused by the front: `(string | null)[]`, a `number[] | string` receiver, tuple `.at(0)`. Fractional index: Node truncates (`[10,20,30].at(1.5) === 20`), Lean fails `.model .nonIntegral`; DRT (`packages/drt/src/compare.ts`) classifies a Lean `fail` as bucket `outside` (`fail:nonIntegral`) whatever Node did, never a divergence; judged acceptable (outside the model, not a wrong value).
- Deviations judged: FACADE keyed by form (accepted, the mechanism since T-BLT-07); `touches` amendments accepted (each file is the only place a form, a row, SPAWNING_TESTS or the form-id spec gate lives); chain rows in two passes as T-BLT-12 (accepted; completeness is T-BLT-31); `String#at` result relation left conservative `opaque` (accepted: a string is not an element reader, an ownership change is a separate decision); nightly DRT not run (accepted: corpus, goldens and `pr.json` unchanged, library untouched, the review fix only narrows the forms).
- Mutations (20 run, 19 KILLED, 1 equivalent): R1 array row to `getIndex`; R2 string row to `JsString.get`; R3 array row loses `optionalResult`; R4 review fix reverted; R5 `option` check only; R6 `Array.at` accepts a tuple; R7 accepts any index type; R8 `String.at` accepts any receiver; R9 the array `at` row points at `Array.concat`; R10 `String#at` row loses its form; R11 `Array.at` max arity 2; R13 array and string function names swapped; R14 bracket `index` emits `atIndex` (index-semantics test); L1 `atIndex` NaN to none; L2 `atIndex` +Infinity to the first element; L3 `atIndex` negative counts from the start; L4 `atIndex` fractional to none; L5 `atIdx` negative from the start; L6 `atIdx` +Infinity to an empty string: all KILLED (the `L*` by `lake build TsLean.Tests.IndexSemantics`, which also builds the edited library file). R12 `String.at` `min: 0` SURVIVED, equivalent (`accepts` already rejects a missing index). Sources restored after each.
- Re-run on the rebased tree with the fix (load 14 to 25): `lake build TsLean TsLeanCorpus TsLeanProofs` 0; `lake build TsLean.Tests.IndexSemantics` 0; `check-lean-axioms` TsLean, TsLeanCorpus, TsLeanProofs 0, 0, 0; `check-builtin-ids` 0; spec `check-registries`, `check-links`, `check-ccr` 0, 0, 0; `gen-corpus-lean`, `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` all 0 (nothing moved); `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `pnpm ts-lean drt --profile pr` 0 (16603 cases, PASS; `pr.json` unchanged; `divergences.json` profile field rewritten to `pr` and restored); census `qadi.json` `cmp` branch vs clean main b8cbd041, back to back: exit 0, byte-identical (tracked file restored, not committed). Writes outside the worktrees: only `../qadi/node_modules/.cache/tsl-census/*.json` (T-TRK-16).
- Open (for a plan filer on main): (1) T-BLT-15 must lift the `Array.at` element-undefined refusal in `packages/tsir/src/builtins/forms.ts` when it flattens, add `.at()` over `(W | undefined)[]` rows to its test, list `forms.ts` in its `touches`, and correct "loud, never a wrong value" (false for the `=== undefined` shape, bracket and `.at`). (2) T-BLT-31 (form selection on an option receiver's payload) for `o?.a.at(i)` and `xs[0]?.at(-1)`.
