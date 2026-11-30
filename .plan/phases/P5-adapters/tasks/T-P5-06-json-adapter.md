---
id: T-P5-06
title: "JSON adapter"
phase: P5
lane: adapters
status: done
owner: wf9-impl-T-P5-06
claimed_at: "2026-11-30T02:52:59Z"
size: M
priority: normal
depends_on: [T-P1-08, T-P3-04, T-P4-05, T-P2-10]
human_gate: null
touches:
  - "packages/front/src/adapters/json.ts"
  - "lean/TsLean/Lib/Json.lean"
  - "packages/translate/src/adapters/json.ts"
  - "packages/front/test/adapter-json.test.ts"
  - "packages/front/src/registry/json.ts"
  - "spec/components/008-tsl-diagnostics.md"
  # §6.3 amendment (T-P5-06 handoff): JSON.stringify is an ES built-in, so its admission is a catalogue form (D-03), its
  # emission a facade row, its constant reference run a model-run row; the Lean module joins the TsLean import block
  - "lean/TsLean.lean"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/adapter-json.test.ts"
  - "packages/front/test/fixtures/adapter-json/**"
  # the normative text (EL-COMP-011 §12) and its CCR
  - "spec/components/011-effect-adapter.md"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
  # the DRT acceptance ("DRT green on JSON-using corpus functions"): a corpus module and its regenerated artifacts (D-11, R1/R3)
  - "fixtures/apps/json-keys.ts"
  - "fixtures/README.md"
  - "scripts/run-check.mjs"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/verify.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
kpis: [TSL-C1]
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-248
---

# T-P5-06 — JSON adapter

> **Status:** `done` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P1-08](../../P1-lean-core/tasks/T-P1-08-map-set-math-object.md), [T-P3-04](../../P3-ownership/tasks/T-P3-04-exactness.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md), [T-P2-10](../../P2-translator/tasks/T-P2-10-cli-verify-report.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md), [T-P6-03a](../../P6-generality/tasks/T-P6-03a-generality-proofs-a.md), [T-P6-03b](../../P6-generality/tasks/T-P6-03b-generality-proofs-b.md), [T-P6-03c](../../P6-generality/tasks/T-P6-03c-generality-proofs-c.md)

## Goal

`JSON.parse` becomes a boundary: its result is `unknown`-typed and must be narrowed by verified guards, or cast (ASSUMED). `JSON.stringify` of exact records/arrays/primitives is modelled (key order, number formatting incl. NaN/∞ → `null`, string escaping).

## Why

JSON is the most common trust boundary in business code. The legacy pipeline grew a special Json domain one idiom at a time (CCR-EL-062…065); here it's one adapter.

## Read first

- `spec/components/006-jsnum-semantics.md` (the JSON rows)
- `spec/components/007-ownership-tier1.md` (exactness)

## Deliverables

- the adapter pieces + tests + DRT coverage

## Instructions

1. `JSON.stringify` on non-exact values is refused (T-P3-04 rule).

## Acceptance criteria

- [x] tests pass; DRT green on JSON-using corpus functions (the new corpus module `fixtures/apps/json-keys.ts`; no pre-existing corpus function used `JSON` in extracted code)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (baseline-only: the 3 KNOWN-FAILURE tests and one known oracle-build load flake re-run alone, see the handoff)

## Pitfalls

- `JSON.stringify` escapes lone surrogates as `\uXXXX` (well-formed stringify, ES2019). Model that exactly.

## Out of scope

