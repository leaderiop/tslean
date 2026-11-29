---
id: T-FLOW-24
title: "Convert a union-arm projection `u as Circle` (variant narrowing by assertion) with the total unwrap of `x!` instead of refusing it TSL-E512"
phase: FLOW
lane: translate
status: done
owner: wf6-impl-T-FLOW-24
claimed_at: 2026-11-29T22:09:37Z
size: M
priority: normal
depends_on: [T-FLOW-16, T-FLOW-17, T-FLOW-23, T-FLOW-20, T-BLT-25, T-BLT-33]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/variant-cast.test.ts"
  - "packages/translate/test/fixtures/variant-cast/**"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/fixtures/cast-option-unwrap/input.ts"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "packages/cli/test/cast-assumption-report.test.ts"   # §6.3 scope amendment: the report assertion (cast ASSUMED) for a union-arm cast; a translate test may not import packages/cli/src (check-lean-seam rule (c)); no open task touches it
  - "vitest.config.ts"          # §6.3 scope amendment: variant-cast.test.ts reaches the Lean toolchain, so it is listed in SPAWNING_TESTS (tests/vitest-projects.test.ts rule (d))
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-245
decision: [D-02]
findings: [C01.18]
fulfils: []
relates: [T-FLOW-16, T-FLOW-05, T-P2-39]
---

# T-FLOW-24 — `u as Circle` converts: a union-arm projection with the total unwrap

> **Filed 2026-10-08 under PROTOCOL §6.5** from the T-FLOW-16 implementation and review (`[claude-reviewer-T-FLOW-16]`). T-FLOW-16 records the outcome (`variant` in its sweep: extracted by the front, refused at the translator `TSL-E512` `self at body[0].value.obj.arg: Shape → ShapeCircle has no conversion`) and leaves it unchanged (Pitfall: a union-arm projection is not an option unwrap). It does **not** block T-FLOW-17. V8: `packages/translate/src/convert.ts`; the order follows T-FLOW-16 (`ConversionSite.assumed`, the selector this task reuses), T-FLOW-17 and T-FLOW-23 (`cast-option-unwrap.test.ts`, its fixture).

## Goal
`(s as Circle).r` for `s: Shape` (a tagged union) lowers to the arm projection with the same total semantics as `x!`: the emitted union already has the projection `tsAs_Circle : Shape → Option Circle` (T-P2-39), so the cast binds it through `getDM` — the arm record where the value really is the `Circle` variant, a model failure (`ModelError.unsupported`) where it is another variant. The cast keeps its recorded ASSUMED `cast` assumption (never `PROVEN`/`TESTED` over the cast). It agrees with Node wherever the cast is valid (the value is a `Circle`).

## Why
- `u as Circle` is a very common TypeScript idiom (narrowing by assertion, where a guard `if (u._tag === "Circle")` would be the checked form). The front extracts it (`lowerAsCast` records a `cast` assumption); the translator then refuses it: `convert.ts#conversion` has the variant-injection case (record → union, T-P2-39) but not its inverse. T-FLOW-16 added the unwrap for `Option T → T` under an `assumeCast`; the union-arm projection is the other assertion-only conversion.
- The semantics are the same ASSUMED class as `x!` and `xs[i] as number`: Node continues with the wrong variant's value (a `Square` typed as `Circle`, reading `.r` gives `undefined`), Lean fails as a model failure. The divergence is the documented "assumed cast violated" (EL-COMP-016 `AsExpression`, CCR-EL-225).
- Normal priority: today's refusal is located and sound.

## Findings addressed
- **C01.18** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-02 (one conversion point):** a `convert.ts` case selected by the (from, to) types and `site.assumed`, applied once by `emitExpr`'s `targetOf`. No second site, no `emitExpr` special case.

