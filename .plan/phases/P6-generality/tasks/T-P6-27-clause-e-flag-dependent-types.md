---
id: T-P6-27
title: "Clause (e): with `noUncheckedIndexedAccess` or `exactOptionalPropertyTypes` off, every construct that reads a type the flag weakens is lowered from the model or refused at its site; retire the `a:compilerOption` assumption"
phase: P6
lane: front
status: blocked
owner: wf18-impl-T-P6-27
claimed_at: 2026-12-01T06:30:17Z
size: L
priority: critical-path
depends_on: [T-P6-25, T-P6-26]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/project.test.ts"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/fixtures/flag-dependent-types/**"
  - "packages/translate/test/flag-dependent-types.test.ts"
  - "packages/drt/test/**"
  - "fixtures/tsconfig.json"
  - "fixtures/apps/json-get-by-path.ts"
  - "fixtures/apps/simplify-policy.ts"
  - "fixtures/README.md"
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - "proof/TsLeanProofs/FieldPathShape.lean"
  - "proof/TsLeanProofs/PolicyRelationshipSignature.lean"
  - "proof/TsLeanProofs/SimplifyPolicy.lean"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-S2, TSL-C3]
adrs: [ADR-EL-006, ADR-EL-001]
evidence: []
ccr: CCR-EL-266
---

# T-P6-27 — Clause (e): flag-dependent checker types

