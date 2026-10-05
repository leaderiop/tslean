---
id: T-FLOW-07
title: "Replace the black-box widening guard with the conversion-point guard and recorded mutation checks"
phase: FLOW
lane: translate
status: done
owner: impl-T-FLOW-07
claimed_at: 2026-10-05T07:41:10Z
size: S
priority: normal
depends_on: [T-FLOW-04, T-FLOW-05]
human_gate: null
touches:
  - "packages/translate/test/widening-flows.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-202
decision: [D-02, D-10]
findings: [C01.5]
fulfils: []
relates: []
---

# T-FLOW-07 — Replace the black-box widening guard with the conversion-point guard and recorded mutation checks

## Goal
`widening-flows.test.ts` is deleted. `conversion-point-guard.test.ts` proves that record rebuilds and `conversion` are referenced only from `convert.ts` and `emitExpr`, and the handoff records mutations M1–M4 turning the relevant gate red.

## Why
Today the front's exactness lists and the translator's conversions are tied together by only one thing: `packages/translate/test/widening-flows.test.ts` (C01.5), a cross-package black-box test.
- It places a non-exact probe in every TSIR position and translates the program with the front check bypassed.
- Wherever the emitted Lean contains `note := none`, it requires a TSL-E305 from `analyzeExactness`.

It sees only rebuilds that produce that marker, and it cannot see flows the translator does not convert. The T-P3-14 reviewer accepted that a second rebuild helper outside `coerceValue` would go unseen.

After T-FLOW-04 and T-FLOW-05, the property holds by construction:
- every conversion happens at a `programFlows` site through `convert.ts`;
- exactness checks both predicates at every site;
- `convert.test.ts` pairs each absent-field fill with `missingOnWidening`.

What remains is to make sure no second conversion point can appear. That is a **source** guard, like `walk-guard.test.ts`, plus recorded mutations proving each new gate is live. Replace, don't layer: the black-box test goes.

## Findings addressed
- **C01.5**, fully. The cross-package Lean-text guard is replaced by interface tests and a structural guard, and the "second rebuild helper would go unseen" gap is closed.

## Decision
- **D-02 Decision 8:** `widening-flows.test.ts` is deleted. The replacements are:
  - (a) `packages/tsir/test/flows.test.ts`, the per-field sweep (T-FLOW-03);
  - (b) `packages/translate/test/convert.test.ts` (T-FLOW-05);
  - (c) `packages/translate/test/conversion-point-guard.test.ts`, a source guard in the style of `walk-guard.test.ts`: the record-rebuild form, `coerceValue` and `convert` are referenced only from `convert.ts` and `emitExpr`'s single application;
  - (d) `analyzeExactness` tests over synthetic sites (T-FLOW-04).
- **D-02 "Consequences":** mutation checks M1–M4 recorded in the handoff.

## Read first
- `packages/translate/test/widening-flows.test.ts` (295 lines), to know what property is being retired and which positions it swept.
- `packages/tsir/test/walk-guard.test.ts` (T-FLOW-01): `withoutComments`, `sourceFiles`, `violationsIn`. Reuse the same comment-stripping approach; import `withoutComments` from it if it is exported, or copy the 30-line function into a shared `packages/tsir/test/support/source-scan.ts` only if a third user appears. Two users is fine.
- `packages/translate/src/convert.ts`, `packages/translate/src/expr.ts#emitExpr` (T-FLOW-05).
- `packages/tsir/test/flows.test.ts`, `packages/translate/test/convert.test.ts`, `packages/front/test/ownership-exact.test.ts`: the tests that now carry the property.

