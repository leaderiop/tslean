---
id: T-P5-09
title: "JSON.parse boundary: a guarded unknown result and the ASSUMED cast"
phase: P5
lane: adapters
status: done
owner: wf48-impl-T-P5-09
claimed_at: 2026-12-12T05:49:50Z
size: L
priority: normal
depends_on: [T-P5-06, T-P0-45]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/adapters/json.ts"
  - "packages/translate/src/adapters/json.ts"
  - "packages/translate/src/facade.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "lean/TsLean/Lib/Json.lean"
  - "packages/front/test/adapter-json.test.ts"
  - "packages/front/test/fixtures/adapter-json/**"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/assumption-lint.test.ts"
  - "packages/translate/test/adapter-json.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/cli/test/verify.test.ts"
  - "scripts/check-assumptions.mjs"
  - "scripts/run-check.mjs"
  - "fixtures/apps/json-parse.ts"
  - "fixtures/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "packages/translate/test/sourcemap.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-016, ADR-EL-001]
evidence: []
ccr: CCR-EL-299
---

# T-P5-09 — JSON.parse boundary: a guarded unknown result and the ASSUMED cast

## Goal

`JSON.parse(s)` becomes a verified trust boundary: its result is `unknown`-typed and is admitted only through verified narrowing guards (`typeof v === "number"`, `Array.isArray`, field tests), or through an explicit cast `JSON.parse(s) as T` recorded as an ASSUMED `cast` assumption. Today both shapes are refused (`TSL-E100`: the lib result is `any`; `TSL-E101`: `unknown` is not modelled in v0).

## Why

The JSON half of T-P5-06's Goal that T-P5-06 could not deliver inside its touches (its handoff, 2026-11-30): there is no `unknown` TSIR type, no Lean carrier for a parsed JSON value, and no external whose result type is chosen per call site. JSON is the most common trust boundary in business code (T-P5-06 Why).

## Read first

- `.plan/phases/P5-adapters/tasks/T-P5-06-json-adapter.md` (the handoff entry)
- `spec/components/011-effect-adapter.md` §12
- `spec/components/007-ownership-tier1.md` §6 (exactness; the `JSON.parse(src)` counterexample)

## Deliverables

- an `unknown` TSIR type (schema version bump) with a Lean carrier for a parsed JSON value (`TsLean.Json.Value`), `JSON.parse` modelled as a fallible parse into it (a `SyntaxError` is a throw), and the guard forms that narrow it
- the cast `JSON.parse(s) as T` as an `assumeCast` with a located `cast` assumption (ASSUMED), its DRT generator producing only `T` values
- tests at `extractProgram`, a corpus example under DRT

## Instructions

1. Decide the representation with the TSIR owners first (schema change: every consumer of `TsirType` sees a new kind).

## Acceptance criteria