> **Status:** `todo` · **Size:** L · **Lane:** front (+ translate) · **Priority:** critical-path (soundness: today these sites rest on a broad assumption)
> **Depends on:** [T-P6-25](T-P6-25-adr-006-types-are-an-input.md) (the amended ADR text), [T-P6-26](T-P6-26-per-flag-strict-gate.md) (the per-flag gate; both edit `project.ts`)
> **Filed by:** wf17-plan-H14 (H-14 plan change 4). **Scheduled before any census re-measurement and before any D-13 library is scored** (T-P6-29 and T-P6-03a/b/c depend on it).
> **Unblocks:** [T-P6-29](T-P6-29-census-controls-and-type-input.md), [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-03c](T-P6-03c-generality-proofs-c.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

With `noUncheckedIndexedAccess` off, no lowering takes the checker's type of an index read (`a[i]`, `o[k]` through an index signature) as evidence; with `exactOptionalPropertyTypes` off, no lowering takes the checker's presence/`undefined` distinction of an optional property as evidence. Each such construct is lowered from the model's own semantics (option-typed per EL-COMP-014) or refused at its site with a located code. With a flag on, behaviour is unchanged. `compilerOptionAssumptions` and the `a:compilerOption` assumption are gone.

## Why

H-14 clause (e) (ADR-EL-006 amendment, T-P6-25). Today `packages/front/src/project.ts:175-193` records `a:compilerOption:<flag>` when either flag is off, so every claim on such a project silently rests on one broad assumption the ADR's own rejected alternative says must not stand in for runtime cases. zod and @formkit/tempo run with both flags off under D-13 (87 and 24 `tsc` errors with them on), so this decides what their declarations mean.

## Read first

- [ADR-EL-006](../../../../spec/decisions/006-type-valid-input-only.md) amendment clause (e) (T-P6-25)
- `packages/front/src/project.ts:175-193`; `packages/tsir/src/schema.ts:104-105` (the `compilerOption` kind)
- spec 014 §3 (`a[i]` out of range is `none`; the element-option rule, CCR-EL-224); `packages/front/src/lower/expr.ts` (element and property reads)
- spec 007 §6 (R-Exact) for the key-presence observations; spec 005 §8 (TSIR version policy) before removing a schema literal

## Deliverables

- an inventory, in the handoff, of every lowering that reads a checker type weakened by either flag: index reads and index-signature reads (`noUncheckedIndexedAccess`); `in`, `Object.hasOwn`, `Object.keys`/`values`/`entries`, spread, `Partial`, optional-field reads compared to `undefined` (`exactOptionalPropertyTypes`)
- for each, with the flag off: the model lowering (index reads are option-typed; a read whose checker type omits `undefined` and whose use needs the element is refused) or a located refusal with a new registered code (allocated in the front block, spec 008 rows); with the flag on: unchanged
- `compilerOptionAssumptions` deleted; the `compilerOption` assumption kind removed from emission (and from the schema literal if the TSIR version policy allows: decide and record; spec 005 and 013 updated to match)
- the test matrix, DRT tests, regenerated artifacts, census delta (below)

## Instructions

1. Inventory first, as a table in the handoff: construct, the file/function that lowers it, which flag, and the chosen treatment.
2. Index reads: under `noUncheckedIndexedAccess` off the checker gives `T` where JavaScript may yield `undefined`. Lower the read option-typed exactly as with the flag on when the use tolerates `none` (spec 014), otherwise refuse at the site. Do not add an in-range obligation construct here (H-14: a later ADR-EL-001 construct).
3. Optional properties: under `exactOptionalPropertyTypes` off an optional field may be present with value `undefined`. Refuse a key-presence observation on an optional field at its site; a value read (`o.f === undefined`) keeps its meaning and stays as today.
4. Delete `compilerOptionAssumptions` and its call; update `packages/front/test/project.test.ts` (the `a:compilerOption` expectations at lines 86-87 and 121-122) to the new behaviour.
5. Regenerate in order TSIR goldens → Lean corpus → digest (§8 R3) and re-pin `.reports/tsl/drt/pr.json` if corpus TSIR changed; compare the digest's claims part and justify every change.
6. Report the census delta on the P2/P4 corpora (qadi, `fixtures/apps`) and the generality corpus before merge; proofs that cited the assumption are re-checked (none is expected: the committed corpus config has both flags on).
7. **Owner decision (2026-12-01, option A; supersedes the premise of step 6).** `fixtures/tsconfig.json` had neither flag on, so clause (e) refused 6 corpus declarations and 103 theorems in 4 `proof/TsLeanProofs` modules. The corpus turns **both flags on**: set `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` in `fixtures/tsconfig.json`, fix the 4 `tsc` errors in `fixtures/apps/json-get-by-path.ts` and `fixtures/apps/simplify-policy.ts` with the smallest source change, and add a `fixtures/README.md` provenance row stating how each fixture now deviates from qadi (like T-P0-32's row). `check-fixture-types.mjs` stays at an empty baseline. Regenerate (R3); the 4 proof modules must build again with every theorem kept (touch a proof only where the regenerated Lean moved a name or a shape, and list each edit). Clause (e) is exercised by the construct × flag matrix and by the flags-off generality libraries (zod, tempo). The DRT pin `.reports/tsl/drt/pr.json` is held by in-flight T-P2-26: if corpus TSIR still moves after the fixture fix, re-pin it only after T-P2-26 merges (§6.3 amendment then).

## Acceptance criteria

- [ ] a test matrix construct × flag on/off: every inventoried construct has a flag-off test (lowered from the model, or refused with its registered code) and a flag-on test (unchanged) — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [ ] DRT agreement with Node on out-of-range index reads and on explicitly-`undefined` optional fields, flag off — the test file named in the handoff → exit 0
- [ ] `grep -rn "compilerOption" packages/front/src` → no hit; no `a:compilerOption` id appears in any committed TSIR, report or digest
- [ ] regenerated artifacts are fresh: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` (check-step 72), `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` (check-steps 74, 77), the digest (`packages/cli/test/verify.test.ts`), check-step 80 for the DRT pin → all pass
- [ ] the census delta on qadi, `fixtures/apps` and generality is in the handoff; check-step `71-census-freshness` run alone → pass
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- P2/P4 numbers may drop where a project has a flag off: that is the point; list every moved declaration.
- Removing a literal from the TSIR schema is a version question (spec 005 §8); a consumer that reads an older document must still reject or accept it as the policy says.
- The diff touches `packages/tsir/src/schema.ts` if the literal goes: §7 exception (a) applies (the implementer runs the full check once).
- `packages/front/src/lower/expr.ts` is in T-P0-51's `touches` while that task is in flight: claim only when it is not (§3.4).

## Out of scope

- An in-range obligation construct that recovers index reads (a later ADR-EL-001 construct)
- The strict-family gate (T-P6-26), `allowJs` and the `any` origin (T-P6-04)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T06:55Z · wf18-impl-T-P6-27 · in-progress → blocked
- Did: clause (e) in the front-end (`packages/front/src/lower/context.ts` `flagEvidence`; `lower/expr.ts` `uncheckedIndexReadType`/`useTakesAbsent`, `keyPresenceRefusal`, the `checkMergeSource` refusal; `diagnostics.ts` `TSL-E246`); `compilerOptionAssumptions` and `LoadedProject.assumptions` deleted from `project.ts`; spec EL-COMP-008 1.56 (row `TSL-E246`), EL-COMP-013 1.14, spec/README 1.262 (CCR-EL-266); test matrix `packages/front/test/flag-dependent-types.test.ts`; `project.test.ts` updated; TSIR goldens and Lean corpus regenerated. Commits ca3ceb3d, d305a7c7.
- Inventory (construct · lowering site · flag · treatment, flag off; flag on: unchanged, the clause is not consulted):
  - `a[i]`, `s[i]` (array / string index read) · `lower/expr.ts` `lowerElementAccess` · nUIA · option-typed (the flag-on TSIR, byte-identical) when the use takes `undefined`: left of `??`, operand of `===`/`!==`, operand of `!` (nonNull assumption as with the flag on), contextual type `T | undefined` (return, argument, optional field); otherwise `TSL-E246` at the read, including the initializer of a declaration and an assignment value (the checker narrows the variable to the weakened element type there: `const y: number | undefined = xs[i]; return y` returned `y` at `number`); unchanged when the checker type already admits `undefined` (element `T | undefined`, optional-chain receiver), for a tuple member, and for a deferred type refusal.
  - element places `xs[i] = v`, `xs[i] += 1` · `lower/stmt.ts` `placeOf` · nUIA · unchanged: refused `TSL-E314`/`TSL-E215` under both flags, so the read is never emitted.
  - array destructuring `const [a] = xs` · stmt · nUIA · unchanged: `TSL-E230` under both flags.
  - index-signature reads `o[k]`, `o.k` on `Record<string, V>` / `{ [k: string]: V }` · `types.ts` · nUIA · unchanged: the type is refused `TSL-E104`/`TSL-E106` under both flags.
  - `in` · `lowerBinary` · eOPT · unchanged: `TSL-E201` under both flags. `for…in`: `TSL-E233`.
  - `Object.keys`/`values`/`entries`/`hasOwn`/`getOwnPropertyNames`/`getOwnPropertyDescriptor(s)`/`assign`, `.hasOwnProperty`/`.propertyIsEnumerable` · `lowerCall` (opaque `extCall`) · eOPT · `TSL-E246` at the call when an observed operand's type declares an optional property (any union member); a type without one is unchanged.
  - object spread merged over earlier sources (`spreadMerge`) · `checkMergeSource` · eOPT · `TSL-E246` for a source with an optional key (after the flag-independent `TSL-E216` for `k?: T | undefined`).
  - `{ ...p, b: 1 }` (`spreadUpdate`), `Partial<P>` value reads, `o.f === undefined`, `o.f ?? d` · eOPT · unchanged: value reads keep their meaning, and the DRT comparator already equates an absent optional field with one holding `undefined` (EL-COMP-009, `packages/drt/src/compare.ts`).
  - schema literal `compilerOption` · `packages/tsir/src/schema.ts` · kept: removing a kind is `tsir/1` (EL-COMP-005 §8); no producer emits it; touches narrowed at claim to drop schema.ts/spec 005 (commit 83bee742 on main).
- Acceptance:
  - `npx vitest run packages/front/test/flag-dependent-types.test.ts packages/front/test/project.test.ts` → exit 0, 49 passed
  - DRT agreement test: NOT DONE (blocked, see below; the home is the existing spawning `packages/translate/test/index-semantics.test.ts`, whose `unchecked/` rows assert today's narrowing and must be rewritten; `vitest.config.ts` is T-P6-28's, so no new spawning file)
  - `grep -rn "compilerOption" packages/front/src` → hits only the tsconfig key `compilerOptions` (specs.ts:663, specs.ts:792, lower/module.ts:169,176,334); the criterion cannot be met as written. `grep -rnw compilerOption packages/front/src` → exit 1, no hit. No committed TSIR, report or digest carried `a:compilerOption` before or after (the assumption lived only on `LoadedProject`).
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` and `scripts/gen-corpus-lean.mjs` → exit 0, regenerated and committed; digest, check-step 80: not run (blocked)
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 196 links OK; 258 registered, 258 cited)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (5 warnings: append-only/regenerated overlaps)
  - `npx vitest run packages/front` → exit 1: 7 failed / 7224 passed, all in files outside touches (below)
  - `pnpm check` → deferred to §9 step 5 (never reached: blocked)
- Tree: 5ba4ae3e269fe5e6876baff45465d1e0eec45c4d; base 83bee742
- Baseline-only: no (not run)
- Probes: implementer mutations not run (blocked before review)
- Regenerated artifacts: TSIR goldens (4 modules + manifest) and Lean corpus changed; digest not regenerated
- Flakes: none
- Evidence: `.tmp/proofs-build.log`, `.tmp/front-suite.log` in the worktree (scratch); `.tmp/flagprobe/` (tsc with both flags on)
- Deviations:
  1. Touches narrowed at claim (§3.4; claim commit 83bee742): the broad test/translate/census/DRT-pin globs overlapped in-flight T-P0-69, T-P2-26, T-P6-28, T-TRK-40, and V10 against T-TRK-29/T-FLOW-32/T-BLT-22.
  2. `===`/`!==` take an absent element whatever the other operand (`undefined` equals only `undefined` in both JavaScript and the model), wider than "compared to `undefined`".
- Open (§10, the plan is wrong; this is the block):
  - **Instruction 6's premise is false.** "the committed corpus config has both flags on": `fixtures/tsconfig.json` (the P2/P4 corpus, `CORPUS.tsconfig`) sets neither `noUncheckedIndexedAccess` nor `exactOptionalPropertyTypes`. With both on, `tsc` reports 4 errors (2 × TS2322, TS2345, TS2538 in `fixtures/apps/json-get-by-path.ts` and `fixtures/apps/simplify-policy.ts`), so by D-13's switch rule the corpus stays flags-off and clause (e) applies to it.
  - Moved corpus declarations (manifest): refused `TSL-E246` `apps/field-path-project.ts#grantsWhole` (`(tail.length === 1 ? tail[0] : "")`), `apps/field-path-shape.ts#shapeOf` (`const terminal = segments[segments.length - 1]`), `apps/policy-relationship-signature.ts#hasRelationship` and `#hasSignature` (spread merge of `depthKey`/`fieldsKey` results with optional keys), `apps/simplify-policy.ts#simplify` (`flattened[0]` returned as `Policy`); `apps/field-path-shape.ts#compareFieldPaths` `TSL-E217` (uses `shapeOf`); `groupByHead` in `field-path-project.ts` and `group-by-head.ts` `TSL-E313` → `TSL-E246`; `samePath`/`isStrictPrefix` now read `getIndex` option-typed instead of `getDM`-narrowing (sound: they were model failures out of range); the `a:realm.6.simplify.1` reliance is gone.
  - Proofs: `lake build` of `TsLeanProofs.FieldPathProject`, `.FieldPathShape`, `.PolicyRelationshipSignature`, `.SimplifyPolicy` fails (17/35/24/63 errors; those files hold 10/46/16/31 theorems); `.GroupByHead` builds. Check-step 76 would fail, and R3 blocks a merge where theorems leave PROVEN unless the acceptance names them.
  - Front tests outside touches that encode the old flag-off behaviour: `lower-panic.test.ts` (5 new contained adapter reads need fixture coverage), `ownership-corpus.test.ts` (E313-local-builder-vanishes → TSL-E246 first; `fixtures/ownership/tsconfig.json` is flags-off), `ownership-integration.test.ts` (corpus census, realm-6 count), `receiver-mutation.test.ts` (groupByHead E313 → E246), `specs.test.ts` and `spec-libcall-guard.test.ts` (`test/support/specs-fixture.ts` builds a LowerContext with `program: undefined`). Not yet run but flags-off by config: translate `index-semantics` (`unchecked/`), `flow-conversions` (`unchecked/`), `index-eval-order`; CLI fixtures `analyze-*`, `fixtures/analyze-claims`, and the many CLI tests with inline `{ strict: true }` tsconfigs; the corpus digest (`verify.test.ts`) and `.reports/tsl/drt/pr.json` (held by T-P2-26).
- Next (unblocking condition, a plan decision for the orchestrator/owner; not mine to take):
  - (A) Keep the plan's premise: turn both flags on in `fixtures/tsconfig.json` (and `fixtures/ownership`, the CLI/translate `unchecked` fixtures as appropriate) after fixing the 4 `tsc` errors in the two fixtures. qadi itself runs with both flags on, but these fixtures are qadi copies, and a fixture deviation needs its own provenance/gate (fixtures/README). The corpus TSIR still changes (index reads become option-typed by the checker), so the FieldPathShape proofs still need review; or
  - (B) Accept clause (e) on the flags-off corpus: amend T-P6-27 (or file follow-ups it depends on) to name the theorem losses in its acceptance and add `proof/TsLeanProofs/{FieldPathProject,FieldPathShape,PolicyRelationshipSignature,SimplifyPolicy}.lean`, the front/translate/CLI tests listed above, `test/support/specs-fixture.ts`, the digest and the DRT pin to touches (the DRT pin after T-P2-26 lands).
  - Either way the acceptance line `grep -rn "compilerOption" packages/front/src → no hit` should read `grep -rnw compilerOption`.
  - The branch `tsl/T-P6-27-clause-e-flag-types` holds the finished mechanism; resume from it once the decision is made.