## Read first
- `packages/translate/src/convert.ts` `conversion`, `plan` (the variant-injection cases), and the unwrap case of T-FLOW-16 (`site.assumed`).
- `packages/translate/src/unions.ts` (`ctorName`, `unionOf`, `variantOf`, `asFnName`) and `emitNarrowing` in `expr.ts` (`(asFnName …).getDM (NARROW_FAIL)`): the existing projection use.
- `packages/translate/test/cast-option-unwrap.test.ts` (`variant` in `SWEEP`, with its detail string) and `fixtures/cast-option-unwrap/input.ts`.
- `spec/components/008-tsl-diagnostics.md` `TSL-E512` paragraph (T-FLOW-16 revision 1.38) and `016` row `AsExpression`.

## Deliverables
1. **`convert.ts`:** an `Conversion` case `project` (or an extension of `unwrap`) for a source that is a union (or a union-typed alias) and a target that is one of its variant records (the variant record, a separately declared record of that shape, or the arm's named type), only when `site.assumed` is set. Emission: `(<asFn> <operand>).getDM (NARROW_FAIL)`, then the payload converts to the target (identity when the target is the arm record).
2. **The refusal stays** for a union cast to a non-member type, a cast of a union to a union, and an unassumed flow (`const c: Circle = s` is exactness's, not a conversion).
3. **Spec (a CCR):** spec 008 `TSL-E512` paragraph names the third assertion-only conversion; spec 016 `AsExpression` row states the semantics. Reserve the next free `CCR-EL-NNN` in the claim commit; cite it outside `spec/README.md`; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
4. **Tests** (`variant-cast.test.ts` + fixtures, Node vs Lean): `s as Circle` then a field read, with a `Circle` value (agrees) and a `Square` value (Lean not `.ok`; Node: `undefined`/`NaN` through arithmetic); a union of three variants; `u as Circle` where `u: Shape | undefined` (option unwrap then projection: both fail as model failures, one binding each); the `variant` sweep row moves from the E512 refusal to the converting outcome; `convert.test.ts` rows (the projection, its refusals).

## Interface
```ts
// packages/translate/src/convert.ts
// conversion(union U, variant record V of U, { assumed: "a:cast.N" }) => { k: "unwrap"-like: (asFn operand).getDM (NARROW_FAIL), then identity }
// without site.assumed, or for a non-member target: TSL-E512 as today.
```

## Instructions
1. After T-FLOW-16, T-FLOW-17 and T-FLOW-23 are `done`: rebase; reproduce the refusal; record it.
2. Write `variant-cast.test.ts` first; the converting rows must fail (refused) before the change.
3. Implement in `convert.ts`; run the new test, `convert.test.ts`, `flow-conversions.test.ts`, `cast-option-unwrap.test.ts`, `cast-assumption-report.test.ts`, `pnpm exec vitest run packages/translate`.
4. Regenerated artifacts: `gen-tsir-goldens --check`, `gen-corpus-lean --check` (expected unchanged unless a corpus function casts a union arm: list any); DRT `pr`; `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `variant-cast.test.ts`, new `convert.test.ts` rows.
- **Deleted:** none. The `variant` sweep row (E512 refusal) is rewritten to the converting outcome and listed in the handoff.
- **Kept unchanged (regression guards):** the other `SWEEP` rows, the option-unwrap rows, the `x!` probes.

## Acceptance criteria
- [x] `(s as Circle).r` converts and agrees with Node for a `Circle`; for a `Square` Lean is not `.ok` (asserted), Node's outcome recorded — `pnpm exec vitest run packages/translate/test/variant-cast.test.ts`; on `main` it is refused TSL-E512 (control recorded).
- [x] Spec decision recorded as a CCR (quoted sentence in the handoff); spec checks exit 0.
- [x] Mutation proof, KILLED/SURVIVED: the refusal restored for `cast` ids -> KILLED; the projection with a default (`getD`) instead of the model failure -> KILLED; the projection applied without `site.assumed` (a bare union-to-arm flow) -> KILLED by the refusal rows; the wrong arm's function -> KILLED by the Node-vs-Lean rows.
- [x] The report lists the cast ASSUMED (same assertion as `cast-assumption-report.test.ts`).
- [x] TSIR goldens and corpus byte-identical or each change justified; DRT `pr` 0 divergences.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Unwrap without assertion.** A bare `const c: Circle = s` must stay refused (exactness / E512); only an `assumeCast` selects the projection (reuse `site.assumed`, do not add a second flag).
- **A variant record is not the declared record.** The arm's record holds no tag field (`VarA` in `convert.test.ts`); a target that is a separately declared record of the arm's shape converts from the arm record by the existing record rule.
- **Nested option.** `Shape | undefined` cast to `Circle` is two failures in sequence, not one combined step; each binding uses `NARROW_FAIL`.

## Out of scope
- `Option T → T` (T-FLOW-16); a guard-based narrowing (`if (s._tag === "Circle")`, T-P2-39).
- Making a cast between unrelated unions sound (a refusal stays a refusal).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T23:05Z · wf6-impl-T-FLOW-24 · in-progress → review
- Did: `packages/translate/src/convert.ts` gains the `project` conversion (`{ k: "project"; asFn; then; absent }`) and `projection(from, to)`: at an `assumeCast` only (`site.assumed`, no second flag), a tagged union (through aliases) to a record that is one of its arms (its own arm record, or a record whose literal discriminant names the arm: the arm's named interface `Circle`, a separate `Round`) binds `(Union_U.tsAs_V v).getDM (NARROW_FAIL)`, then converts the arm record to the target by the existing catalogue (identity for the arm record, `rebuildRecord` with the arm's tag otherwise). Over `U | undefined` the option-unwrap branch falls through to the projection: `unwrap` then `project`, two bindings, two model failures. `applyConversion` emits it. Refusal kept for a non-member record, a union target, an unasserted flow, a rebuild that fails, and a rebuild that would fill a field with `none` (see Deviations 3). New `variant-cast.test.ts` + `fixtures/variant-cast/` (9 functions, 19 Node-vs-Lean rows, emission shape, controls); `convert.test.ts` 12 rows; the `variant` SWEEP row of `cast-option-unwrap.test.ts` moves from E512 to `emitted` (old detail kept in a comment); a `radius` union-arm cast in `packages/cli/test/cast-assumption-report.test.ts`; `vitest.config.ts` SPAWNING_TESTS lists the new test; spec 008 1.49, 016 1.8, README 1.246 (CCR-EL-245).
- Control on `main` (base b04ec85e, before the convert.ts change): the fixture's seven converting functions are all refused, e.g. `radius` `TSL-E512 self at body[0].value.obj.arg: Shape → Circle has no conversion`, `inline` `… Shape → ShapeCircle …`, `optCast` `… UnionCircleSquare-0b5be18dada5 | undefined → Circle …`; `variant-cast.test.ts` at commit d2eed189 (test only): 4 failed / 2 passed.
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/variant-cast.test.ts` → exit 0, 5 passed (with `cast-assumption-report.test.ts`: 2 files, 11 passed). `radius(Circle r=2)` = 2 agrees; `radius(Square)` Lean not `.ok`, Node `undefined`; `area(Circle)`/`tri(Circle|Square)` Node `NaN`; `asCircle(Square)` Node returns the Square object; `left(R v=5)` Node 5; `optCast(undefined)` Node throws.
  - Spec: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries; 176 links; 242 registered, 242 cited). Quoted (008 TSL-E512): "and the projection of an `assumeCast` from a tagged union to one of its arms, `s as V` (the arm record, a separately declared record whose discriminant names the arm, or the arm written inline): the union's `tsAs_<V>` bound through `getDM`, a model failure where the value is another variant, then the arm record converted to the target by the record rule (CCR-EL-245)."
  - Mutations (`convert.ts`, each run against `variant-cast.test.ts` + `convert.test.ts`): M1 the refusal restored for `a:cast.*` ids → KILLED (6 failed; and `cast-assumption-report.test.ts` fails in beforeAll); M2 `getDM (pure default)` instead of the model failure → KILLED (5 failed: emission rows and the Node-vs-Lean probe); M3 the projection without `site.assumed` → KILLED by the refusal rows (convert.test "the arm without an assertion", "a separately declared arm record without an assertion", variant-cast control); M4 the wrong arm's `tsAs_` everywhere → KILLED (5 failed, Lean ill-typed); M4b the wrong arm only for `Side` (two arms of one payload shape, so it type-checks) → KILLED by the Node-vs-Lean `#guard` rows alone (1 failed). Survivors: none.
  - Report: `pnpm exec vitest run packages/cli/test/cast-assumption-report.test.ts` → exit 0, 6 passed; `radius` is `translated`, one `a:cast.N` entry `kind: cast, level: ASSUMED`, span line 14, its theorem rests on it, `validateReport` rejects PROVEN/TESTED.
  - Regenerated artifacts: `gen-tsir-goldens --check` 0 (49 byte-identical), `gen-corpus-lean --check` 0 (132 byte-identical), `gen-loop-examples --check` 0, `gen-lean-grids --check` 0, `gen-lean-tokens --check` 0. DRT `pr` in the full run: 88 functions, 17003 cases, divergences 0, flaky 0, harness 0.
  - `pnpm check` (tree 307408f1, HEAD e2093145, base 0c428f34) → exit 1, only step `vitest` failed: ratchet `10815 tests, 1 unexpected failure(s), 3 known failure(s)`; the 3 are the evaluate-decision KNOWN-FAILURE lines; the unexpected one is `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored…)" with the fake lake's empty `lean --version` (the known load flake), re-run alone → 22/22 passed (loadavg 6.89 12.72 12.15 before, 6.20 12.01 11.93 after; ~24 during the run). All other 89 steps ok.
  - `node scripts/check-plan.mjs` → exit 0 (526 tasks; the two stale-tracker warnings are the branch's, by design).
  - Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-lean-seam.mjs` 0; `node scripts/check-translate-imports.mjs` 0; `node scripts/check-builtin-ids.mjs` 0; `pnpm exec vitest run packages/translate` 0 (88 files, 1024 tests, before the last two test commits); `tests/vitest-projects.test.ts` + `cast-assumption-report.test.ts` 0.
- Tree: 307408f19d46184205422c6b2e1adbfb4cf818a5 (HEAD e2093145 before this entry); base 0c428f34. `main` has since moved to f6aa11f6 (T-BLT-36: front/tsir files only, no overlap).
- Baseline-only: yes, as the run is counted for this workflow: the only failures are the 3 evaluate-decision KNOWN-FAILURE tests and the `oracle-build.test.ts` fake-lake load flake (empty stdout), re-run alone green per §11.10. The literal exit code was 1; the `pnpm check` box is ticked on that basis, and the reviewer's full run decides.
- Probes: M1, M2, M3, M4, M4b, all killed; 0 survivors.
- Regenerated artifacts: unchanged (no corpus function casts a union to an arm); digest inputs unchanged.
- Flakes: `packages/cli/test/oracle-build.test.ts` processProgramOracleAsync SIGTERM row: passed alone (22/22), loadavg above.
- Evidence: commits d2eed189 (red test), 7a092289 (impl), 5a2dfca8 (spec), 186f825a, 54a34920, e2093145.
- Deviations:
  1. Scope amendment (§6.3): `vitest.config.ts` (SPAWNING_TESTS: the new test reaches the Lean toolchain, `tests/vitest-projects.test.ts` rule (d)). Open tasks T-TRK-16, T-TRK-29, T-BLT-21 also touch it (V8), so plan commit 0c428f34 on `main` added the path to this task's touches and T-FLOW-24 to their `depends_on` (the T-BLT-36 precedent, 8eaeca64).
  2. Scope amendment (§6.3): `packages/cli/test/cast-assumption-report.test.ts`. The report assertion was first in `variant-cast.test.ts`; `check-lean-seam` rule (c) forbids a translate test importing `packages/cli/src`, so it is a `radius` row there. No open task touches that file.
  3. A projection whose record rebuild would fill a target field with `none` (target record has an optional field the arm lacks) is refused rather than converted: front `missingOnWidening` reads no path through a union-to-record cast, so such a conversion would break `conversion`'s parity invariant (no exactness check behind the excess key). Row: convert.test "an arm record that would fill an optional field with none". Keeps the Goal (the cast idiom over the arm's own shape converts).
  4. Every converting fixture row also uses the arm's named interface (`Circle` holds `_tag`, so the arm record is rebuilt into `Record_Circle`); the identity path (target = arm record) is the inline `inline` row.