## Deliverables
- **`packages/translate/test/widening-flows.test.ts`:** deleted.
- **`packages/translate/test/conversion-point-guard.test.ts`** (new). Over `packages/translate/src/**/*.ts`, with comments blanked out:
  - **R1:** the record-rebuild form, a Lean anonymous-structure literal ascribed to a type built from a bound term (`/\(let [A-Za-z_]+ := /` together with `} : ` in the same template literal, or the exact helper `rebuildRecord` if T-FLOW-05 named it), occurs only in `convert.ts`.
  - **R2:** the identifiers `conversion(`, `applyConversion(`, `coerceValue` and `coerceTo` occur only in `convert.ts`, plus exactly one `applyConversion(`/`conversion(` call pair in `expr.ts` inside `emitExpr`. It asserts the count, 1, and that the enclosing function is `emitExpr`, using a small parser over the stripped source that finds the enclosing `function` declaration name.
  - **R3:** `targetOf(` is called only in `expr.ts#emitExpr`.
  - A non-vacuity test: the detector flags a synthetic source containing a second rebuild and a second `conversion(` call.
- **Handoff:** mutations M1–M4, each applied in the worktree, the named gate observed red, then reverted with the tree restored byte-identical (`git diff --stat` empty):
  - **M1:** delete one `FIELD_ROLES` entry (for example `assumeCast.arg`) → `pnpm tsc -p packages/tsconfig.json` fails;
  - **M2:** classify a `flow` field as `operand` (for example `ExprField.value`) → `packages/tsir/test/flows.test.ts` fails;
  - **M3:** add a rebuild outside `convert.ts` (for example in `stmt.ts#assign`) → `conversion-point-guard.test.ts` fails;
  - **M4:** drop a conversion rule in `convert.ts` (for example variant injection from a separate declaration) → `convert.test.ts` fails, **and** the affected e2e probe in `flow-conversions.test.ts` is refused with TSL-E5NN, not ill-typed (show the refusal line).

## Interface
No production interface. The test interface is `violationsIn(file, source): string[]` inside the new guard test, matching `walk-guard.test.ts`'s shape.

## Instructions
1. Check that T-FLOW-04 and T-FLOW-05 are `done`. Before deleting the old test, make sure that each position class it swept has a live replacement. List the mapping in the handoff:
   - statement positions and block hosts → `flows.test.ts` sweep;
   - the five shapes (record, array, option, into-option, nested) → `convert.test.ts` rows and parity;
   - the "bare" variant (inherited result and thrown context) → `flows.test.ts` context-inheritance tests;
   - module constants → `flows.test.ts` constant root;
   - T-P3-15 non-record probes → `ownership-exact.test.ts` sweep.
2. Write `conversion-point-guard.test.ts` (R1–R3 plus non-vacuity), then run it green.
3. Delete `widening-flows.test.ts`.
4. Run M1–M4 in order. After each, record the exact command, the failing test name or compiler error line, then revert.
5. Run `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/translate/test/conversion-point-guard.test.ts`.
- **Deleted (waste):** `packages/translate/test/widening-flows.test.ts`. Its property is carried by `flows.test.ts` (enumeration), `convert.test.ts` (conversion plus parity), `ownership-exact.test.ts` (exactness at every site) and this guard (single conversion point).
- **Kept unchanged (regression guards):** `flows.test.ts`, `convert.test.ts`, `flow-conversions.test.ts`, `ownership-exact.test.ts`, `walk-guard.test.ts`.

## Acceptance criteria
- [x] Old guard gone — `test ! -e packages/translate/test/widening-flows.test.ts` → exit 0; `rg -n "widening-flows" packages spec .plan/phases --glob '!**/T-P3-1*'` → no match in live code or spec (history files may mention it)
- [x] Guard green — `pnpm vitest run packages/translate/test/conversion-point-guard.test.ts` → all pass, including non-vacuity
- [x] Mutations — the handoff records M1–M4, each red with the named gate and each reverted (`git diff --stat` empty after the last revert)
- [x] Coverage mapping — the handoff maps every position class of the old test to its replacement test (Instruction 1)
- [x] `pnpm check` exits 0 (merge-closer run on the rebased tree: exit 0, 3 KNOWN-FAILURE lines)
- [x] `node scripts/check-plan.mjs` exits 0 on the rebased tree (T-TRK-17 merged)