- [x] a guarded `JSON.parse` result and a cast are extracted, translated, built and DRT-green on a corpus example (`fixtures/apps/json-parse.ts`: `pnpm -s ts-lean drt --profile pr --only v:apps/json-parse.ts` exit 0, 8 functions, 1401 cases, agree 1357, outside 44, divergences 0; the PR pin re-taken after T-P0-74, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` exit 0, see the 2026-12-12T09:40Z handoff)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (reviewer wf49-rev-T-P5-09, §9 step 5 solo full gate, 2026-12-12T10:12Z: exit 0, baseline-only)

## Pitfalls

- `JSON.parse` of a numeric literal beyond the safe range rounds (`JSON.parse("9007199254740993")` is `9007199254740992`): the number rows of EL-COMP-006 must decide it, never the mathematical integer.
- A record type of a cast says nothing about extra keys at runtime (EL-COMP-007 §6 counterexample): the cast value is not exact.

## Out of scope

- A reviver; `JSON.stringify` (T-P5-06, T-P5-10)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T12:00Z · wf17-plan-H14 · todo (plan amendment, PROTOCOL §6.3: re-scoped as a dependent of the one `unknown` construct)
- H-14 (owner, 2026-12-01): `unknown` is one ADR-EL-001 construct with one carrier, `TsLean.Unknown`, owned by T-P0-45 (which also owns the `unknown` TSIR type and the narrowing guards). This task adds **only** the `JSON.parse` external and the ASSUMED cast. A parsed JSON value is `TsLean.Unknown` restricted by an `isJson` predicate (no `other`, no `undef`, finite numbers, unique keys); `lean/TsLean/Lib/Json.lean` defines **no** separate JSON value type. The Deliverables' "an `unknown` TSIR type … `TsLean.Json.Value`" is superseded: reuse T-P0-45's type and carrier.
- Spec 007 R6/R8: this task's `JSON.parse(s) as T` cast, and any `x is DeclaredRecord` predicate it admits, recover a declared record from `unknown`, so this task carries the R6/R8 revision (aliasing of the recovered record) with a CCR reserved at claim. Until that revision lands, such a path is refused; R8's vacuous relation stays sound for every path that does not recover a declared record.
- `depends_on` += T-P0-45; `touches` += `spec/components/007-ownership-tier1.md`, `spec/README.md`; `adrs` += ADR-EL-001.

### 2026-12-12T08:40Z · wf48-impl-T-P5-09 · in-progress → blocked (blocker: T-P0-74, the DRT pin `.reports/tsl/drt/pr.json`)
- Did (design, decided per H-14: no schema change, no new TSIR kind, no new diagnostic code):
  - catalogue (`packages/tsir/src/builtins/forms.ts`, `es/object.ts`): the call form `JSON.parse` (one argument whose `ToString` is the value: a string, string literal or string enum; `throws: "SyntaxError"`; result `unknown` or a target `jsonParseShape` decodes: number, string, boolean, `null`, `T | null`, arrays and records of them, optional / `T | undefined` fields; refused: literal, enum, tuple, union, Map/Set, `undefined`, recursive record, field always `undefined`, optional `T | null` field, lone-surrogate key). The explicit `JSON#parse` row replaces the classified `parse` group line (catalogue golden: forms and clause only, facts unchanged).
  - front (`packages/front/src/adapters/json.ts`, one line in `lower/expr.ts`): the call's `any` result is typed at the call site: `unknown` where the context takes an `unknown` value (declaration initialiser, `return`, arrow body, call/new argument; parentheses walked; checker contextual type has `unknown`), or the cast target `T` under `JSON.parse(s) as T` / `<T>JSON.parse(s)` (the existing `assumeCast` and its `a:cast.N` assumption; a target the mapper refuses keeps the `any`). Everywhere else the `any` and `TSL-E100` stay.
  - translator (`packages/translate/src/adapters/json.ts`, `facade.ts`): `JSON_PARSE_ROW`: `TsLean.Json.parse TsLean.Json.syntaxError s` for `unknown`, `TsLean.Json.parseAs <decoder> TsLean.Json.syntaxError s` for a cast (decoder spelled by `decoderOf`; `TSL-E500` for a target with no decoder or a record without Lean names). The thrown type of the opaque `lib es/SyntaxError` is `TsLean.TslValue` (existing `errorTypeOf`).
  - Lean (`lean/TsLean/Lib/Json.lean`): `parse` over UTF-16 code units (ECMA-404 grammar, fuel `4·len+4`), numbers by EL-COMP-006 (exact safe integer → `int`; unsafe integer → `unsafeNumber`; non-integral → `nonIntegral`; the first lossy number is reported only once the whole text is JSON, so a later syntax error still throws), objects by `CreateDataProperty` (repeated key: first position, last value) in [[OwnPropertyKeys]] order; `isJson` (inductive Prop) restricts `TsLean.Unknown`, no JSON value type; decoders `dNum … dOptField` (an absent optional key that `Object.prototype` holds is not decoded) and `parseAs` (`unsupported` when the value is no `T`). 64 `#guard`s whose expectations are Node's `JSON.parse` of the same text.
  - corpus example `fixtures/apps/json-parse.ts` (7 exports + the sample-text constant; guarded reads and three casts, each catching the `SyntaxError`), provenance row in `fixtures/README.md`, `SKIP` entry in `scripts/run-check.mjs` (no legacy proof pairing, like `json-keys.ts`).
  - assumption lint (`scripts/check-assumptions.mjs`): a `JSON.parse` call is now covered by an `external` **or** an `any` assumption at its line (the front records the library's `any` result, `a:trust-N` `k: any`, at every extracted call); before, the lint required `external`, which no modelled form records. Any other occurrence still needs its own kind. Not a weakening: an extracted call with no assumption at its line still fails (test in `assumption-lint.test.ts`).
  - oracle test (`packages/translate/test/oracle.test.ts`): a Node result that is not of the declared type (only a violated ASSUMED cast produces one: `settingsRetries` on `{}`) is the outcome `nodeIllTyped`, which agrees with nothing but a model failure (classified `outside:fail:unsupported`, as the DRT does). Before, encoding it threw and aborted the test.
  - specs (CCR-EL-299): EL-COMP-011 §12 rewritten (1.7), EL-COMP-012 §6 string rows of `JSON.parse` (1.5, also names the form for check-step 83), EL-COMP-007 §6 note on R6/R8 (1.20: the one admitted recovery of a declared record from `unknown` is the decoded, fresh, non-exact `JSON.parse` cast; `v as T` and `x is DeclaredRecord` on an `unknown` value stay `TSL-E101`), `spec/README.md` 1.297.
- Acceptance:
  - `pnpm -s typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (warnings: trackers stale on a branch, by design)
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (293 registered, 293 cited); `node scripts/check-builtin-ids.mjs` exit 0
  - `node scripts/check-lean-axioms.mjs TsLean` exit 0 (clean); `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0 (clean)
  - `npx vitest run packages/front` (with translate) 11105 passed + the two then-failing files fixed and re-run: `lower-panic.test.ts` 306 passed (the sweep now includes `adapter-json`), after the last commit `lower-panic + adapter-json + assumption-lint` 378 passed
  - `npx vitest run packages/translate`: all passed after the oracle-test change (`oracle.test.ts` 15 passed alone)
  - `npx vitest run packages/tsir` exit 0, 1962 passed
  - `npx vitest run packages/cli` 878 passed, 1 failed: `drt-gate.test.ts` "the committed pin is fresh (T-P4-14)": the blocker below
  - `npx vitest run tests` 1028 passed, 3 failed: the known `evaluate-decision.differential` baseline only
  - check-steps one at a time (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step …`), all exit 0 after the last commit: 50-lake-tslean, 51-lake-tslean-tests, 52-lake-tslean-examples, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 81-lean-scenarios, 82-lean-seam, 83-builtin-ids, 84-translate-imports, 85-extract-callers, 88-census-generality-fresh; **80-drt-pr exit 1** (stale pin, below)
  - §7 exception (a) applies (the diff touches `scripts/**`): implementer full `pnpm check` once (detached): exit 1, the only failing step `80-drt-pr` (STALE PIN on 8 modules: `apps/json-parse.ts` new, and 7 modules whose TSIR changed only by the `a:trust-N` renumbering the new module's `any` assumptions shift); every other of the 86 steps ok. Divergences 0, flaky 0, harness 0 in that run (115 functions, 22204 cases).
  - `pnpm check` exits 0: not yet (blocked); deferred to §9 step 5 after the re-pin.
- Tree: `465325a8d881b69d6f6be9ebc1901d4e6befa33b` before this entry; base `4967bffa` (main at claim).
- Baseline-only: no (80-drt-pr fails until the re-pin).
- Probes: implementer mutations, each against its killing test: front adapter 11 (parentheses walk, cast branch, angle-bracket cast, `unknown`-context check, each `takesTheValue` case, default, the context check removed): 11 killed after removing three checks no input distinguishes (cast operand identity, the argument count — the form's `args` decides —, an embedded refusal in a mapped target — `selectForm` refuses it, C03.22); catalogue 3 (string-argument check, `throws`, result judgement) killed; translator 1 (optional field decoded as required) killed; lint 1 killed; Lean 9 (repeated key keeps first value, index order reversed, creation order only, prototype key decoded, leading zero admitted, lossy element dropped, lossy member dropped, last lossy wins, lossy never reported) all killed (the element/member/order ones after adding 3 guards). Survivors: none.
- Regenerated artifacts: changed. TSIR goldens (new `apps__json-parse.tsir.json`, manifest, 7 goldens whose `a:trust-N` ids shift by 7), Lean corpus (new `Apps/JsonParse*`, `TsLeanCorpus.lean`, `Oracle.lean`, `Shapes.lean`), digest and `.reports/tsl/verify/report.json` (`pnpm ts-lean verify --gate …` verdict pass). Claims-part diff vs main: `register` + `a:cast.1..4` (cast), `a:trust-19..25` now `any` (the 7 `JSON.parse` results) and `a:trust-26..48` the former `numberInput` ids shifted (+`a:trust-42..48`): no register id removed; `summary` declarations 363→375, extracted/translated/built 298→310; verdict and steps unchanged; theorems unchanged (675 PROVEN). TSL-C3 211/320 (65.94 %).
- Flakes: none.
- Evidence: commits 7c5c47f3, fe955938, fe5a5a33, f47891d5, 5c11ce7f; `.reports/tsl/verify/report.json`.
- Deviations:
  1. Touches amended (§6.3): removed `packages/tsir/src/schema.ts`, `packages/front/src/types.ts`, `packages/translate/src/types.ts`, `spec/components/008-tsl-diagnostics.md` (not changed: H-14 reuses T-P0-45's `unknown`, no new code; dropping `front/src/types.ts` also removes the overlap with T-P0-74); added the catalogue (form + row), facade, tests, fixtures, corpus example, regenerated artifacts, `scripts/check-assumptions.mjs`, `scripts/run-check.mjs`, EL-COMP-012. None is in an active task's touches except as noted in 2.
  2. **Overlap with T-P0-74 (claimed, owner wf47-impl-T-P0-74, last handoff "blocked on T-P4-17", T-P4-17 now done):** this branch also had to change `.reports/tsl/verify/report.json` (its sha256 is in the regenerated digest, so it moves with any corpus change) and `packages/translate/test/sourcemap.test.ts` (corpus totals: 51 modules; 135 functions, 7 constants, 168 types), both in T-P0-74's touches and not D-11 regenerated artifacts, so they are NOT listed in the amended touches; and it needs `.reports/tsl/drt/pr.json` re-pinned, also T-P0-74's. Per §3.4/§11.1 I did not re-pin `pr.json`, and I stop here.
  3. Deliverable "its DRT generator producing only `T` values" not done as worded: the cast's operand is a string, so the DRT generates JSON texts (the module's `SAMPLE_TEXTS` seed the literal pool); a text that is no `T` is a model failure (`outside:fail:unsupported`, 34 cases), never a divergence. Generating only `T`-shaped texts would hide the cast's failure mode. Superseded by H-14's re-scope (the parse is modelled, the cast decoded).
  4. The deliverable's `TsLean.Json.Value` is superseded by H-14 (`TsLean.Unknown` + `isJson`), as the 2026-12-01 amendment says.
- Open: the unblocking work (below). Risk: the `a:trust-N` renumbering touches 7 unrelated goldens on every corpus module added before them; a rebase onto T-P0-74 regenerates them (R4).
- Next (unblocking condition: T-P0-74 is merged to `main`, or released): rebase onto `main`; regenerate TSIR goldens → Lean corpus → digest (R4) and redo `sourcemap.test.ts` totals by adding T-P0-74's changes to this task's 7 functions / 1 constant / 4 types; add `.reports/tsl/drt/pr.json`, `.reports/tsl/verify/report.json` and `packages/translate/test/sourcemap.test.ts` to touches (§6.3); re-pin with `pnpm -s ts-lean drt --profile pr --out .tmp/drt-pr` and commit the new `.reports/tsl/drt/pr.json` (the rise: `apps/json-parse.ts` outside 44 `{nonIntegral 6, unsafeNumber 4, unsupported 34}`, by design: lossy numbers and casts of texts that are no `T`; the 7 renumbered modules' counts unchanged); then `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` and `npx vitest run packages/cli/test/drt-gate.test.ts`, set `status: review`. §7 exception (a) applies to the review (solo full gate).

### 2026-12-12T09:40Z · wf48-impl-T-P5-09 (continued by wf49-impl-T-P5-09) · blocked → review (unblocked: T-P0-74 done on `main`, 17075fca)
- Did:
  - Rebased onto `main` 17075fca (T-P0-74, T-P2-114 and 46 other commits). Conflicts: `spec/README.md` (kept both entries; this task's CCR-EL-299 entry renumbered 1.297 → 1.299 and the Revision bumped to 1.299, above T-P0-74's 1.298), `packages/translate/test/sourcemap.test.ts` (totals = T-P0-74's 129/6/164/64 plus this task's 7 functions, 1 constant, 4 types: 136 functions, 7 constants, 168 types, 64 front refusals), `.reports/tsl/verify/report.json` and the digest (taken from `main`, then regenerated).
  - R4 in order: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` (52 goldens, no change after the rebase) → `node --experimental-strip-types scripts/gen-corpus-lean.mjs` (146 files, no change) → `pnpm -s ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0, verdict pass (commit 9a12eda9).
  - Re-pin: `pnpm -s ts-lean drt --profile pr --out .tmp/drt-pr` exit 0 (PASS, 116 functions, 22404 cases, divergences 0, flaky 0, harness 0), `.tmp/drt-pr/pr.json` copied to `.reports/tsl/drt/pr.json` (commit 5193c474). Rise justified: only `apps/json-parse.ts` is new in outside counts, 44 `{nonIntegral 6, unsafeNumber 4, unsupported 34}` (lossy numbers in parsed texts, and casts of texts that are no `T`, by design); every other declaration's `outside` is identical to `main`'s pin (jq diff of `{key, outside}` per declaration: only json-parse rows); 7 modules changed TSIR hash only (the `a:trust-N` renumbering).
  - Touches amended (§6.3), as the 08:40Z entry planned: + `.reports/tsl/verify/report.json`, `.reports/tsl/drt/pr.json`, `packages/translate/test/sourcemap.test.ts` (T-P0-74, their previous owner, is done; no active task lists them: `node scripts/check-plan.mjs` exit 0 with no V9 warning).
- Acceptance:
  - corpus example: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` exit 0; `npx vitest run packages/cli/test/drt-gate.test.ts packages/translate/test/sourcemap.test.ts packages/cli/test/verify.test.ts` 3 files, 106 passed
  - cheap gates: `pnpm -s typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (1 warning: tracker stale on a branch, by design); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (295 registered, 295 cited); `node scripts/check-builtin-ids.mjs` exit 0; `node scripts/check-lean-axioms.mjs TsLean` and `TsLeanCorpus` exit 0; `gen-tsir-goldens.mjs --check` 52 byte-identical; `gen-corpus-lean.mjs --check` 146 byte-identical
  - pre-review gate and §7 exception (a) (the diff touches `scripts/**`): implementer full `pnpm check` (second and last run, confirming the fix of the first run's only failure, 80-drt-pr), detached in the worktree: exit 0, `run-check: all steps passed` (96 steps); vitest 472 files passed, 1 failed: 15731 passed, 3 failed, the 3 KNOWN-FAILURE `evaluate-decision.differential` tests only. This covers the whole vitest suites of front, translate, tsir, cli and tests/, and every check-step (50–52, 71–88 incl. 80-drt-pr).
  - `pnpm check` exits 0 (acceptance line): deferred to §9 step 5 (the implementer run above exited 0; the line stays the reviewer's).
- Tree: base `main` 17075fca; HEAD 5193c474 before this entry.
- Baseline-only: yes (only the 3 known `evaluate-decision.differential` tests failed).
- Claims-part diff vs `main` (digest, R3): `summary` declarations 363 → 375, extracted/translated/built 299 → 311; `register` + `a:cast.1..4` (cast), `a:trust-19..25` `numberInput` → `any` (the 7 `JSON.parse` results), + `a:trust-42..48` `numberInput` (the shifted ids): no register id removed; verdict and steps unchanged; theorems unchanged (675 PROVEN). TSL-C3 212/320 (66.25 %, H-15 gate ≥ 60 % holds).
- Probes: no new guard, branch or refusal in this continuation (rebase, regeneration, re-pin, test totals); the 08:40Z mutation list stands (no survivors).
- Flakes: none (load 3–22 during the runs).
- Deviations: as in the 08:40Z entry (1, 3, 4); 2 (overlap with T-P0-74) is resolved: T-P0-74 merged first and this branch re-pinned on top. §7 exception (a) applies to the review (solo full gate, §9 step 5).
- Open: none. / Next: review.
- Addendum (09:55Z): with `status: review` (and the branch's 08:40Z touches amendment adding `packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json`), `node scripts/check-plan.mjs` failed D-01 V10 (T-BLT-EXIT touches `packages/tsir/test/fixtures/mutation-catalogue/**` and did not wait on T-P5-09). Fixed by the plan commit on `main` f1d3f761 `plan(edge): T-BLT-EXIT waits on in-flight T-P5-09 … [wf48-impl-T-P5-09]` under the §5 lock (same shape as 1da043c6 for T-P0-45; `--check-trackers` exit 0), then the branch was rebased onto it (plan-only commit: no code, generator or test input changed, so the runs above stand). After the rebase `node scripts/check-plan.mjs` exit 0, 672 tasks valid (warnings: trackers stale on a branch, by design).

### 2026-12-12T10:12Z · wf49-rev-T-P5-09 (reviewer) · review → done (approved, solo)
- Verdict: **approved**. `train: solo`: §7 exception (a) applies (the diff touches `scripts/check-assumptions.mjs`, `scripts/run-check.mjs`), so the reviewer ran the full gate once and merges alone (§9 step 5).
- Step 1 (diff vs Deliverables / Out of scope / Pitfalls, §7):
  - Deliverables are read as H-14 re-scoped them (2026-12-01 amendment): no new TSIR kind; the `unknown` carrier and guards are T-P0-45's; this task adds the form, the cast decoder and the corpus example. Accepted.
  - Reviver and `JSON.stringify` are out of scope: a reviver call is no form (`args max 1`), pinned by `refusedParseReviver`.
  - Pitfall 1 (unsafe numbers): `numberValue` fails `unsafeNumber` / `nonIntegral`, with Node-derived `#guard`s. `-0` folds to `int 0`, as EL-COMP-006 §2 states.
  - Pitfall 2 (cast not exact): `exact.ts` treats an `assumeCast` as a non-exact leaf. Probe: a cast record passed to `JSON.stringify` / `Object.keys` through a parameter is refused `TSL-E305`.
  - Tracker diff vs `main`: empty. Diff inside touches: yes (`git diff --stat main...HEAD`, 44 files, all listed).
- Deviations judged:
  1. Plan commit f1d3f761 (V10 edge). Checked: it adds only `T-P5-09` to T-BLT-EXIT's `depends_on`, plus `.tasks/TRACKER.md`. `check-plan` exits 0 on the branch. Accepted.
  2. Touches amendment (§6.3) for `report.json`, `pr.json` and `sourcemap.test.ts`. Accepted: their previous owner T-P0-74 is done.
  3. The DRT generates JSON texts rather than only `T` values. Accepted: text that is not `T` becomes an `outside:fail:unsupported` model failure, never a divergence; reproduced below.
  4. `TsLean.Json.Value` is superseded by H-14. Accepted.
- Step 2 (acceptance, re-run by the reviewer):
  - `pnpm -s ts-lean drt --profile pr --only v:apps/json-parse.ts --out .tmp/rev-drt` exit 0: 8 functions, 1401 cases, agree 1357, outside 44 `{nonIntegral 6, unsafeNumber 4, unsupported 34}`, divergences 0, flaky 0, harness 0.
  - `pnpm check`: see step 5.
- Step 3 (independent probes):
  - Throwaway extract probes (scratch project outside the repo) behave as specified:
    - Refused: `const xs: unknown[] = JSON.parse(t)` and `g(JSON.parse(t))` with `g: (readonly unknown[]) => …` keep `any` (`TSL-E100`). `(v as S)` on a parsed `unknown`, `(JSON.parse(t) as unknown) as S` and `JSON.parse(t as unknown as string)` are `TSL-E101`. `JSON.parse(t)!` is `TSL-E100`. The ternary context is `TSL-E100`. The array-of-unknown contexts are refused.
    - Extracted: the `unknown | number` context and `JSON.parse(t) as S as S` (sound).
  - Mutations (each restored, `git diff` clean):
    - Front `adapters/json.ts`:
      - drop the `ReturnStatement` slot → killed (`parseBlockReturned`)
      - drop the `CallExpression` slot → killed (`parseArgument`)
      - contextual `unknown` test forced true → killed (`refusedParseAnyArgument`)
      - a mapper-refused cast target passed on as a type → survived. **Equivalent**: `jsonParseShape`'s `isTypeShaped` rejects it in `selectForm`, so the `any` stays (`TSL-E100`) as before.
    - Catalogue `forms.ts`:
      - string-argument check removed → killed
      - `undefined` target admitted → killed (front + translate)
      - recursion check removed → killed
      - nested-null check removed → killed
      - enum check removed → survived. Equivalent on every TS-sourced input: a probe shows a string enum target, or a record field of one, still keeps `any` (`TSL-E100`).
      - parse-side "field both null and undefined" check removed → survived. Equivalent: the mapper refuses the record itself (`TSL-E123`; probe on `a?: number | null | undefined` and `a: number | null | undefined`).
      - **lone-surrogate key check removed → survived, not equivalent.** A record key `"\ud800"` is then extracted, and `leanStringLiteral` throws a ts-lean internal error at translation. This is a crash, not a wrong translation. Nit, not blocking; it is the same survivor the T-P5-10 reviewer recorded for the stringify side.
    - Translator `adapters/json.ts`:
      - `dOptField`/`dField` swapped → killed
      - record-without-names refusal removed → killed
      - `unknown` branch disabled → killed
      - fields decoded in reversed order → killed
    - Lint `check-assumptions.mjs`:
      - `any` no longer covers → killed
      - `any` covers every kind → killed (`assumption-lint.test.ts`)
    - Lean `Json.lean` (`lake env lean`):
      - safe bound `≤` → `<` → killed
      - control-character check removed → killed
      - `dOptField` prototype-key check removed → killed
      - `\/` escape removed → killed
      - `p > width` → `p > width + 1` → survived. Equivalent: `mant % 10^p ≠ 0` then gives `nonIntegral` anyway.
      - **`0x0B` admitted as JSON whitespace → survived.** No `#guard` pins a non-JSON whitespace (Node throws on `"\v1"`). Nit, not blocking.
  - Survivors not equivalent: 2 nits (the lone-surrogate key refusal and a whitespace `#guard`). No wrong translation was found.
  - Doc nit: the `#guard` comment `-- Node: null` for `JSON.parse("1E400")` is wrong, Node gives `Infinity`. The model's `unsafeNumber` is right.
- Step 4 (cheap gates), all exit 0:
  - `pnpm -s typecheck:packages`
  - `node scripts/check-front-hygiene.mjs`
  - `node scripts/check-plan.mjs`: 672 tasks valid; warnings only for the trackers, stale on a branch by design
  - `check-registries && check-links && check-ccr`: 295 registered, 295 cited
  - `node scripts/check-builtin-ids.mjs`
  - `check-lean-axioms TsLean` and `TsLeanCorpus`: clean
- Step 5 (solo):
  - Branch already on `main` f1d3f761, so no rebase was needed.
  - R4:
    - `gen-tsir-goldens.mjs`: 52 written, no change
    - `gen-corpus-lean.mjs`: 146 written, no change
    - `pnpm -s ts-lean verify --gate --report … --digest …`: exit 0, verdict pass, no change; TSL-C3 212/320 (66.25 %, H-15 holds)
  - Digest claims part vs `main` (`jq '{verdict, steps, summary, register, theorems}'`): exactly the handoff's list.
    - `+a:cast.1..4`, `a:trust-19..25` → `any`, `+a:trust-42..48`. No id removed.
    - summary 363→375 declarations; 299→311 extracted, translated and built.
    - verdict, steps and theorems unchanged.
  - Full gate: `pnpm check`, detached in the worktree, load 1.4–5.2 → **exit 0**, `run-check: all steps passed`.
    - vitest 473 files: 15731 passed, 3 failed, the 3 KNOWN-FAILURE `evaluate-decision.differential` tests only.
- baseline-only: yes.
- Flakes: none.
- train: solo