- A `JSON.parse` reviver

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T05:10Z · wf9-impl-T-P5-06 · claimed → in-progress → review
- Did: the JSON adapter's `JSON.stringify` half. `JSON.stringify(v)` (one argument) is a new catalogue call form `JSON.stringify` (`packages/tsir/src/builtins/forms.ts`: `FORM_IDS` entry, `jsonStringifyRejection`, the form; `es/object.ts`: the `JSON#stringify` row carries it, `parse` stays classified-only). Admitted: `number`, `string`, `boolean`, their literals, `null`, arrays, tuples, `T | null`, and as an element `undefined` / `T | undefined`; R-Exact (T-P3-04, `TSL-E305`, deep) still runs first (instruction 1). Every other call stays the opaque external `x:es/JSON#stringify`. Translator: `packages/translate/src/adapters/json.ts` (`encoderOf`, `JSON_STRINGIFY_ROW`), wired as the `FACADE["JSON.stringify"]` row; emits `TsLean.Json.stringify <encoder> v`, fallible. `model-run.ts` gets the reference-run row (module constants). Lean: `lean/TsLean/Lib/Json.lean` (`quote` = ES2019 well-formed `QuoteJSONString` over code units, lone surrogates as lowercase `\uXXXX`; `num` = EL-COMP-006 §5 row; `bool`, `nil`, `nullable`, `array`, `tuple`/`tupleCons`/`tupleLast`/`tupleEmpty`, `stringify`; 14 `#guard`s, each checked against Node), imported from `lean/TsLean.lean`. Spec: EL-COMP-011 rev 1.5 §12 (new), EL-COMP-012 rev 1.4 §6 (the form's string row; check-step 83 reads §6), spec/README rev 1.249, all CCR-EL-248; no diagnostic code added (008 untouched: no new refusal). Corpus: `fixtures/apps/json-keys.ts` (9 exports), provenance row in `fixtures/README.md`, `scripts/run-check.mjs` SKIP entry (no legacy proof pairing), goldens / Lean corpus / digest regenerated; the corpus-composition counts in `verify.test.ts` (50 modules) and `sourcemap.test.ts` (50 modules, 113 functions).
- Acceptance:
  - `pnpm vitest run packages/front/test/adapter-json.test.ts` → exit 0, 20 passed
  - `pnpm vitest run packages/translate/test/adapter-json.test.ts` → exit 0, 15 passed
  - `pnpm vitest run packages/tsir/test` → exit 0, 26 files / 1829 passed; `pnpm vitest run packages/translate/test/facade.test.ts packages/translate/test/expr.test.ts packages/translate/test/convert.test.ts packages/front/test/reflective-reads.test.ts packages/front/test/ownership-exact.test.ts packages/front/test/builtins-lib.test.ts packages/front/test/opaque-call-guard.test.ts` → exit 0, 793 passed (facade.test checks every `TsLean.Json.*` name in real Lean)
  - DRT: `pnpm ts-lean drt --profile pr --only v:apps/json-keys.ts --out .tmp/drt-json` → exit 0, PASS: 9 functions, 1800 cases, agree 1500 (ok 1500), outside the model 300 (nonIntegral 173, unsafeNumber 127), divergences 0, flaky 0, harness 0. Full run check-step 80: PASS.
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 50 modules, 270 translated, 0 refused by the translator, 586 theorems PROVEN
  - `pnpm check` (detached, final tree `6ce2ab1d`) → exit 1 on vitest only: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, plus `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored …)", a listed load flake; re-run alone `pnpm vitest run packages/cli/test/oracle-build.test.ts` → exit 0, 22 passed (load 21.15 before, 20.43 after). Every other step ok, including 83-builtin-ids, 84, 85, 90-report-claims. The previous full run (one commit earlier) had oracle-build green and only the sourcemap totals count failing (fixed in `T-P5-06: the corpus source-map totals …`, the file re-run alone → 21 passed).
  - cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (529 tasks valid; warnings: stale trackers on the branch by design, the active overlap with T-P0-50 on the regenerated `fixtures/golden/tsir/**`); `node scripts/check-lean-axioms.mjs TsLean` → clean; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 byte-identical (determinism: the generators reproduce the committed bytes); `node scripts/check-builtin-ids.mjs` → ok; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- Tree: `6ce2ab1d` (before this entry); base `99c35722` (main)
- Baseline-only: yes (3 KNOWN-FAILURE tests + 1 listed load flake re-run alone)
- Probes: mutations, all killed: model-run NaN → "NaN" (translate adapter-json, 1 failed); `jsonStringifyRejection` accepting a top-level `T | undefined` (front adapter-json, 2 failed); array elements judged at top level (front adapter-json, 2 failed); Lean `\t` escape → `\T` (DRT: 223 divergences, groupingKey/tabbedLabel/…, minimal input with a tab and a lone surrogate). Survivors: none run found.
- Regenerated artifacts: changed. TSIR goldens: the new `apps__json-keys.tsir.json`, the manifest, and seven goldens whose global assumption ids `a:trust-N` shift by 3 (ids only). Lean corpus: the new `Apps/JsonKeys*`, the root import and Oracle import. Digest claims part vs main: `register` gains `a:trust-32`/`33`/`34` (numberInput: the new module's numeric parameters; the ids are renumbered, none removed), `summary` declarations 336 → 345, extracted/translated/built 261 → 270; `verdict`, `steps`, `theorems` unchanged.
- Flakes: `packages/cli/test/oracle-build.test.ts` processProgramOracleAsync SIGTERM case, passed alone, load ~21.
- Evidence: commits `6df643b5` (Lean), `0efc7e57` (form, row, reference run, tests), `8a0022b2` (corpus), `89efec9c` + following (spec, touches); `.tmp/drt-json/` in the worktree.
- Deviations:
  1. Scope: the Goal's `JSON.parse` half is NOT delivered. `JSON.parse` returns `any` (`TSL-E100`) and `unknown` is refused in v0 (`TSL-E101`): a guarded-`unknown` result needs a new TSIR type kind (`packages/tsir/src/schema.ts`, a schema bump read by every consumer) and a Lean JSON value carrier, and the ASSUMED cast `JSON.parse(s) as T` needs an external typed per call site; neither fits this task's touches or size. It stays a refused boundary (tested), documented in EL-COMP-011 §12, and is filed as T-P5-09 (plan commit `99c35722`, added to T-P5-EXIT's depends_on).
  2. Scope: `JSON.stringify` of records (the Goal's "exact records") is not modelled: R-Exact fixes a record's key SET, not its key ORDER, and JSON follows the runtime insertion order (`{ y: 1, x: 2 }` typed `{ x, y }` prints `y` first), which neither TSIR nor the Lean structure carries; modelling it with the declared order would be a silent wrong translation. Records (and aliases / enums, whose resolution the facade row cannot do without the declaration table, which only `translate/src/expr.ts` can pass, owned by the in-flight T-OUT-14) stay the opaque external. Filed as T-P5-10 (same plan commit, in T-P5-EXIT's depends_on).
  3. Placement (keeps the decision): `JSON.stringify` is an ES built-in, so by D-03 (one catalogue row per built-in, read by lowering, ownership and translator) its admission is a catalogue form and its emission a facade row, not a front-end adapter module or registry area: `packages/front/src/adapters/json.ts` and `packages/front/src/registry/json.ts` are not created (a registry area would duplicate the catalogue-derived entry). The translator half is in the listed `packages/translate/src/adapters/json.ts`. Touches amended (§6.3) for the catalogue, facade, model-run, Lean import block, spec, tests and the corpus artifacts; no in-flight task touches them (the T-P0-50 overlap is the regenerated goldens class, exempt).
  4. `spec/components/008-tsl-diagnostics.md` is in touches but unchanged: no new refusal code (an unmodelled shape stays the opaque external, a non-exact value keeps `TSL-E305`).
- Open: T-P5-09 (JSON.parse boundary), T-P5-10 (records / key order). Risk: DRT never draws `null` for a `T | null` parameter (no tsl-value/0 encoding), so the corpus routes `null` through `x ?? null`.
- Next: the reviewer rebases and re-runs the generators (TSIR goldens → Lean corpus → digest); T-P0-50 touches the goldens too, and any new corpus module shifts the `a:trust-N` ids again.

### 2026-11-30T05:25Z · wf9-rev-T-P5-06 · review → done (reviewer)
- Review (§9.1): diff read against Goal, Deliverables, Instructions, Pitfalls, Out of scope; `git diff --name-only main...tsl/T-P5-06-json-adapter -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; every changed path is in `touches` (as amended, §6.3). Instruction 1 holds (R-Exact runs before the form: `refusedParamRecord`/`refusedParamArray`/`refusedMap` → `TSL-E305`). Pitfall (lone surrogates `\uXXXX`, lowercase) modelled and pinned by `#guard`s and DRT.
- Deviations judged: (1) `JSON.parse` not delivered: accepted. There is no `unknown` TSIR type kind (`packages/tsir/src/schema.ts` `TsirType` has none), so a guarded result needs a schema change outside this task; the boundary stays refused (`TSL-E101`/`TSL-E100`, tested), filed as T-P5-09 (on main, in T-P5-EXIT `depends_on`). (2) records not modelled: accepted. The key-order argument is correct (a record's JSON follows runtime insertion order, the TSIR record carries only the declared order), so modelling it now would be a silent wrong translation; aliases/enums need the declaration table in the facade row, i.e. `packages/translate/src/expr.ts`, claimed by T-OUT-14 (`wf8-impl-T-OUT-14`). Filed as T-P5-10 (on main, in T-P5-EXIT `depends_on`). (3) placement as a catalogue form + facade row: consistent with D-03. (4) 008 untouched: no new code, correct.
- Acceptance re-run (§9.2, reviewer's own runs):
  - `pnpm vitest run packages/front/test/adapter-json.test.ts packages/translate/test/adapter-json.test.ts` → exit 0, 35 passed
  - `pnpm ts-lean drt --profile pr --only v:apps/json-keys.ts --out .tmp/rev-drt-json` → exit 0, PASS: 9 functions, 1800 cases, agree 1500, outside the model 300 (nonIntegral 173, unsafeNumber 127), divergences 0
  - `pnpm ts-lean verify --gate --report … --digest packages/cli/test/golden/corpus.report.digest.json` (after rebase) → verdict pass, 345 declarations, 270 translated, 0 refused by the translator, 586 PROVEN
- Mutations (§9.3), killed: Lean `quoteUnits` copies a leading surrogate without checking the trailing one (DRT: tabbedLabel divergence, minimal input `[0xD800]`); form `args.max` 1 → 3 (front, 1 failed); `ref` admitted (2 failed); top-level `undefined` admitted (1 failed); `lit` rejected (14 failed); translator literal boolean → `num` (1 failed); array element flag false (1 failed); tuple cons order swapped (1 failed); model-run string unquoted (2 failed); model-run `-Infinity` not `null` (1 failed). Survivors (nits, not soundness): removing the `none === "both"` rejection inside an element (unreachable: the type mapper refuses `T | null | undefined` with `TSL-E123`, probe below); model-run boolean always `"true"` (no `false` case in the reference-run table; the reference run decides emission only, a wrong value stays loud in Lean's `rfl`).
- Probes at the interface (throwaway `extract` + `translate` of a scratch module): `[x, , x]` → `TSL-E214`; `const s = JSON.stringify` → `TSL-E213`; `JSON["stringify"]` → `TSL-E213`; `JSON.stringify(...a)` → `TSL-E214`; `[x]` with `x: number | null | undefined` → `TSL-E123`; `JSON.stringify(x, undefined)` → the opaque external; `globalThis.JSON.stringify(x)` → the form; `[-0, 1e21]` → the form (`1e21` fails `unsafeNumber` in Lean, outside the model). No silent mis-translation found.
- Cheap gates (§9.4, before rebase): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; `node scripts/check-lean-axioms.mjs TsLean` → clean; `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `node scripts/check-builtin-ids.mjs` → ok; spec `check-registries && check-links && check-ccr` → 0.
- Rebase onto main `3256a8c6` (new commits: T-CHK-38 front test + fixtures, plan commits): clean. R4: `gen-tsir-goldens.mjs`, `gen-corpus-lean.mjs`, then the digest generator → no change (byte-identical). Digest claims part vs main: `register` + `a:trust-32/33/34` (numberInput, the new module's numeric parameters), `summary` declarations 336 → 345, extracted/translated/built 261 → 270; `verdict`, `steps`, `theorems` unchanged; matches the implementer's justification.
- Full run (§9.5, once, tree `2139d9a0`): `pnpm check` → exit 1, vitest only: 10991 tests, the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, plus `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored …)" (listed load flake); every other step ok (49–53, 72–85, 90 included). Re-run alone: `pnpm vitest run packages/cli/test/oracle-build.test.ts` → 22 passed (loadavg 10.89 before, 9.94 after).
- Baseline-only: yes
- Open (nits, no task filed): a `false` row in the model-run reference table of `packages/translate/test/adapter-json.test.ts`. Follow-ups T-P5-09, T-P5-10 are filed.
- main moved after the full run (T-OUT-14, T-P0-50: code in `packages/translate/src/expr.ts`, `packages/front/src/{effects,throws}.ts`, `vitest.config.ts`, the same packages as this task): rebased onto `f9d07c1a`, R4 re-run (goldens, Lean corpus, digest: byte-identical), and the full gate re-run on that tree: `pnpm check` → exit 1, vitest only: 11704 tests, the 3 KNOWN-FAILURE tests plus the same `oracle-build.test.ts` SIGTERM case; every other step ok. Re-run alone → 22 passed (loadavg 20.60 before, 21.75 after). Baseline-only: yes. Then main moved again, plan-only (`544d89ff`, filing T-P5-11): rebased, `node scripts/check-plan.mjs` re-run.