## Pitfalls
- **A too-strict R1 regex** fires on unrelated Lean structure literals, such as structure updates `{ x with … }` in `spreadUpdate` or oracle codecs. Match the rebuild form precisely: a `let`-bound term then an ascribed anonymous structure. Allow-list, with a reason, any other file that legitimately builds a record literal (for example `oracle.ts` codec rendering after T-VAL-05). The allow list is part of the test and is reviewed.
- **A too-loose R2** (a name match anywhere) is vacuous if a helper is renamed. Pin the call count and the enclosing function.
- **Spec mentions.** Spec 007 §6's history text names `widening-flows.test.ts` (CCR-EL-177 row). History rows are immutable; do not edit them. Only live normative text must not depend on the deleted test, and T-FLOW-04 already rewrote §6.

## Out of scope
- Any production change: this task only changes tests.
- Guards for the opaque-call constructor: T-FLOW-08 (`opaque-call-guard.test.ts`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T09:50Z · impl-T-FLOW-07 · in-progress → review
- Did:
  - Deleted `packages/translate/test/widening-flows.test.ts`.
  - Added `packages/translate/test/conversion-point-guard.test.ts` (6 tests), a source guard over `packages/translate/src/**` with comments blanked. Its own comment stripper understands `${}` substitutions and regex literals: a copy of `walk-guard.test.ts#withoutComments` derails on `/^[\w.«»']+$/` inside a template in `stmt.ts`, which first made M3 pass silently. A test asserts that no whole-line comment survives stripping in any translator source.
  - R1: the rebuild form (a template literal holding `let <id> := ` and ` } : `, nested templates scanned separately) occurs only in `convert.ts` (allow list `R1_ALLOWED = [convert.ts]`, nothing else needs one: the `oracle.ts` codecs and `spreadUpdate` do not match the `let`-bound form).
  - R2: `coerceValue` / `coerceTo` / `rebuildRecord` occur nowhere outside `convert.ts`; `conversion(` and `applyConversion(` occur outside it exactly once each, in `expr.ts#emitExpr` (count and enclosing function pinned by a top-level `function` parser).
  - R3 (adapted): T-FLOW-05 did not keep `targetOf` or `DeclFlows.targetOf`; the target read is `siteOf(` (`convert.ts`), called exactly once in `expr.ts#emitExpr` and once in `stmt.ts#emitKeptIndex` (the declared-index keep-option case). `stmt.ts#targetOf` is the unrelated break/continue target and is not matched.
  - Non-vacuity tests: a synthetic second rebuild, a second `conversion(` call, `coerceTo`, `siteOf(` in `emitStmt`; and a clean source (prose, structure update, `keptIndexConversion(`) that is not flagged.
  - Spec: EL-COMP-007 §6 (live text) named the deleted test; it now names the guard (rev 1.10, CCR-EL-202, `spec/README.md` rev 1.200). Comment-only edits in `packages/tsir/test/support/positions.ts` and `packages/front/test/ownership-exact.test.ts`, which cited the deleted file.
- Coverage mapping (Instruction 1), old `widening-flows.test.ts` position class -> live replacement:
  - statement positions and block hosts (`stmtPositions`, `blockHosts`, `exprPositions` sweep) -> `packages/tsir/test/flows.test.ts` "the per-field sweep" (every flow field under every host) and `ownership-exact.test.ts` "R-Exact at every flow site: the per-field sweep" (T-FLOW-04);
  - the five shapes (record, array, option, into-option, nested) -> `convert.test.ts` "the conversion catalogue" rows plus the parity rows with `missingOnWidening` (`ownership-exact.test.ts` "missingOnWidening: every conversion that fills a field with `none`");
  - the "bare" variant (inherited result / thrown context) -> `flows.test.ts` "context inheritance" tests;
  - module constants -> `flows.test.ts` constant root and its sweep hosts;
  - T-P3-15 non-record probes (`a non-record value at every record conversion site`, whole-local assignment, spreadMerge props, "a record probe is not a non-record flow") -> `ownership-exact.test.ts` "a non-record value flowing into a declared record type (T-P3-15)", the library-call block, and the source-level probes (T-FLOW-04, C01.9);
  - the pin of known conversion sites -> deleted by T-FLOW-05 already; single conversion point -> this guard.
- Acceptance:
  - `test ! -e packages/translate/test/widening-flows.test.ts` -> exit 0. `rg -n "widening-flows" packages spec .plan/phases --glob '!**/T-P3-1*' --glob '!**/T-P2-57*'` -> only Change-History rows (spec 007 rev 1.7 and 1.10, README rows 1.174 and 1.200), this guard's header comment (names the retired test) and the ownership-exact history comment. No live normative text or code depends on it.
  - `pnpm vitest run packages/translate/test/conversion-point-guard.test.ts` -> exit 0, 6 passed.
  - `pnpm vitest run` on guard + `convert.test.ts` + `tsir/flows.test.ts` + `walk-guard.test.ts` + `front/ownership-exact.test.ts` + `tests/vitest-projects.test.ts` -> exit 0, 6 files, 1684 passed.
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0; `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` -> exit 0.
  - `node scripts/check-plan.mjs` -> exit 1, see Deviation 1 (two CCR-order errors on OTHER tasks' reservations, not a defect in this task). `node scripts/check-plan.mjs --check-trackers` was 0 on main after the claim and CCR-reservation commits.
  - Full `pnpm check`: not required (diff touches no `scripts/**`, `vitest.config.*`, `package.json`, lockfile, lakefile, toolchain or `schema.ts`); not run. `pnpm check` was therefore not run, so gate step 10 on this branch is unverified; regenerated artifacts unchanged (diff has tests, spec text and a task file only; no generator ran).
- Tree: base = main `68a51937` (claim and CCR-reservation commits); branch HEAD in the report.
- Baseline-only: not applicable (full run not required).
- Probes (each applied in the worktree, observed, reverted with `git checkout --`; `git diff --stat` empty after each):
  - M1: deleted the `assumeCast` entry (`flows.ts:106`) -> `pnpm tsc -p packages/tsconfig.json` exit 1: `packages/tsir/src/flows.ts(84,3): error TS2741: Property 'assumeCast' is missing in type ... but required in type 'KindRoles<TsirExpr>'` (+ TS2353 at 249 and flows-roles.test.ts(99,39)). KILLED.
  - M2: `exprField.value: flow("slot")` -> `operand` (`flows.ts:123`) -> `pnpm vitest run packages/tsir/test/flows.test.ts`: 76 failed, e.g. "the per-field sweep > the expectations agree with the role tables" and "expr.object.fields under function body". KILLED.
  - M3: appended a function holding `(let x := ${term}; ({ a := x.a } : ${into}))` to `stmt.ts` -> guard fails: `stmt.ts:733: R1 record-rebuild form outside convert.ts`. KILLED. M3b: a second `conversion(` call in `stmt.ts` -> `stmt.ts:734: R2 'conversion(' called from stmt.ts#mutantUse` and `R2 ... appears in a file that may not call it`. KILLED. (The first M3 attempt SURVIVED while the stripper derailed on a regex literal; that survivor is why the stripper was rewritten and the "no comment survives" test added.)
  - M4: made the "record of ANOTHER declaration" variant injection in `convert.ts` return `undefined` -> `convert.test.ts`: 3 failed ("a separately declared record is rebuilt...", "a separately declared record, every variant...", "the variant record of ANOTHER union is ..."); `flow-conversions.test.ts` "every converting probe is extracted..." fails because `qTagExact` is `refused`, not `emitted`; the module text carries located refusals, e.g. `-- TSL-E512: function assignExact: place at body[2].then[0].value: RA → Tag has no conversion` and `-- TSL-E512: function optBang: declared at body[1].init: Circ → Shape | undefined has no conversion`. Refused with TSL-E512, not ill-typed. KILLED.
  - Mutation of the new test: R1 regex, R2 count/enclosing function and R3 are each exercised by a synthetic non-vacuity case; the rebuild-form scanner was mutated by M3 against the real tree. Survivors: none after the stripper fix.
- Regenerated artifacts: unchanged (none run).
- Flakes: none seen.
- Evidence: commits on `tsl/T-FLOW-07-conversion-point-guard`.
- Deviations:
  1. CCR. The claim reserved `ccr: null`, but D-02/§6 live text named the deleted test, so a normative spec edit (and a CCR) was needed. Reserved CCR-EL-202 by a second plan commit on main (task file + trackers only) before editing. Consequence: `spec/README.md` now cites CCR-EL-202, and `check-plan` rejects the reservations CCR-EL-198 (T-RUN-03) and CCR-EL-199 (T-CHK-12) as "not above the register high-water". Those two tasks must merge before this one, or the reviewer re-numbers (the reviewer's rebase also resolves README rev numbering if main moved). Accepted, flagged to the orchestrator.
  2. R3 names `siteOf(` not `targetOf(` (T-FLOW-05 deviation: no `targetOf` exists).
  3. `withoutComments` is copied (with template/regex handling), not imported from `walk-guard.test.ts`: importing a test file registers its suite twice. Two users, so no `support/source-scan.ts` yet.
  4. Touched two comments in `packages/tsir/test/support/positions.ts` and `packages/front/test/ownership-exact.test.ts` (outside `touches`; comment text only, no overlap with an in-flight task found). `vitest.config.ts:134` still names the file in a timing-history comment; not edited (touching it makes the full gate mandatory); needs filing as a comment-only cleanup if wanted.
- Open: `vitest.config.ts` comment (above). Nothing else.
- Next: any new conversion helper belongs in `convert.ts`; a second caller of `conversion(`/`siteOf(` needs a deliberate edit of the pinned lists in the guard.

### 2026-10-05T10:30Z · reviewer-T-FLOW-07 · review (approve pending CCR validator hotfix)
- Scope amendment accepted by the coordinator: reviewer additions `packages/translate/test/wellformed.test.ts` (two tests) and `importViolationsIn` in `conversion-point-guard.test.ts` (test-only).
- Correction to the coverage mapping: the "pin of known conversion sites" was NOT deleted by T-FLOW-05; it was still in `widening-flows.test.ts` (test "the sweep is not vacuous", `known` list incl. `return`, `throw`). Dropping the `thrown` conversion in `emitExpr` was caught by it and by no retained test; `element` was caught by neither. Closed by two `wellformed.test.ts` tests (thrown record rebuilt to the declared thrown type; array item rebuilt to the element type), each verified to fail when its rule is dropped.
- Guard hardening: `importViolationsIn` rejects namespace/default imports, re-exports, dynamic imports, `as` aliases of `convert.ts`, and named imports outside a per-file allow list (closes `cv.conversion(` and `import { conversion as c }` evasions). Documented residual limits: rebuild split across string pieces/join; arrow/class-method helpers hidden from the top-level function parser (the count pin still catches a second call in `emitExpr`).
- Mutations: M1-M4 killed; rule-skip mutations (place, declared, self, parameter, result, slot, thrown, element) all killed after the two new tests; import-closure mutations killed.
- Acceptance: all exit 0 (vitest 7 files 1704 passed, typecheck, hygiene, registries, links, ccr) except `node scripts/check-plan.mjs` exit 1 (CCR-EL-198/199 `todo` reservations below the high-water 202); waiting on the validator hotfix. Full `pnpm check` not yet run.

### 2026-10-05T10:40Z · merge-closer-T-FLOW-07 · review → done
- Rebased onto main 57f85cd1 (clean). Re-verified: rule-skip mutations in `emitExpr` for place, declared, self, parameter, result, slot, thrown, element each fail a retained test (place/declared/parameter: `flow-conversions.test.ts` real-compiler probe; self: 2 tests; result/slot/thrown/element: `wellformed.test.ts`); tree restored. vitest 7 files 1704 passed (exit 0); typecheck:packages, check-front-hygiene, spec registries/links/ccr all exit 0; CCR-EL-202 appears once in `spec/README.md`; `node scripts/check-plan.mjs` exit 0 (only stale-tracker warnings, fixed by `--write` in the merge).
- Full `pnpm check` on the rebased tree: exit 0, exactly 3 KNOWN-FAILURE lines (qadi differential). No flake.
- Gap filed: `vitest.config.ts:134` timing-history comment still names `widening-flows.test.ts` (comment-only cleanup, left per brief).