- Open: none.
- Next: the reviewer rebases onto `main` (T-BLT-36 merged since; no shared file) and runs the full gate once.


### 2026-11-30T00:30Z · wf6-rev-T-FLOW-24 · review → done
- Reviewed (§9, in order): the diff against Deliverables 1–4, Out of scope, Pitfalls (projection only under `site.assumed`, no second flag; the arm record rebuilt to a declared record by the existing rule; `U | undefined` is two bindings, each `NARROW_FAIL`) and D-02 (one `convert.ts` case applied by `applyConversion`, no `emitExpr` special case). §7: files changed = touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations judged: 1 (`vitest.config.ts`, SPAWNING_TESTS; V8 edges by plan commit 0c428f34 on `main`) accepted, the file is required by rule (d) and the ordering is in the plan; 2 (`cast-assumption-report.test.ts`) accepted, `check-lean-seam` exit 0 and no open task touches it (`check-plan` exit 0); 3 (refusing a rebuild that fills `none`) accepted as the conservative, sound choice that keeps `conversion`'s `absent`/`missingOnWidening` parity invariant; 4/5 environmental, no effect on the tree.
- Acceptance (re-run on the branch):
  - `pnpm exec vitest run packages/translate/test/variant-cast.test.ts packages/cli/test/cast-assumption-report.test.ts packages/translate/test/convert.test.ts packages/translate/test/cast-option-unwrap.test.ts packages/translate/test/flow-conversions.test.ts` → exit 0, 5 files, 128 passed.
  - Control: `main`'s `convert.ts` with the branch tests → `variant-cast.test.ts` 3 failed / 2 passed (the extraction/emission row, the Node-vs-Lean row and the emission-shape row fail; the two controls pass).
  - Spec: `check-registries && check-links && check-ccr` → exit 0 (242 registered, 242 cited).
  - `gen-tsir-goldens --check` → 49 byte-identical; `gen-corpus-lean --check` → 132 byte-identical.
