---
id: T-P5-08
title: "Normative layer for ADR-EL-016"
phase: P5
lane: adapters
status: done
owner: wf105-impl-T-P5-08
claimed_at: 2026-12-17T13:38:28Z
size: S
priority: normal
depends_on: [T-P5-04a]
human_gate: null
touches:
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/behaviors/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
  - "features/ts_lean_extract.feature"
  - "features/ts_lean_extract.steps.test.ts"
  - "features/step-definitions/ExtractSteps.ts"
  - "features/README.md"
  - "tests/t-p5-08-adapter-boundary.test.ts"
kpis: []
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-330
---

# T-P5-08 — Normative layer for ADR-EL-016

> **Status:** `todo` · **Size:** S · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-04a](T-P5-04a-effect-proof-port-a.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

ADR-EL-016 have landed BEH-EL behaviour entries, INV-EL invariants naming their enforcing gate, @REQ-EL scenarios where user-visible, and traceability rows. That's the precondition for Accepted (harness CC-P3).

## Why

Review I6: without the normative layer, flipping the ADR violates the repo's change-control rules.

## Read first

- `.harness/20-appendices/templates.md` T-3, T-4, T-5, T-11
- `spec/traceability.md`

## Deliverables

- the entries + scenarios + a CCR row

## Instructions

1. Allocate ids contiguously from the current high-water mark.

## Acceptance criteria

- [x] spec gates exit 0
- [x] each listed ADR has ≥ 1 BEH, ≥ 1 INV and a traceability row
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- The ADR flip (the phase exit)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-17T14:20Z · wf105-impl-T-P5-08 · in-progress → review
- Context: the change request of this round asked for a fresh §5 claim (the task was still `todo`, no branch existed). Claimed in fc3085d33 (CCR-EL-330 reserved: max(register 327, reservations 329) + 1; `spec/behaviors/*.md` narrowed to `spec/behaviors/007-p5-library-adapters.md`), touches amended before any edit in 5dbea00f1 (§6.3: `features/ts_lean_extract.feature`, `features/ts_lean_extract.steps.test.ts`, `features/step-definitions/ExtractSteps.ts`, `features/README.md`, `tests/t-p5-08-adapter-boundary.test.ts`; reason: the Goal asks for @REQ-EL scenarios where user-visible, and an INV must name an enforcing gate; no claimed/in-progress/review task touched any of them). Both under the lock, trap-released, `--check-trackers` → exit 0.
- Did: normative layer for ADR-EL-016, ids contiguous from the high-water marks (EL-BEH-006 → 007; BEH-EL-024 → 025..028; INV-EL-020 → 021..023; BDD-S65 → S66..S67; no new REQ: the scenarios join REQ-EL-011 like T-P3-09's S52..S56).
  - New `spec/behaviors/007-p5-library-adapters.md` (EL-BEH-007, registered in `spec/behaviors/index.yaml`): BEH-EL-025 (no library-specific TSIR kind; the Effect adapter is a closed set of modules reached only through its model ids at four named core dispatch points: `front/src/ownership/external.ts`, `translate/src/expr.ts`, `translate/src/types.ts`, `tsir/src/flows.ts`; the core Lean library never imports `TsLean.Lib.Effect`; async and JSON as precedents of the same extension points), BEH-EL-026 (recognition by declaration origin + export name, never text; the governed version range stated and NOT kept today → T-P5-15), BEH-EL-027 (admitted forms → §10 encoding, `EffM`/`JsResult`, R-External contracts, the three failure channels, an exception while an Effect runs a defect via `liftJs` or refused TSL-E404/TSL-E500; the §7 sequential-only report statement NOT emitted today → T-P5-17; Effect functions not yet run by the DRT gate → T-P5-14/T-P5-11), BEH-EL-028 (everything else refused with a located TSL-E401..E405 on its own declaration, never an opaque external).
  - `spec/invariants.md` rev 1.15: INV-EL-021 (core boundary; gate: the new `tests/t-p5-08-adapter-boundary.test.ts` + step 70), INV-EL-022 (lowered by an origin-matched row or refused, located; gates: `adapter-effect.test.ts`, `effect-adapter-golden.test.ts`, `origin.test.ts`, step 72, BDD-S40/S66/S67), INV-EL-023 (exception → defect, never typed failure; gates: steps 50/51 over `TsLean.Lib.Effect` and `TsLean.Tests.Effect`, `effect-gen-emission.test.ts`, `adapter-effect.test.ts` pinned-runtime claims, BDD-S67). Every cited file and symbol checked by grep to exist (`genBlockContext`, `emitEffectCall`, `emitYieldStar`, `effectCallLift`, `effectLeanType`, `EFFECT_NO_CODEC`, `EFFECT_ROWS`, `EffectRow.contract`, `liftJs`, `liftJs_throwJs`, `EffFault.fail_ne_die`, `run_throwEffect_ne_die`, `resolveOrigin`, `readPackage`, `modelIdForOrigin`, `packageRange`).
  - `spec/traceability.md` rev 1.10: §1 four behavior rows, §2 three invariant rows, §3 the ADR-EL-016 row (INV-EL-021..023, INV-EL-009), §4 the boundary test and the Effect test files, §5 REQ-EL-011 cites BEH-EL-026..028. `spec/README.md` rev 1.331: the CCR-EL-330 entry (also cited in EL-BEH-007, EL-INV, EL-RTM, EL-FEAT). `features/README.md` rev 1.8.
  - Scenarios REQ-EL-011 BDD-S66 (an aliased `Effect.succeed` → `libCall pkg:effect/Effect#succeed`; a program `succeed` of a program module `Effect.ts` → a `call` of `v:Effect.ts#succeed`, no `pkg:effect/` model; 3/3 extracted) and BDD-S67 (`Effect.die` TSL-E401 at index.ts:7, `throw` in a gen body TSL-E404 at index.ts:10, the admitted gen block extracted as `libCall pkg:effect/Effect#gen`, no `x:effect/…` external; 3 declarations, 1 extracted, 2 refused), through the real `ts-lean extract` (`features/step-definitions/ExtractSteps.ts`).
  - Gate `tests/t-p5-08-adapter-boundary.test.ts` (unit project, reads files only, no SPAWNING_TESTS entry): the schema's kinds, the closed list of files spelling `pkg:effect/`, the one file naming `effect/dist/`, the Lean namespace, its importers and its imports.
  - Filed (plan commits on main, under the lock, trap-released, `--check-trackers` → exit 0; T-P5-EXIT now waits on both): T-P5-15 (9ebb0bb04: govern the Effect version in the new pipeline: `packageRange` is never set or checked, E050 only in the legacy pipeline) and T-P5-17 (11a9928d8: record the EL-COMP-011 §7 sequential-only statement: `grep -rn 'sequential semantics only' packages/*/src` → nothing). T-P5-16 had been taken by another agent's filing (130b05a7f) a minute earlier, hence 17.
- Acceptance:
  - spec gates: `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `check-links` → exit 0 (289 active links OK); `check-ccr` → exit 0 (321 registered, 321 cited); `check-contracts`, `check-doc-examples`, `check-dod-table` → exit 0; `node scripts/check-harness.mjs` → exit 0. Anchors of EL-BEH-007 and the new INV `Related` links (three INV slugs, INV-EL-009, `merge-gate`) checked by a slug script → all resolve (check-links does not check anchors).
  - ADR-EL-016 → BEH-EL-025..028 (≥ 1 BEH), INV-EL-021..023 (≥ 1 INV), `grep -n "ADR-EL-016" spec/traceability.md` → the §3 row naming INV-EL-021, INV-EL-022, INV-EL-023, INV-EL-009 → met.
  - `pnpm check` exits 0 → deferred to §9 step 5 (PROTOCOL §7 as amended 2026-12-01: no exception (a)/(b); the diff touches spec/, features/, one root test file and the task file).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (748 valid, 32 warnings: V11 globs of other todo tasks, append-only `spec/README.md` overlaps with T-P5-14/T-P6-68/T-P6-72, stale trackers on the branch by design); `node scripts/check-plan.mjs --touches-diff T-P5-08` → exit 0 (11 paths, all inside its touches on main); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No generator output can change (no TSIR, Lean, digest, census or package source changed).
- Affected vitest: `npx vitest run features/ts_lean_extract.steps.test.ts tests/t-p5-08-adapter-boundary.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts tests/test-tree-purity.test.ts` → 5 files, 267 passed. The feature files are outside `typecheck:packages`: `tsc -p` over `features/ts_lean_extract.steps.test.ts` + the new test with `tsconfig.base.json` → one error only, pre-existing and identical on main's step files (`features/step-definitions/SharedWorld.ts(19,36)`: `Accounts`).
- Pre-review gate: no `packages/<pkg>/` file changed (no package suite due). Check-steps whose input the diff changes, one per command: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → ok; `--step 11-dod-table` → ok; `--step 70-front-hygiene` → ok (INV-EL-021 names it). None of 71–76 (no refusal code, TSIR, translator or Lean input changed).
- Implementer mutations (each reverted with `git checkout`; tree clean after; runner the feature file or the boundary test):
  - MA name recognition: `resolveOrigin` gives a local declaration of a file named `Effect.ts` the `effect` package origin → BDD-S66 fails.
  - MB the not-a-row refusal emits TSL-E499 for TSL-E401 (`adapters/effect.ts`) → BDD-S67 fails.
  - MC the throw-in-gen guard off (`lower/stmt.ts`, `genDepth > 0` → `false`) → BDD-S67 fails.
  - MD a `pkg:effect/` spelling added to `translate/src/print.ts` → boundary test "only the adapter modules and the listed core dispatch points…" fails.
  - ME a TSIR kind `effectRun` added to `schema.ts` → boundary test "the TSIR schema has no node kind named after Effect…" fails.
  - MI `genBlock.lib` renamed `tag` → same test fails.
  - MF `import TsLean.Lib.Effect` added to `lean/TsLean/Spec.lean` → boundary test Lean case fails.
  - MG `import TsLean.Lib.Json` added to `lean/TsLean/Lib/Effect.lean` → same test fails.
  - MH `effect/dist/` named in `registry/effect.ts` → boundary test "only the front-end Effect adapter names…" fails.
  - Spec gates: the EL-BEH-007 registry entry removed → check-registries exit 1; CCR-EL-330 → CCR-EL-399 in the four non-README docs → check-ccr exit 1; the ADR link broken → check-links exit 1; the T-P5-15 link broken → check-links exit 1.
  - Survivors: none. The S67 step "no external of the effect package" is a guard whose positive side only is exercised (no reachable mutant of the adapter makes an Effect export an `x:effect/…` external without also changing the TSL-E401 line the same scenario asserts).
- Deviations (for the reviewer):
  1. Touches amended (§6.3, 5dbea00f1) with the four `features/` paths and the boundary test; same precedent as T-P4-09, T-P3-09, T-P2-17.
  2. Filed T-P5-15 and T-P5-17 and made T-P5-EXIT wait on both (PROTOCOL §13: an ADR is accepted only when the code obeys it). The EXIT edge of T-P5-17 is my judgement (the §7 statement is EL-COMP-011's, which implements the ADR's "same reporting mechanisms"); the reviewer may judge otherwise.
  3. BEH-EL-025 accepts four core dispatch points on Effect model ids as the adapter's seams (they route a model id to the adapter or read its channel positions; none recognises a source name) and freezes them as a closed list. The P5 exit may judge them a residue to move behind the adapter instead; the boundary test makes any such change, or a new one, explicit.
  4. The `.plan` task file's static header line still reads `todo` (like the other `.plan` tasks; the front matter is the source of truth).
- Tree: e1a49aabf before this handoff commit; base 11a9928d8 (main, the T-P5-17 filing).
- Regenerated artifacts: none touched.
- Load: `cat /proc/loadavg` → 28.91 18.35 13.79 at the last gate run (cheap gates only; no full check, no Stryker).
- Open: none. Next: T-P5-15, T-P5-17 (and T-P5-14/T-P5-11), then T-P5-EXIT can flip ADR-EL-016.

### 2026-12-17T15:05Z · wf105-rev-T-P5-08 · review → in-progress (changes requested)
- Reviewed head 2cc1dbb57 (base 185397f74 = main). Steps 1–4 of §9 run; step 5 not run (outcome is not approve).
- Re-run (clean worktree, own commands): `check-registries` 0 (5 registries OK), `check-links` 0 (289), `check-ccr` 0 (321/321), `check-contracts` 0, `check-doc-examples` 0, `check-dod-table` 0, `check-harness` 0; anchor probe over EL-BEH-007 and `spec/invariants.md` → every `#anchor` resolves; `npx vitest run features/ts_lean_extract.steps.test.ts tests/t-p5-08-adapter-boundary.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts tests/test-tree-purity.test.ts` → 5 files, 267 passed; `pnpm typecheck:packages` 0; `check-front-hygiene` ok; `check-plan` 0; `--touches-diff T-P5-08` 0 (11 paths inside touches on main); tracker diff vs main empty. No id collision with any other `tsl/*` branch (BDD-S66/S67, BEH-EL-025..028, INV-EL-021..023, EL-BEH-007, CCR-EL-330). T-P5-15/T-P5-17 exist on main (`todo`) and T-P5-EXIT depends on both: deviations 1, 2 and 4 accepted.
- Reviewer probe (survivor): prepend to `packages/front/src/lower/context.ts` `import { serviceTable as __probe } from "../adapters/effect.ts"; export const __probeUse = (n: string): boolean => n === "Effect" && __probe !== undefined` → `tests/t-p5-08-adapter-boundary.test.ts` 4/4 pass, `check-front-hygiene` ok. A new core module that imports the Effect adapter and compares a name to `"Effect"` passes both gates INV-EL-021 names. Reverted (`git checkout`), tree clean.
- Findings:
  - [ ] **F1 (blocking): BEH-EL-025 req. 3 and INV-EL-021 state something the code does not do, and the gate only checks a proxy for it (deviation 3 rejected as written).** The spec says every other source reaches Effect "only through an Effect model id, and only at the closed list of dispatch points" (four files). In fact these core modules import the Effect adapter modules directly (`grep -rlnE 'adapters/effect|from "\./effect\.ts"' packages/*/src`): front `lower/expr.ts` (`lowerEffectCall`, `lowerYieldStar`, `refuseEffectMember`, …), `lower/gen.ts` (`effectChannels`, `enterGenBlock`), `lower/module.ts` (`LAYER_TYPE`, `dataClassOf`, `serviceTable`), `types/classes.ts`, `types/collect.ts`, `types/map-type.ts` (`mapEffectType`), `types/structural.ts`; translate `convert.ts` (`effectConversion`), `stmt.ts` (`isEffectScope`, Effect-specific `TSL-E500`), `expr.ts`; drt `tsrunner.ts` (`EFFECT_WORKER_SOURCE`). Effect-specific state also lives in core: `lower/context.ts` `genDepth`, read by `lower/stmt.ts` for `TSL-E404`; translate `codec.ts`/`oracle.ts` use `mentionsEffect`/`EFFECT_NO_CODEC`. The spec contradicts itself here too: INV-EL-022/BEH-EL-028 cite `lower/stmt.ts` and `lower/module.ts` as sources. The boundary test checks only the literal `pkg:effect/` and `effect/dist/`, so the probe above survives. Fix, one of: (a) restate BEH-EL-025/INV-EL-021 as the real seam set: a closed list of core modules allowed to import an Effect adapter module (front `adapters/effect.ts`, `registry/effect.ts`; translate `effect.ts`; drt `effect.ts`) or to spell `pkg:effect/`/`TsLean.Lib.Effect`, with the reason for each, and extend `tests/t-p5-08-adapter-boundary.test.ts` to check the importers of those modules against that list (and keep the existing checks); or (b) if some of those seams break the ADR's "no Effect-specific … recognition" in the core, say in BEH-EL-025 that they are not kept today, and file a follow-up task (plan commit on main, §6 step 5) that T-P5-EXIT waits on. In both cases the traceability §1 BEH-EL-025 row and the INV-EL-021 source list name the same set, and the handoff records a mutation (a new importer of the adapter outside the list) killed by the test.
  - [ ] **F2: update the deviation-3 wording and the CCR-EL-330 entries** (`spec/README.md`, EL-BEH-007, EL-INV, EL-RTM Change History) where they say "four named core dispatch points", to match F1.
- Mutations run: 1 (above), 1 survivor. Baseline-only: n/a (no full check run). Load at review: `cat /proc/loadavg` → 29.12 23.87 16.78.

### 2026-12-17T15:45Z · wf105-impl-T-P5-08 · in-progress → review
- Context: answers the change request of wf105-rev-T-P5-08 (F1, F2), option (a): the seam set is restated as it is, and the gate checks it. Base unchanged (185397f74 = main at the review); no rebase needed.
- F1: the seam set was computed from the code, not asserted. Criteria (a source outside the adapter's modules "reaches Effect" when, in code with comments stripped, it (i) imports or re-exports an adapter module, static or `import()`, `.js` specifiers mapped to `.ts`; (ii) spells `pkg:effect/` or `TsLean.Lib.Effect`; (iii) spells `TSL-E400`..`TSL-E405`; (iv) imports a binding matching `/effect(?!s)/i` (so `mentionsEffect`, `EFFECT_NO_CODEC`, `effectRowContract` count, `refineThrowEffects` does not); (v) spells the string literal "Effect"). Adapter modules: front `adapters/effect.ts`, `registry/effect.ts`; translate `effect.ts`; drt `effect.ts`. Result: 18 core seams, each with its reason, in BEH-EL-025 requirement 3, the INV-EL-021 Source list, the traceability §1 BEH-EL-025 row and `EFFECT_SEAMS` in the test (the same set in all four): front `lower/{expr,gen,stmt,module}.ts`, `types/{classes,collect,structural,map-type}.ts`, `ownership/external.ts`, `diagnostics.ts` (the code catalogue); translate `expr.ts`, `stmt.ts` (TSL-E500 in an Effect scope), `convert.ts`, `types.ts`, `codec.ts`, `oracle.ts` (`mentionsEffect`/`EFFECT_NO_CODEC`); tsir `flows.ts`; drt `tsrunner.ts`. `lower/context.ts` is not a seam: its only Effect mention is a comment (the `genDepth` counter is the generic generator-block depth; its Effect-specific reader, `lower/stmt.ts` TSL-E404, is a seam). The four were wrong because only (ii) had been checked. None of the 18 recognises a source name (each calls adapter functions whose rows were matched by origin, or reads a model id), so no seam breaks ADR-EL-016's "no name recognition" and option (b) was not needed; BEH-EL-025 now says the seams are code-level call sites, not part of the core contract (no TSIR kind, `JsResult` shape or report field is Effect-specific), and that a second adapter adds its own seams to its own behavior.
  - Titles: BEH-EL-025 and INV-EL-021 now end "reached only at a closed list of core seams" (was "reached only through its model ids"); the INV anchor in EL-BEH-007 and the traceability §2 row follow.
  - Test `tests/t-p5-08-adapter-boundary.test.ts` (5 tests): the schema-kinds test and the `effect/dist/` and Lean tests kept; the `pkg:effect/` speller test replaced (subsumed) by "only the closed list of core seams reaches Effect" (exact set equality, so a removed seam also fails) and "the adapter modules exist, and the import scan sees each adapter module's known importers" (pins the scanner: registry/effect.ts ← adapters/effect.ts, ownership/external.ts; drt effect.ts ← tsrunner.ts; translate effect.ts ← convert.ts, expr.ts, stmt.ts).
- F2: "four (named) core dispatch points" removed everywhere: the CCR-EL-330 entries of `spec/README.md`, EL-BEH-007, EL-INV and EL-RTM now say "a closed list of eighteen (named) core seams"; the paragraph after BEH-EL-025's block and the test header comment (point 2) rewritten. `grep -rn "dispatch point\|four named\|four core" spec/README.md spec/behaviors/007-p5-library-adapters.md spec/invariants.md spec/traceability.md features/README.md tests/t-p5-08-adapter-boundary.test.ts` → nothing. Revisions not bumped (same unmerged CCR-EL-330 change).
- Mutations (each reverted; tree clean after; runner `npx vitest run tests/t-p5-08-adapter-boundary.test.ts`):
  - M1 the reviewer's probe (import `serviceTable` from `../adapters/effect.ts` + `n === "Effect"` in `front/src/lower/context.ts`) → "only the closed list of core seams reaches Effect" fails. Killed.
  - M2 a new importer of the adapter outside the list: `import { serviceTable } from "../adapters/effect.ts"` in `front/src/lower/call-flows.ts` → same test fails (`+ "packages/front/src/lower/call-flows.ts"`). Killed.
  - M3 `n === "Effect"` alone in `translate/src/print.ts` → killed. M4 `import { mentionsEffect } from "./types.ts"` in `print.ts` → killed. M5 the literal `"TSL-E404"` in `print.ts` → killed. M6 `import("./effect.ts")` in `print.ts` → killed (2 tests). M7 `export { EFFECT_WORKER_SOURCE } from "./effect.js"` in `drt/src/run.ts` → killed (2 tests).
  - M9 `translate/src/codec.ts` dropped from `EFFECT_SEAMS` → killed (exact equality).
  - Control M8: a comment `// TSL-E404 "Effect" pkg:effect/` in `print.ts` → 5/5 pass (comments do not count, by design).
- Gates: spec `check-registries` 0 (5 OK), `check-links` 0 (289), `check-ccr` 0 (321/321), `check-contracts` 0, `check-doc-examples` 0, `check-dod-table` 0, `check-harness` 0; anchor probe over EL-BEH-007 ↔ `spec/invariants.md` → every `#anchor` resolves. `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` 0; `--touches-diff T-P5-08` → 11 paths, all inside touches on main. `npx vitest run features/ts_lean_extract.steps.test.ts tests/t-p5-08-adapter-boundary.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts tests/test-tree-purity.test.ts` → 5 files, 268 passed. Check-steps one per command: `10-plan-lint`, `11-dod-table`, `70-front-hygiene` → all passed. No package source changed (no package suite, no step 71–76 due).
- `pnpm check` exits 0 → deferred to §9 step 5.
- Deviation: the gate's notion of "reaches Effect" is lexical (five criteria above); a core file that reached the adapter only through a re-export under a neutral name from a seam would not be caught. The seams re-export nothing Effect-named today (checked by the same scan).
- Load: `cat /proc/loadavg` → 18.35 21.19 17.47 at the gate run.

### 2026-12-17T15:10Z · wf105-rev-T-P5-08 · review (approved (train))
- Reviewed head 8215b4fd4 (round 2, F1/F2); rebased onto main 185397f74 (clean, no conflict) → 6f1521f2e. §9 steps 1–4, then step 5 pre-merge gate on the rebased tree. Not a solo exception (no §7 (a)/(b) path, not an exit task, priority normal): no full check, no merge.
- Step 1: diff (11 paths) inside touches on main (`--touches-diff T-P5-08` → exit 0); tracker diff vs main empty; no hub, no regenerated artifact (R4: nothing to regenerate). F1: the 18 seams re-derived independently by dumping the test's own `reachesEffect` reasons per file (temporary instrumentation, reverted): every one of the 18 reaches Effect for a stated reason (imports an adapter module / Effect binding / model id / E40x code), no other source does; `lower/context.ts` only in comments. Every symbol BEH-EL-025 cites for a seam exists in its file (grep, 21/21). No seam compares a source name: `grep -rnE "[\"']Effect[\"']" packages/*/src` → only `adapters/effect.ts:554` (the adapter itself, origin module `effect`); translate `types.ts`/tsir `flows.ts` key on `pkg:effect/` model ids. BEH-EL-025 req. 3, INV-EL-021 Source, traceability §1 and `EFFECT_SEAMS` name the same set. F2: `grep -rn "dispatch point\|four named\|four core"` over the six docs + test → nothing. Both findings closed.
- Step 2 (own commands, clean worktree): `check-registries` 0, `check-links` 0, `check-ccr` 0, `check-contracts` 0, `check-doc-examples` 0, `check-dod-table` 0, `check-harness` 0; `npx vitest run features/ts_lean_extract.steps.test.ts tests/t-p5-08-adapter-boundary.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts tests/test-tree-purity.test.ts` → 5 files, 268 passed. ADR-EL-016 → BEH-EL-025..028, INV-EL-021..023, traceability §3 row: met.
- Step 3 reviewer probes (runner the boundary test; each reverted, tree clean after):
  - P1 `export * from "../adapters/effect.ts"` in `front/src/lower/call-flows.ts` → killed.
  - P2 multi-line `import {\n effectConversion as conv,\n} from "./convert.ts"` in `translate/src/print.ts` → killed.
  - P5 test: `code(file)` → `read(file)` (comments counted) → killed. P6 test: refusal-code criterion off → killed. P7 test: adapter-import criterion off → killed.
  - P8 `"TsLean.Lib.Effect.x"` in `lower/call-flows.ts` → killed.
  - P4 extensionless `from "../adapters/effect"` → survives; equivalent on reachable inputs (tsconfig `NodeNext` rejects extensionless relative ESM imports, TS2835, so `typecheck:packages` fails first; no extensionless relative import exists in `packages/*/src`).
  - P3 template literal `` n === `Effect` `` in `translate/src/print.ts` → survives. Non-blocking note: criterion (v) matches only quoted `"Effect"`/`'Effect'`, not a substitution-free template literal; same lexical class as the implementer's declared deviation (a lexical gate cannot be complete; it caught round 1's probe and every plausible new importer). Recorded, not a bounce; a later hardening may add `` ` `` to the quote class.
  - Mutations run 8: killed 6, equivalent 1 (P4), survivor 1 (P3, noted above).
- Step 4 / step 5 pre-merge gate on 6f1521f2e: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` 0; `--touches-diff T-P5-08` 0 (11 paths); spec gates (6) all 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` 0, `--step 11-dod-table` 0, `--step 70-front-hygiene` 0 (one per command); no `packages/<pkg>/` file changed (no package suite due; no step 71–76 input changed); the 5 affected vitest files → 268 passed.
- `pnpm check` exits 0: left to the merge train's full gate (§9.1). Baseline-only: n/a (no full check run by the reviewer).
- Load: `cat /proc/loadavg` → 26.62 23.06 18.72 at the pre-merge gate (cheap gates only).
- Verdict: approved (train).
train: ready

### 2026-12-17T16:58Z · wf105-rev-T-P5-08 · review (approved (train), re-board after wf105-train-1)
- Context: train wf105-train-1 bounced T-P5-14 only (d32711b83 on `tsl/T-P5-14-effect-oracle-answer`: its `lean/TsLean/Oracle.lean` import of `TsLean.Lib.Effect` fails this task's INV-EL-021 Lean case); its bisect recorded the T-P5-08 prefix green (boundary test 5/5). Under §9.1 step 5 the green prefix boards the next train; it does not go back to its implementer. The implementer (wf105-impl-T-P5-08) changed nothing this round and did not append an entry: accepted, an entry would have pushed `train: ready` off the end (§9.1 step 1). Verified independently: no new commit on the branch since 07cc230e2 before my rebase.
- Rebased onto main 25df7dc99 (was 185397f74; clean, no conflict) → head c60f372ab before this entry. main's new commits touch only `.plan/`/`.tasks/` files (`git diff --name-only 185397f74 25df7dc99`: GLOSSARY, both trackers, T-P5-18/T-P5-EXIT/T-P6-71/T-P6-72/T-BLT-EXIT task files, BLT exit report): no input of this diff's gates changed.
- Step 1: 11 paths, all inside touches on main (`--touches-diff T-P5-08` → exit 0); tracker diff vs main empty; no hub, no regenerated artifact (R4: nothing to regenerate); no `packages/` path. Deliverables (BEH/INV/scenarios/CCR row) present; ADR flip not done (out of scope, respected).
- Step 2 (own commands, rebased tree): `check-registries` 0, `check-links` 0, `check-ccr` 0 (321 registered, 321 cited), `check-contracts` 0, `check-doc-examples` 0, `check-dod-table` 0, `check-harness` 0; ADR-EL-016 → BEH-EL-025..028, INV-EL-021..023, `spec/traceability.md:108` ADR row → met. `npx vitest run features/ts_lean_extract.steps.test.ts tests/t-p5-08-adapter-boundary.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts tests/test-tree-purity.test.ts` → 5 files, 268 passed.
- Step 3 independent probes (each reverted, tree clean after):
  - R1 impl: `lower/stmt.ts:171` throw-in-gen refusal `TSL-E404` → `TSL-E405` → BDD-S67 fails (1 failed, 10 passed). Killed.
  - R4 impl: new file `packages/front/src/lower/zzprobe.ts` importing `LAYER_TYPE as L` from `../adapters/effect.ts` → "only the closed list of core seams reaches Effect" fails. Killed.
  - R6 test: criterion (iv) (Effect-named imported binding) off → same test fails (codec.ts/oracle.ts drop out). Killed.
  - R5 test: criterion (iv) regex `/effect(?!s)/i` → `/^effect(?!s)/i` → 5/5 pass. Survivor, non-blocking: on today's tree every seam whose only criterion is (iv) also imports `EFFECT_NO_CODEC`, so a mid-word binding (`mentionsEffect`) has no unique witness; same lexical class as the declared deviation and round 2's P3 (template literal). A later hardening may add a self-test of the scanner on synthetic inputs.
  - R2 impl: `import TsLean.Lib.Effect` prepended to `lean/TsLean/Lib/Json.lean` → 5/5 pass. Survivor, non-blocking: BEH-EL-025 req. 4 forbids imports by the *foundational* library and constrains Effect's own imports; another adapter under `TsLean.Lib` importing Effect is not stated as forbidden, so the gate matches the spec as written. Noted for the P5 exit (the "no adapter depends on another" direction is only checked one way).
  - Mutations run 5: killed 3, survivors 2 (non-blocking, above).
- Step 4 / step 5 pre-merge gate on the rebased tree: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` 0; `--touches-diff T-P5-08` 0; spec gates 0 (above); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` 0, `--step 11-dod-table` 0, `--step 70-front-hygiene` 0 (one per command); no `packages/<pkg>/` file changed (no package suite due; no step 71–76 input changed); the 5 affected vitest files → 268 passed.
- Not a solo exception (no §7 (a)/(b) path, not an exit task, priority normal): no full check, no merge. `pnpm check` exits 0: left to the next train's full gate (§9.1). Baseline-only: n/a (no full check run by the reviewer).
- Load: `cat /proc/loadavg` → 10.76 9.58 10.21 at the pre-merge gate.
- Verdict: approved (train).
train: ready

### 2026-12-17T17:22Z · wf105-train-2 · review → done
- Merge train wf105-train-2 (§9.1), carrying T-P6-68, T-P5-08, T-P5-14 in that order. Stacked by cherry-pick onto main c790e438f (main moved from eb43b90f8 during boarding: T-P6-71 merged by wf104-train-3). Append-only conflicts in `spec/README.md` (Change History cell, Revision) resolved by the train, both rows kept in stack order: T-P6-68 CCR-EL-329 at 1.331, T-P5-08 CCR-EL-330 renumbered to 1.332, T-P5-14 CCR-EL-332 renumbered to 1.333, Revision 1.333 (resolution folded into the picked commits, each message carrying `<id>: train wf105-train-2 resolves append-only conflict (spec/README.md)`); `check-registries`, `check-links`, `check-ccr` exit 0 (323 registered, 323 cited) after each.
- R4 on the stack top (`gen-tsir-goldens.mjs --check` 53 byte-identical → `gen-corpus-lean.mjs --check` 157 byte-identical → `pnpm ts-lean verify --gate … --digest …`: digest unchanged; `.reports/tsl/verify/report.json` byproduct restored); `tsl-census.mjs --corpus generality --check` exit 0. No regeneration commit.
- full gate: train wf105-train-2, `pnpm check` exit 0 on stack top d2f31d0d4 (load 14.15 at start, 6.74 at end): `run-check: all steps passed`; vitest 3 failed | 17171 passed (17174), the 3 being the KNOWN-FAILURE evaluate-decision.differential baseline. baseline-only: yes.
- Main moved during the gate to d8cbb541ae03fdb11d0e220d99c81ccd4265554d (plan-only: T-TRK-43 filing and claim, `.plan`/`.tasks` files only, no package or regenerated-artifact input). §9 step 3 rule: restacked cleanly onto it (code tree identical to the gated stack); re-ran `node scripts/check-plan.mjs` and `--touches-diff` per task.
- Acceptance `pnpm check` exits 0: ticked from this train's full gate. Status done.
