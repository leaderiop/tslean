---
id: T-P0-74
title: "Template literal types over string parameters (`PermissionKey` = `${string}:${string}`) are refused TSL-E110: decide and implement their mapping"
phase: P0
lane: front
status: review
owner: wf47-impl-T-P0-74
claimed_at: 2026-12-12T01:20:09Z
size: M
priority: normal
depends_on: [T-P0-31, T-P4-17]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/template-literal-string-keys.test.ts"
  - "packages/front/test/fixtures/template-literal-string-keys/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/drt/pr.json"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/corpus-accounting.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-295
---

# T-P0-74 — Template literal string keys (TSL-E110)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Found by:** wf43-impl-T-P0-31 (2026-12-11), after T-P0-31 made `Role<string>` a declaration.

## Goal

`fixtures/apps/permission-support.ts` declares `type PermissionKey<TResource extends string = string, TAction extends string = string> = \`${TResource}:${TAction}\``. Every declaration whose type mentions it is refused TSL-E110 ("template literal type"): `permissionKey__str_str`, and since T-P0-31 `apps/iterative-role-names.ts#flattenPermissions` and `#flattenAll` (return type `ReadonlySet<PermissionKey>`); in the qadi census, `Role.ts#flattenPermissions` and `#flattenAll` moved from TSL-E118 to TSL-E110 in T-P0-31. Decide, with evidence, how a template literal type whose holes are all `string` maps (for example to `str` with the pattern recorded as an assumption or a refinement, or a refusal kept with a narrower message), and implement it.

## Why

T-P0-31's acceptance named the three `iterative-role-names` functions; its implementation removed their TSL-E118, and the refusals left are not generic-interface work (T-P0-31 handoff). T-P2-24 (the 15 IterativeRoleNames theorems) waits on them.

## Read first

- `packages/front/src/types.ts` (`facts.has("templateLiteral")` in `mapType`); ADR-EL-005; ADR-EL-006 (soundness of a widened input domain: a DRT generator must not produce strings outside the pattern).
- T-P0-31 handoff (`.plan/phases/P0-front-end/tasks/T-P0-31-generic-recursive-interfaces.md`).

## Acceptance criteria

