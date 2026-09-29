---
id: T-P3-08
title: "Integrate ownership passes into extract, TSIR and the translator"
phase: P3
lane: front
status: done
owner: omp-front-p308
claimed_at: 2026-09-29T19:30:00Z
size: M
priority: normal
depends_on: [T-P3-02, T-P3-03, T-P3-04, T-P3-05, T-P3-06, T-PS-02, T-P0-38, T-P0-39, T-P0-40, T-P0-41, T-P0-42, T-P0-43]
human_gate: null
touches:
  - "packages/front/src/extract.ts"
  - "packages/tsir/src/schema.ts"
  - "spec/components/005-tsir-v0.md"
  - "packages/translate/src/funs.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "fixtures/golden/tsir/**"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "packages/front/test/fixtures/ownership-integration/**"
  - "packages/translate/test/funs.test.ts"
  - "packages/translate/test/set-has.test.ts"
  - ".plan/DECISIONS-NEEDED.md"
  - ".plan/phases/P3-ownership/tasks/T-P3-11-*.md"
  - ".plan/phases/P3-ownership/tasks/T-P3-12-*.md"
kpis: []
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-152
---

# T-P3-08 — Integrate ownership passes into extract, TSIR and the translator

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-02](T-P3-02-local-mutation.md), [T-P3-03](T-P3-03-identity-rule.md), [T-P3-04](T-P3-04-exactness.md), [T-P3-05](T-P3-05-backward-functions.md), [T-P3-06](T-P3-06-callbacks-realm.md), [T-PS-02](../../PS-smt/tasks/T-PS-02-spec-annotations.md)
> **Unblocks:** [T-P3-07](T-P3-07-ownership-corpus.md), [T-P5-03b](../../P5-adapters/tasks/T-P5-03b-effect-translate.md)

## Goal

`extractProgram` runs every P3 pass, so refusals appear in `ts-lean extract/verify` and the census. TSIR gains `OwnershipFacts` (a minor schema bump `tsir/0.1`, spec updated), and the translator uses the facts (backward functions, `let mut` locals).

## Why

Review B12: the passes existed only in unit tests. The CLI would still accept object `===`, live iteration and non-exact reflection, and the P3-EXIT sample could never contain a TSL-E3xx code.

## Read first

- the P3 pass modules
- `spec/components/005-tsir-v0.md` version policy

## Deliverables

- the integration + schema bump + regenerated TSIR goldens + tests

## Instructions

1. Re-run the census and record how many declarations moved to E3xx refusals.

## Acceptance criteria

- [x] `pnpm ts-lean extract` on the ownership corpus reports the expected E3xx codes (extraction refuses with E300/E301/E304/E306/E307; the ownership corpus itself is T-P3-07, the integration fixture stands in: `ownership-integration.test.ts`)
- [x] TSIR goldens regenerated and deterministic
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29 · omp-reviewer · scope note (T-P0-30 landed part of this task)
- Already wired in `packages/front/src/lower/expr.ts` by T-P0-30 (CCR-EL-146): **R-Identity for `===`/`!==`** through `checkIdentityEquality` (TSL-E303; the reviewer also closed an under-refusal: an `option` operand is no longer a nullness side, only a literal `undefined`/`null` operand is) and the **write half of R-Capture for block-bodied lambdas** (TSL-E302 for an assignment to a captured local or a write through a captured object, TSL-E230 for the lambda's own parameter). Still yours: the `Map`/`Set` key and `includes`/`indexOf` halves of R-Identity (TSL-E304), the ownership facts in TSIR, the backward functions. The READ half of R-Capture (a closure over a local the enclosing function reassigns later) is [T-P0-34](../../P0-front-end/tasks/T-P0-34-capture-read-after-write.md), and strict equality on option operands is [T-P0-35](../../P0-front-end/tasks/T-P0-35-strict-equality-option-operands.md); do not re-implement either here.

### 2026-09-29T20:10Z · omp-front-p308 · claimed → blocked (STOP: wiring R-Exact refuses a merged proof subject)
- Did: claimed (CCR-EL-152 reserved), worktree `../tsl-T-P3-08`, branch `tsl/T-P3-08-ownership-integration`. Ran every P3 pass (`analyzeLocalMutation`, `analyzeParamOwnership` with the registry, `analyzeExactness`) over the extracted `fixtures/apps` program (probe in the session scratchpad, nothing committed). Local/param passes: 0 violations, 0 pending params, 0 backward functions (the lowering's TSL-E313/E314 already refuse every in-place write they would see). Exactness: TSL-E305 on 6 extracted declarations.
- Finding: `simplify-policy#simplify` spreads `rule`, an element of the exported function's parameter (`{ ...rule, condition: simplify(rule.condition) }`). Spec 007 §6 lists object spread as a reflective operation and T-P3-04's analysis never treats a parameter-derived value as exact, so faithful wiring refuses it (TSL-E305). The refusal is not spurious: Node, `rule = Object.create({ effect: "Deny" }, { condition: … })` (a well-typed `PolicyRule`), `simplify(Rules[rule]).rules[0].effect` is `undefined` in JS while the model keeps `"Deny"` (spread copies own enumerable properties only). Merged theorems whose subject is `simplify` (proof/TsLeanProofs/SimplifyPolicy.lean, 25 of its 31): simplify_hasPermission, simplify_hasRole, simplify_not_eq, simplify_labeled_eq, simplify_obliged_eq, simplify_rules_eq, simplify_allOf_eq, simplify_anyOf_eq, simplify_total, simplify_not_of, simplify_labeled_of, simplify_obliged_of, simplify_allOf_of, simplify_anyOf_of, mapM_simplify_fixed, simplify_rules_preserves, simplify_leaf_smoke, simplify_role_smoke, simplify_allof_singleton, simplify_flat_allof, simplify_allof_flattens_nested, simplify_allof_different_strategy_kept, simplify_allof_keeps_anyof_child, simplify_anyof_singleton, simplify_allof_empty (unaffected: flattenOneAllOf_eq, flattenOneAnyOf_eq, mapM_pure, flattenAllOf_eq, flattenAnyOf_eq, flattenOneAllOf_absorbs).
- Also refused, no proof: `payment-service#withStoredReceipt` (`{ ...state, payments }`, same witness: an inherited `charges` becomes `undefined`).
- Over-refusals of the merged analysis (fixable soundly here, would NOT be refused): `policy-field-options#hasRole`, `policy-history-options#hasActed`, `policy-relationship-signature#hasRelationship`/`#hasSignature` (40 theorems in three proof files). Their spread bases are a same-program call (`fieldsKey(options?.fields)`, `depthKey(…)`) whose every return is an object literal, or a conditional of two literals; exact.ts blames the locals inside the base expression. Needs: conditional arms, and a greatest fixpoint over same-program functions whose every return is an exact origin.
- Holes of the merged analysis to close when wired: a spread base / reflected value with an unknown origin but no local reference (`{ ...ext(), x }`, `Object.keys(f())`) is accepted silently; `JSON.stringify` is checked shallowly (a literal local holding a parameter passes).
- Decision needed (not an implementer's): (a) accept losing the 25 theorems (simplify refused, E305); (b) a normative change admitting spread over a non-exact first-position base under a new realm assumption ("data values are ordinary objects: declared properties are own, enumerable data properties"; spec 007 §6/§10 lists the five assumptions verbatim, ADR-EL-012); (c) change the fixture or an `//@ exact` boundary that reaches `rule` (the declared boundary covers a function's own parameters only). Everything else in this task (the local/param/capture wiring, OwnershipFacts in TSIR, the translator side) changes no corpus declaration and can proceed once this is decided.

### 2026-09-29T22:10Z · omp-front-p308 · blocked → review (coordinator: do the decision-independent work; R-Exact computed, not enforced)
- Did (commits on `tsl/T-P3-08-ownership-integration`, rebased on main 1e9cfd1):
  1. `exact.ts` precision: the reflected VALUE decides; exact origins = literals, spreads over exact values, conditional/logical choice between exact values, exact locals, calls to same-program functions whose every return is exact (greatest fixpoint, `exactResults`). Findings name the value (`the result of v:…#passThrough`), not the locals inside it. Closes the "unknown origin with no local" hole (`{ ...SHARED }`, `Object.keys(pick())`, `Object.keys(HOLDER.inner)`).
  2. `exact.ts` holes: `JSON.stringify` deep (every nested value primitive or literal-built), widening alias (`const narrow: Point = wide`), loop-carried alias (classification is a gfp over every definition), `getOwnPropertyNames`/`getOwnPropertyDescriptors`/`Object.assign` sources; a function writing objects in place has no exact local (deep reading: also interior assignment).
  3. Wiring (`ownership/integrate.ts`, `extract.ts`, `lower/module.ts#refuseAfterLowering`): local + params passes and the collection half of R-Identity (TSL-E304: object `includes`/`indexOf`/`lastIndexOf`, non-primitive Map keys / Set elements anywhere, constants included) refuse their declaration after lowering: located diagnostic at the declaration span, `refused` outcome, TSL-E217 closure, fixpoint. Thrown-type refusals (E239/E240) now use the same step (they had a placeholder span and left the outcome `extracted`). R-Capture: already wired at lowering (T-P0-30/34), not duplicated. Every function gets `ownership` facts, every module the five realm assumptions (`a:realm.1..5`, T-P3-06's helper). R-Exact computed on every extraction (`ExtractResult.exactnessFindings`), refused only under `enforceExactness` (default off, H-12 → T-P3-11).
  4. Fixes found by wiring (each failing-first): E306 false positive for a fresh temporary written in a for-of body (`[...ys].sort()`); non-primitive field read aliases its root (`const e = o.a; o.a.n = 7` passed the escape rule); module-level value written in place (`shared.push(4)`, constant initializers) now E300; a whole-parameter rebinding (`x = x + 1`) is no longer in `mutatesParams` (wired R-UniqueParam refused it E301); trust assumption ids restart per extraction (a second in-process extraction produced a different program).
  5. Translator (`funs.ts`): a function with non-empty `mutatesParams` emits a `-- TSL-E5xx` refusal instead of a forward def (backward emission becomes reachable only when T-P2-31/T-P0-48 narrow E313/E314; `mutatesCaptures` not consulted: the front-end sets it for any local reassignment).
- Decisions: tsir/0 kept (EL-COMP-005 §8 paragraph: `ownership` existed with this meaning, `realm` kind existed, no persisted document changes meaning; no schema change, so `packages/tsir/src/schema.ts` untouched). E313 NOT narrowed here (T-P2-31): with the lowering refusals off, the passes already refuse every T-P0-47 probe except owned unescaped local builders (need the emission) and indirect invocations `xs.push.call/apply/bind` (T-P3-10 residual). `keepReceiverMutation` kept: the integration tests use it to show the passes refuse the mutation shapes (E300/E301/E306/E307), and the pass unit tests need raw IR; added its test-only twin `reportOwnershipOnly` (refuse nothing), pinned in `receiver-mutation.test.ts` like the original. `//@ owns` / `//@ exact` scanners not built: no production program reaches a mutated parameter (E313/E314), and R-Exact is not enforced; `//@ exact` is listed in T-P3-11.
- Census (`fixtures/apps`): 0 declarations change status (96 extracted = 90 functions + 6 constants, 98 refused, manifest byte-identical); 47 TSIR goldens gain ownership facts (90 functions: 1 owned, 72 borrowed, 99 escaping locals) and 5 realm assumptions each, nothing else (checked field by field); emitted Lean byte-identical (97 files). With `enforceExactness`: exactly `payment-service#withStoredReceipt` and `simplify-policy#simplify` become refused TSL-E305, no dependents. Test fixtures changing outcome: `translate/test/fixtures/set-has#hasRole` (ReadonlySet of records) extracted → refused TSL-E304 (the deferred half of R-Identity, CCR-EL-146).
- Proof effects: none. Generated Lean unchanged, so no statement changed; `lake build TsLeanProofs` ok, `check-lean-axioms TsLeanProofs` 833 declarations clean.
- Acceptance: `pnpm vitest run packages/front/test/ownership-exact.test.ts` 93 passed (12 failed before commit 1, 6 before commit 2); `ownership-integration.test.ts` 36 passed (22 fail with the wiring stashed, 4 with only the local.ts fixes stashed, 3 before the rebinding fix); `packages/translate/test/funs.test.ts` 2 new fail-first; generators `--check` ×2 byte-identical (48 goldens, 97 corpus files); `lake build TsLeanCorpus.Apps.<M>` 47/47; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` exit 0; `check-lean-axioms` TsLean 1095 / TsLeanCorpus 1772 / TsLeanProofs 833 clean; `pnpm tsc -p packages/tsconfig.json` exit 0; check-registries/check-links/check-ccr ok; `check-plan` 216 valid (overlap warnings below); `pnpm check` attempt 1 failed at front hygiene (corpus names in comments, fixed), attempt 2 exit 0 (3666 tests, load 5–7).
- Overlap: T-P5-02 was claimed after this task and lists `packages/front/src/diagnostics.ts`, `lower/module.ts`, spec 008, `spec/README.md`, goldens; the second to merge rebases (CODES additions and the `refuseAfterLowering` helper are append-only in effect; CCR rows keep both). T-P5-01b shares `spec/README.md`.
- Follow-ups: H-12 (DECISIONS-NEEDED) + T-P3-11 (enforce R-Exact per the decision, `//@ exact` scanner); T-P3-12 (TSL-E310: accessor/valueOf members and reflected realm operations; probes: an interface getter and `Object.defineProperty({…}, "b", { get })` extract today). Residual for T-P3-10: indirect invocations are not attributed by the escape rule.

### 2026-09-29T22:45Z · omp-reviewer · review → done
- Rebased onto `main` 41cdcca (8 commits replayed, no conflict).
- Census (reviewer scripts in the session scratchpad): all 47 `fixtures/golden/tsir/apps__*` goldens compared field by field against `main` with `ownership` nulled and the `a:realm.1..5` assumptions removed: identical on 47/47 (not only 3); 90/90 functions carry facts (1 owned, 72 borrowed, 99 escaping locals, as claimed), 235 = 47 × 5 realm assumptions; `manifest.json` unchanged; `git diff main -- lean/ proof/` empty (corpus Lean byte-identical, merged proofs untouched). `packages/tsir` unchanged: `main`'s `TsirModule` decoder decodes the 47 old and the 47 new goldens and re-encodes both byte-identically (canonical JSON).
- Enforced exactness: `extractProgram(fixtures, { enforceExactness: true })` vs default over all 287 outcomes: exactly `payment-service#withStoredReceipt` and `simplify-policy#simplify` change (extracted → refused `TSL-E305`), no dependent changes; default 96 extracted / 98 refused.
- Failing first (each fix reverted alone, its test run, restored): fresh temporary in a for-of → 1 failed; non-primitive field read aliases its root → `interiorNested` failed; module-level write → `viaModuleConst` + `pushedLength` failed; whole-parameter rebinding → 3 failed; trust-id reset → "is deterministic" failed; translator `mutatesParams` refusal → `funs.test.ts` 1 failed.
- `set-has#hasRole` → `TSL-E304`: correct per spec 007 §5 (a `ReadonlySet<Role>` element is a record: "use of a value as a `Map` key or `Set` element … Object-typed operands are refused"); `Set.has` on records compares references in JS.
- `reportOwnershipOnly` / `keepReceiverMutation` / `enforceExactness`: `git grep` outside `test/` finds only the plumbing (`extract.ts`, `lower/context.ts`, `lower/module.ts`, `ownership/integrate.ts`); every production caller (`cli` extract/analyze, `gen-tsir-goldens`, `tsl-census`, `check-assumptions`, `check-determinism`) passes `{ repoRoot }` (+ census plumbing) only; `receiver-mutation.test.ts` pins both test-only options.
- Gates (rebased branch): `pnpm check` → exit 0 (≈3 min, vitest 3666 passed, load 3.7–6.0); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-tsir-goldens --check` ×2 → 48 byte-identical; `gen-corpus-lean --check` ×2 → 97 byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` → 0; `check-lean-axioms` TsLean 1095 / TsLeanCorpus 1772 / TsLeanProofs 833 clean; `check-registries`/`check-links`/`check-ccr` (150/150)/`check-dod-table` (33 rows) → OK; `check-plan` → 216 valid (overlap warnings are T-P5-02 × T-PS-12, not this task).
- Notes (non-blocking): the translator's `mutatesParams` refusal writes the placeholder `TSL-E5xx`, not a registered code, and is unreachable in production today (TSL-E313/E314 refuse every parameter write first); T-P2-31/T-P0-48 must register a real translator code when they make it reachable. Places are always local-rooted in TSIR, so the new module-level escape rule (mutating calls) has no interior-assignment gap.
- Decision: approved, merged fast-forward. H-12 resolved by the owner the same day (option (b)); T-P3-11 rewritten accordingly on `main`.