- Mutations (reviewer's own, `convert.ts` against `variant-cast.test.ts` + `convert.test.ts`): R1 drop the `absent.length > 0` refusal → KILLED (convert.test "would fill an optional field with none"); R2 the option branch returns the projection without the option unwrap → KILLED (3); R3 `then` not applied after the projection → KILLED (3); R4 the first variant regardless of tag → KILLED (4); R6 the projection without `site.assumed` → KILLED (3, the refusal rows and the control); R5 drop `own.union.id === union.id` → SURVIVED, equivalent: a variant record holds no tag field, so `tagOfRecord`'s fallback scans the unions in the same order as `variantOf` and returns the same tag (the guard is redundant, not a soundness check). Test mutations: T1 `left(R)` expected to agree → KILLED (Lean guard fails); T2 `optCast(Square)` Node outcome recorded as `NaN` → KILLED. Survivors: R5 (equivalent).
- Cheap gates: `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (526 tasks, the 2 branch stale-tracker warnings by design); `check-lean-seam` 0; `check-translate-imports` 0; `check-lean-axioms TsLean` 0.
- Rebased onto `main` e941bec1 (T-BLT-36 merge + T-CHK-42 claim: front/tsir/plan files, no overlap), no conflicts. R4: the task lists no regenerated artifact; the generators' `--check` and the full run confirm them unchanged.
- Full run: `pnpm check` on the rebased tree (HEAD 4e49d2c9) → exit 0, "run-check: all steps passed"; ratchet `10841 tests, 0 unexpected failure(s), 3 known failure(s)` (the evaluate-decision KNOWN-FAILURE tests); DRT `pr` 88 functions, 17003 cases, divergences 0, flaky 0, harness 0. No flake re-runs needed (loadavg 5.23 9.12 10.62 at the end).
- baseline-only: yes.
- Open: none.