- [x] `permissionKey__str_str`, `apps/iterative-role-names.ts#flattenAll` no longer refused TSL-E110 (extracted, or refused with a code that names the remaining gap); the mapping decision is recorded with its soundness argument
- [x] regenerated TSIR goldens → Lean corpus → digest (R3), qadi census (check-step 71) and DRT pin (check-step 80) in the same change
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A template literal type is a strict subset of `string`: mapping it to `str` widens a parameter's domain, so DRT inputs and proofs would range over strings TypeScript rejects.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T03:10Z · wf47-impl-T-P0-74 · in-progress → blocked (on T-P4-17)
- Decision (recorded in EL-COMP-008 revision 1.72, EL-COMP-016 revision 1.11, spec/README 1.295, CCR-EL-295, and at the branch in `types.ts#mapType`): **every template literal type maps to `str`**, at every position (parameter, result, record field, set element, map key, option, array element, the string member of a `typeof` union). Soundness: every value of a template literal type is a string primitive whatever its holes, and the type is erased at runtime, so `str` holds every value the program can hold and the model computes on it exactly as JavaScript does; the pattern is a refinement the model drops, the T-P6-21 precedent (a number literal union is `number` at every position, parameters included): a claim proven over `str` holds on the pattern's strings (stronger, never false), a result loses only what a proof re-derives from the body, and a DRT case outside the pattern runs the same erased code on both sides, so a divergence there is still a real model defect. Same rule as the legacy subset's SUB-R-197 ("widens to String unconditionally"). Guard against double membership: a union of a template literal with another string-kind member (`` `a:${string}` | `b:${string}` ``, `` `a:${string}` | "none" ``) stays TSL-E103 (`mapUnion`, unchanged), so no string belongs to two members. A string-mapped type (`Uppercase<string>`) stays TSL-E110 (out of the Goal); the E110 title now says "String-mapped types are outside the verified subset".
- Deviation for the reviewer: the Goal names "holes all `string`"; the mapping covers every template literal (`` `id-${number}` `` too) because the soundness argument does not depend on the holes, and restricting it would need a new checker-adapter query (`tsapi.ts`, the template spans) for no soundness gain. The DRT pitfall (BEH-EL-021 "inputs inhabit the declared parameter types") is read against the TSIR type, as T-P6-21 did; no committed corpus declaration has a template-literal parameter after this change (only results: `permissionKey__str_str`, and the E313-refused `flattenPermissions`/`flattenAll`).
- CCR: CCR-EL-295 reserved after the claim, in its own plan commit on `main` under the lock (3f9df017), because the spec rows had to change (the 016 row said "refused (TSL-E110)", the 008 row named template literal types); the claim commit had `ccr: null`.
- Did (branch, rebased on `main` 8d72b543): `packages/front/src/types.ts` (the `templateLiteral` branch returns `{ k: "str" }`; E110 title). New fixture `packages/front/test/fixtures/template-literal-string-keys/{tsconfig.json,input.ts,refused.ts}` and `packages/front/test/template-literal-string-keys.test.ts` (6 tests: input module extracts; result/parameter incl. `` `id-${number}` ``; field/set/map key/array/option; `typeof` union `[str, num]`; TSL-E103 for the two string-kind unions; `Uppercase<string>` stays TSL-E110 and no E110 message names a template literal). Written first: 4 of 6 red before the change.
- Scope amendments (§6.3; no claimed/in-progress/review task lists any of them, checked on `main` before each): `packages/front/test/types.test.ts` (`Tpl = `id-${number}`` now maps to `str`), `packages/front/test/call-flows.test.ts` (`templateParam` is related by R1, the mapped-scalar rule, instead of R8), `packages/front/test/receiver-mutation.test.ts` (the corpus E313 list gains `flattenPermissions` (`Array#pop` on `stack`) and `flattenAll` (`Set#add` on `keys`)), `packages/front/test/corpus-accounting.test.ts` (a test bug the first extracted function instance exposed: it found the generic's outcome through its instance `permissionKey__str_str` and then looked up the generic's id in the lowered set; it now checks the outcome's own id), `packages/translate/test/sourcemap.test.ts` (corpus totals 128 → 129 functions, 65 → 64 front refusals), and the three spec files.
- Acceptance 1 [x]: `fixtures/golden/tsir/manifest.json` (gen-tsir-goldens) → `permissionKey__str_str` extracted (no refusal row); `apps/iterative-role-names.ts#flattenPermissions` and `#flattenAll` TSL-E110 → TSL-E313, the remaining gap named by the message (`Array#pop` mutates its receiver, the local `stack`; `Set#add` mutates its receiver, the local `keys`). Decision and soundness argument: above and in the spec rows.
- Acceptance 2 [ ] (partly done, blocked on T-P4-17): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → 51 written (2 changed: apps__permission-support, manifest), `--check` byte-identical; `gen-corpus-lean.mjs` → 143 written (PermissionSupport.lean + new PermissionSupport/Oracle.lean, Oracle.lean, two sourcemaps), `--check` byte-identical; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, 583/583 PROVEN, TSL-C3 203/311 (65.27 %). Digest claims part vs `main` (`jq -S '{verdict, steps, summary, register, theorems}'`): only `summary` extracted/translated/built 298 → 299 and extractionRefused 65 → 64 (the instance `permissionKey__str_str`); verdict, steps, register, theorems unchanged. qadi census (`node --experimental-strip-types scripts/tsl-census.mjs`): `PortSpan.ts#SpanKey` and `Role.ts#PermissionGrant` become type-only extracted (were E110); `Role.ts#flattenPermissions` E110 → E213, `#flattenAll` E110 → E313, `#permissionProvenance` E116 → E230 (its `PermissionGrant` now maps, so the next refusal in its body is reported); typeOnlyTotal 255 → 257, refusedTotal 666 → 664, E110 gone from the code counts. **DRT pin not re-taken:** `pnpm ts-lean drt --profile pr` → exit 1, 108 functions, divergences 0, flaky 0, harness 200, all 200 the PR cases of `permissionKey__str_str` (`node runner: export "permissionKey__str_str" is not a function`): it is the first extracted function instance of the corpus, and the Node module exports only the generic `permissionKey`. The same root cause fails `packages/translate/test/oracle.test.ts` (Node lookup by the instance name) and check-step 79 (`span text does not mention \`permissionKey__str_str\``; the span is the generic's arrow function). TSIR carries no link from an instance to its generic (the name cannot be split at `__`; `exported` must stay `true`, ownership R-UniqueParam reads it). Filed **T-P4-17** (plan commits f930e4b2, 8d72b543 on `main`, under the lock, `--check-trackers` exit 0 after each) and added it to `depends_on`.
- Acceptance 3 [ ]: `pnpm check` deferred to §9 step 5 (it would fail today in check-steps 79 and 80, see above).
- Pre-review gate: `npx vitest run packages/front` → 128 files, 7927 passed (final tree); `npx vitest run packages/translate` → 166 files, 3 failed / 3136 passed (before the sourcemap totals fix): `oracle.test.ts` (instance Node lookup, T-P4-17), `sourcemap.test.ts` "every module's map verifies" (T-P4-17) and the totals test (fixed on the branch: `npx vitest run packages/translate/test/sourcemap.test.ts` → 1 failed / 23 passed, the T-P4-17 one); `npx vitest run packages/cli` → 31 files, 1 failed / 877 passed: `drt-gate.test.ts` pin freshness (the pin cannot be re-taken, T-P4-17). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → exit 0 for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus; 79-source-maps → exit 1 (the instance span, T-P4-17); 80-drt-pr not run (fails as the DRT run above). Load 5-10.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warning only, by design on a branch); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (291 registered, 291 cited before the rebase); `npx vitest run tests/vitest-projects.test.ts` → 7 passed (the new test file needs no SPAWNING_TESTS entry). No §7 (a)/(b) path, so no implementer full check.
- Implementer mutations (`types.ts`, against `template-literal-string-keys.test.ts` + `types.test.ts`): branch back to the TSL-E110 refusal → killed (5 tests); branch removed (fall-through) → killed (5); `str` → `num` → killed (5); string-mapped types also mapped to `str` → killed (1: `a string-mapped type stays TSL-E110`); E110 title reverted to "Template literal types …" → killed (1, the case-insensitive message check). No survivor.
- `git diff --stat main...HEAD`: 24 files, all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Unblock: when T-P4-17 is done, rebase onto `main`, re-run R3 (goldens → Lean corpus → digest), `pnpm ts-lean drt --profile pr` to re-take `.reports/tsl/drt/pr.json`, check-steps 79/80 and `packages/translate`/`packages/cli` suites, then status review.

### 2026-12-12T07:25Z · wf47-impl-T-P0-74 (continued by wf49-impl-T-P0-74) · blocked → in-progress → review
- Unblocked: T-P4-17 is `done` on `main` (the `tsir/0.11` `instanceOf` link). Rebased onto `main` 4967bffa (73 commits). Conflicts: `spec/README.md` Change History (append-only: both rows kept, T-P4-17's 1.296 and T-P2-100's 1.295 untouched, this task's CCR-EL-295 row re-bumped to 1.297, Revision 1.297); `.reports/tsl/verify/report.json` and `packages/cli/test/golden/corpus.report.digest.json` (regenerated artifacts: took `main`'s copy, then regenerated below, never hand-edited). Status `in-progress` committed, then this entry sets `review`.
- R3 after the rebase (TSIR goldens → Lean corpus → digest): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → 51 written, `apps__permission-support.tsir.json` gains `"instanceOf": {"name": "permissionKey"}` on `permissionKey__str_str`; `gen-corpus-lean.mjs` → 143 written, `PermissionSupport.sourcemap.json` gains `"instanceOf": "permissionKey"`; both `--check` byte-identical afterwards. `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 675/675 PROVEN, TSL-C3 203/311 (65.27 %, was 202/311 on `main`). Digest claims part (`jq -S '{verdict, steps, summary, register, theorems}'`, `main` vs branch): only `summary` extracted/translated/built 298 → 299 and extractionRefused 65 → 64 (the instance `permissionKey__str_str`, now extracted); verdict, steps, register, theorems unchanged.
- DRT pin (check-step 80) re-taken: `pnpm ts-lean drt --profile pr` → exit 0, `drt: PASS (seed 1592606800)`, 108 functions (was 107), 21003 cases, divergences 0, flaky 0, harness 0; `v:apps/permission-support.ts#permissionKey__str_str` 200 cases, 200 ok, outside `{}`; the outside totals (`fail:nonIntegral` 1572, `fail:unsafeNumber` 623) unchanged, so no outside rise to justify. Committed `.reports/tsl/drt/pr.json` only; the run also rewrote `.reports/tsl/drt/divergences.json` (`profile` nightly → pr, outside `touches`, the committed copy is the nightly one), restored with `git checkout --`.
- Acceptance 2 [x]: the R3 chain, the qadi census (check-step 71 `71-census-freshness` exit 0 on the rebased tree, the census committed in the earlier regeneration commit needed no change) and the DRT pin, above.
- Acceptance 3 [ ]: `pnpm check` deferred to §9 step 5 (no §7 (a)/(b) path in the diff).
- Pre-review gate (rebased tree, whole suites, one at a time): `npx vitest run packages/front` → 128 files, 7928 passed; `npx vitest run packages/translate` → 168 files, 3150 passed (`oracle.test.ts` and `sourcemap.test.ts`, red before T-P4-17, now green); `npx vitest run packages/cli` → 31 files, 879 passed (`drt-gate.test.ts` pin freshness green after the re-pin). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → exit 0 for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 79-source-maps, 80-drt-pr. Load 2–31 (other waves running; no failure, no re-run needed).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (293 registered, 293 cited); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 143 byte-identical; `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean; `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- Implementer mutations: the list in the 03:10Z entry stands (the `types.ts` change is unchanged by the rebase); re-confirmed on the rebased tree: `templateLiteral` branch back to the TSL-E110 refusal → `template-literal-string-keys.test.ts` + `types.test.ts` 5 failed (killed); `stringMapping` also mapped to `str` → `template-literal-string-keys.test.ts` 1 failed (killed). Reverted, tree clean.
- `git diff --name-only main...HEAD`: 25 files, all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Next: reviewer (§9). T-P5-09 waits on this task's DRT pin.
