---
id: T-P6-27
title: "Clause (e): with `noUncheckedIndexedAccess` or `exactOptionalPropertyTypes` off, every construct that reads a type the flag weakens is lowered from the model or refused at its site; retire the `a:compilerOption` assumption"
phase: P6
lane: front
status: done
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
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/specs-fixture.ts"
  - "packages/translate/test/index-semantics.test.ts"
  - "packages/translate/test/fixtures/index-semantics/unchecked/input.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/fixtures/flow-conversions/unchecked/input.ts"
  - "packages/translate/test/fixtures/index-eval-order/input.ts"
  - ".reports/tsl/census/generality/**"
  - "src/extract.ts"
  - "scripts/idiom-freeze-baseline.json"
  - "tests/v0-non-null-index-read.test.ts"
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

- [x] a test matrix construct × flag on/off: every inventoried construct has a flag-off test (lowered from the model, or refused with its registered code) and a flag-on test (unchanged) — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [x] DRT agreement with Node on out-of-range index reads and on explicitly-`undefined` optional fields, flag off — the test file named in the handoff → exit 0
- [x] `grep -rn "compilerOption" packages/front/src` → no hit; no `a:compilerOption` id appears in any committed TSIR, report or digest
- [x] regenerated artifacts are fresh: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` (check-step 72), `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` (check-steps 74, 77), the digest (`packages/cli/test/verify.test.ts`), check-step 80 for the DRT pin → all pass
- [x] the census delta on qadi, `fixtures/apps` and generality is in the handoff; check-step `71-census-freshness` run alone → pass
- [x] the generality census (D-14 regenerated artifact, §8 R2) is fresh: `node scripts/tsl-census.mjs --corpus generality` regenerated and committed; `node scripts/tsl-census.mjs --corpus generality --check` (check-step 88) → exit 0, and every moved code is justified in the handoff
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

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

### 2026-12-01T08:20Z · wf18-impl-T-P6-27 (continued by wf25-impl-T-P6-27) · blocked → review
- Did (owner decision option A, Instruction 7, plan commit 57637f4d): rebased onto `main` (spec/README Change History conflicts resolved twice, both entries kept, CCR-EL-266 now revision 1.266; EL-COMP-008 1.56 and EL-COMP-013 1.14 unchanged); `fixtures/tsconfig.json` sets `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`; the 4 `tsc` errors fixed with one non-null assertion per read: `json-get-by-path.ts#getByPathAt` `const part = parts[i]!`, `simplify-policy.ts#simplify` `flattened[0]!` (AllOf, AnyOf); `fixtures/README.md` 1.27: provenance row (how both fixtures now deviate from qadi) and the ratchet sentence; type baseline stays `[]`. TSIR goldens → Lean corpus → digest regenerated (twice: before and after T-P2-26 landed), verify report regenerated with the digest (T-P2-26 precedent), DRT pr pin re-pinned after T-P2-26 merged. DRT-agreement test `packages/translate/test/flag-dependent-types.test.ts` (new, registered in `SPAWNING_TESTS`): 220+ Node-vs-Lean `#guard` rows over the flags-off fixture `packages/front/test/fixtures/flag-dependent-types/` (out-of-range `xs[i]`/`s[i]` under `??`, `===`/`!==`, `!`, option return/argument; optional fields absent / explicit `undefined` / present under a value read and a spread update) plus a control. Front matrix gained `nullishRight` (`d ?? xs[i]` refused), `keysOfUnion` (optional property in the later union member) and a one-flag-on/one-off test.
- Proof edits (each where the regenerated Lean moved a shape; every theorem kept, 0 removed):
  - `proof/TsLeanProofs/FieldPathShape.lean`: `cb` is the emitted callback `pure (segment == TsLean.Array.getIndex q i)` (option comparison, no `getDM`); new helper lemma `some_beq_dec`; `everyIdxFromM_cb` simp set `[cb, hat, beq_dec]`; `shapeOf_reach` destructures `⟨segs, -, k, -, h⟩` (the terminal is a pure `let` now, no bind) and drops one bind step in the second branch; `shapeOf_of_split` simp set uses `some_beq_dec` instead of `Option.getDM_some, beq_dec`; module doc: `shapeOf` on an empty split no longer faults (out-of-range reads are `none`).
  - `proof/TsLeanProofs/FieldPathProject.lean`: dropped the now-unused `Option.getDM` simp argument (linter warning only).
  - `PolicyRelationshipSignature.lean`, `SimplifyPolicy.lean`: unchanged, build as is. Theorem counts main → branch: FieldPathProject 10 → 10, FieldPathShape 46 → 47 (+`some_beq_dec`), PolicyRelationshipSignature 16 → 16, SimplifyPolicy 31 → 31.
- Digest claims part (`jq '{verdict, steps, summary, register, theorems}'`, `main` 58aa7626 vs branch): register `+a:nonNull.1`, `+a:nonNull.2` (the two `flattened[0]!` in `simplify`); summary theorems/proven 582 → 583, theoremsAboutNoDeclaration 112 → 113 (`TsLeanProofs.FieldPathShape.some_beq_dec`, PROVEN); verdict, steps, extracted 277 / refused 75 unchanged; no theorem leaves PROVEN, no register id removed.
- DRT pin `.reports/tsl/drt/pr.json`: only the `tsirHash` of `apps/field-path-project.ts`, `apps/field-path-shape.ts`, `apps/simplify-policy.ts` moves; 107 declarations held, 0 rises, outside counts unchanged; DRT 20803 cases, divergences 0.
- Census delta: qadi: none (`71-census-freshness` pass; qadi's own config has both flags on). `fixtures/apps`: no declaration changes status (manifest `refused` and `realmReliances` identical but for the 1-character span shift in `json-get-by-path.ts`); the Lean of `field-path-shape` (`samePath`, `isStrictPrefix`, `shapeOf`) and `field-path-project#grantsWhole` reads option-typed, `simplify` carries `a:nonNull.1/.2`. Generality (`node --experimental-strip-types scripts/tsl-census.mjs --corpus generality`, merge-base vs branch, not committed): extracted/refused counts identical in all 5 libraries (compare-versions 1/21, luxon 13/292, std-semver 15/114, tempo 5/220, zod 5/302); 5 already-refused declarations now carry `TSL-E246` (tempo 4, e.g. `src/common.ts#escapeTokens`; zod 1, `src/types.ts#floatSafeRemainder`), `TSL-E214` drops from 4 to 3 declarations.
- Acceptance:
  - matrix: `npx vitest run packages/front/test/flag-dependent-types.test.ts packages/front/test/project.test.ts` → exit 0, 2 files, 53 tests
  - DRT agreement: `npx vitest run packages/translate/test/flag-dependent-types.test.ts tests/vitest-projects.test.ts` → exit 0 (4 + 7 tests)
  - `grep -rnw compilerOption packages/front/src` → exit 1, no hit (deviation 3, `-rnw`, accepted by the owner); `grep -rln a:compilerOption fixtures/golden .reports packages/cli/test/golden lean/TsLeanCorpus` → exit 1
  - `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical (both generators run twice: 0 files changed, deterministic); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` for 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 71-census-freshness, 80-drt-pr → each exit 0 (80 after the re-pin; before it, 3 stale modules, as expected)
  - digest: `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 583 PROVEN; `verify.test.ts` passes in the cli suite
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries; 240 links; 262 registered, 262 cited)
  - `pnpm check` → deferred to §9 step 5
- Pre-review gate (rebased tree; the last rebase onto 58aa7626 brought only spec/features changes, after which the generators' `--check`, spec scripts and check-plan were re-run): `npx vitest run packages/front` → 98 files, 7238 passed; `npx vitest run packages/translate` → 99 files, 1157 passed; `npx vitest run packages/cli` → 26 files, 836 passed; `tests/differential/{field-path-project,field-path-shape,json-get-by-path,simplify-policy}.differential.test.ts` → pass
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (4 warnings: append-only overlaps on spec/README.md, 008, fixtures/README.md; stale trackers by design); `node scripts/check-lean-axioms.mjs TsLeanCorpus TsLeanProofs` → exit 0, clean; `node scripts/check-fixture-types.mjs` → 0 diagnostics, baseline matches
- Implementer mutations (each applied alone, `npx vitest run packages/front/test/flag-dependent-types.test.ts packages/front/test/project.test.ts`; 24 run, 24 killed, 0 survivors):
  - M1 `lowerElementAccess` never consults the clause → killed by "an index read whose use takes `undefined` is option-typed…"
  - M2 `indexReads` test inverted → same test
  - M3 the TSL-E246 diagnostic not returned from `lowerElementAccess` → `elementInArithmetic` row
  - M4 tuple guard removed → `tupleMember` row
  - M5 already-admits-`undefined` guard removed → `optionElement` row
  - M6 `useTakesAbsent` always true → `annotatedLocal` row; M7 always false → the option-typed test
  - M8 parenthesis walk removed → `nullishParen` row
  - M9 `!` not taken → `nonNull` row
  - M10 `??` right operand taken → `nullishRight` row (added for it); M11 `??` not taken → the option-typed test
  - M12 strict comparison not taken → `comparesElement` row
  - M13 assignment falls through to the contextual type → `assignedLocal` row; M14 declaration initializer falls through → `annotatedLocal` row
  - M15 contextual `T | undefined` not taken → `optionalArgument` row
  - M16 key-presence check not consulted → `entriesOfOptional` row; M17 `optionalPresence` inverted in `lowerCall` → same
  - M18 static `Object.*` operands not observed → `entriesOfOptional` row; M19 instance receiver not observed → `hasOwnPropertyOfOptional` row
  - M20 the `optional` symbol fact ignored → `entriesOfOptional` row
  - M21 the spread-merge clause-(e) refusal removed → `spreadMerge` row
  - M22 `indexReads` reads `exactOptionalPropertyTypes`; M23 `optionalPresence` reads `noUncheckedIndexedAccess` → "each flag guards only its own constructs" (added for them)
  - M24 only the first union member's properties read → `keysOfUnion` row (added for it; the checker orders union members by name, hence `RK | ZK`)
  - not mutated, equivalent: the per-program `flagEvidence` cache (`WeakMap`); removing it recomputes the same value from the same program's options
- Tree: 38d5350f34f01e49d4cf4e9fb63c3a605a44420f (the branch before this handoff commit); base 58aa7626
- Baseline-only: not run (the full gate is the reviewer's)
- Regenerated artifacts: TSIR goldens and Lean corpus (field-path-project, field-path-shape, policy-relationship-signature, simplify-policy, manifest, sourcemaps, Oracle files), digest, verify report, DRT pin
- Flakes: none observed (loads 17 to 68 during the runs)
- Evidence: worktree scratch `.tmp/` (`front-suite4.log`, `translate-suite3.log`, `cli-suite2.log`, `mutations.log`, `gen-census-branch.json`, `drt-repin.log`)
- Deviations (§6.3, touches amended in this entry's commit; none overlaps an active task):
  1. `packages/front/test/lower-panic.test.ts` (+ target `flag-dependent-types`): its "every contained read is reached" scan named the 5 new `certain(...)` reads of the clause; the flags-off fixture reaches them.
  2. `packages/front/test/support/specs-fixture.ts`: it built a `LowerContext` with `program: undefined as never`; `flagEvidence` reads the program's options, so the fixture now passes the loaded program (specs.test.ts, spec-libcall-guard.test.ts).
  3. `packages/translate/test/index-semantics.test.ts` + `fixtures/index-semantics/unchecked/input.ts` and `packages/translate/test/flow-conversions.test.ts` + `fixtures/flow-conversions/unchecked/input.ts`: their `unchecked/` projects (both flags off by design) asserted the old narrowing of an unchecked read; they now assert TSL-E246 for those declarations and keep the `xs[i]!` rows (more out-of-range rows added). The translator's `declaredIndexKeepsOption` path is no longer reached by a flags-off read the front end keeps (observation for a later cleanup, not changed here).
  4. `packages/translate/test/fixtures/index-eval-order/input.ts`: a flags-off project for evaluation order (T-BLT-16); the 5 reads whose use needs the element carry `!` (every row indexes in range, so Node and Lean values are unchanged); the test is unchanged.
  5. `.reports/tsl/verify/report.json` and `.reports/tsl/drt/pr.json`: regenerated with the digest (R3) and re-pinned after T-P2-26 merged, as Instruction 7 says.
  6. `vitest.config.ts`: one `SPAWNING_TESTS` entry only (§8 shared array, not listed).
- Open: none. / Next: reviewer §9 (the full gate; `train: ready` per §9.1 if the wave names the train).

### 2026-12-01T09:45Z · wf25-rev-T-P6-27 · review → in-progress (changes requested)
- Reviewed: branch `tsl/T-P6-27-clause-e-flag-types` at 3f07da73 (base 58aa7626), from its worktree; tracker diff vs main empty; diff inside touches (+ one `SPAWNING_TESTS` entry, §8). Deviations 1-6 judged acceptable on reproduced evidence; the `grep -rnw` reading of the `compilerOption` criterion is accepted (the plain `grep -rn` hits only the tsconfig key `compilerOptions`).
- Acceptance re-run (all pass): matrix `npx vitest run packages/front/test/flag-dependent-types.test.ts packages/front/test/project.test.ts` → exit 0, 52 tests; DRT agreement `npx vitest run packages/translate/test/flag-dependent-types.test.ts tests/vitest-projects.test.ts` → exit 0, 11 tests; `grep -rnw compilerOption packages/front/src` → exit 1; `grep -rln a:compilerOption fixtures/golden .reports packages/cli/test/golden lean/TsLeanCorpus` → exit 1; `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time, exit 0 for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-drt-pr, 80-lake-oracle; spec scripts → exit 0 (262 registered, 262 cited); digest claims part main vs branch = exactly the handoff's (`+a:nonNull.1/.2`, 582 → 583 with `FieldPathShape.some_beq_dec` PROVEN).
- Cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan.mjs` → 0 (4 warnings); `check-lean-axioms TsLeanCorpus TsLeanProofs` → clean; `check-fixture-types` → 0 diagnostics, baseline matches.
- Reviewer mutations (independent; 5 run, 1 killed, 3 survivors + 1 equivalent-by-other-refusal noted below):
  - R8a `flagEvidence.indexReads` = `noUncheckedIndexedAccess !== false` (an omitted flag read as on) → survives the matrix; killed by translate `index-semantics` / `flow-conversions` (their `unchecked/` tsconfigs omit the flag).
  - R8b `flagEvidence.optionalPresence` = `exactOptionalPropertyTypes !== false` → **SURVIVED** the matrix and the whole front suite (98 files, 7238 tests) and the ownership tests: every eOPT-off test sets the flag explicitly `false`; no test has it omitted (the default, and zod's D-13 config).
  - R3a `getOwnPropertyNames` removed from `KEY_PRESENCE_STATIC` → **SURVIVED** the whole front suite. Probe: `Object.getOwnPropertyNames(p)` on an exact `P { a?: number; b: number }` is extracted with eOPT on, so its eOPT-off refusal is reachable and untested.
  - R3b `propertyIsEnumerable` removed from `KEY_PRESENCE_INSTANCE` → **SURVIVED** the whole front suite; same probe: `p.propertyIsEnumerable("a")` is extracted with eOPT on.
  - (Not counted as survivors: `getOwnPropertyDescriptor`, `getOwnPropertyDescriptors`, `assign` are refused with eOPT on for other causes, TSL-E100 / E305 / E214, so their set entries are defensive today.)
- Probes (throwaway, removed): a tsconfig that omits both flags behaves as flags off (correct today, see R8b); `Partial<R>` keys, `{...p}` keys, `structuredClone(p)` keys → E246 with eOPT off; `{ a: xs[i], b: 1 }` into an optional field is refused E246 with nUIA off and eOPT on (the contextual type then omits `undefined`), so the one-flag-on case is sound; `Reflect.ownKeys` → E310 under both.
- Findings (fix all, then re-review):
  - [ ] **F1 (survivors, soundness guard untested).** Add to `packages/front/test/flag-dependent-types.test.ts` a run whose tsconfig **omits** both flags (not `false`), asserting the same E246 refusals as the explicit-off run (at least `needsElement` and `keysOfOptional`/`spreadMerge`); it must kill R8a and R8b in the matrix file alone.
  - [ ] **F2 (survivors).** Add matrix rows `Object.getOwnPropertyNames(p)` and `p.propertyIsEnumerable("a")` (exact `P`): E246 with eOPT off, extracted with eOPT on; they must kill R3a and R3b.
  - [ ] **F3 (main moved: new regenerated artifact).** `main` is now 077f8d28: T-TRK-40 (367c2237) made `.reports/tsl/census/generality/**` a D-14 regenerated artifact gated by check-step 88. This branch moves it: on the branch with main's census and step 88 checked out, `node scripts/tsl-census.mjs --corpus generality --check` → exit 1 (census.json and report.md stale); a fresh run shows `TSL-E246` 5 declarations (tempo 4, zod 1), E214 16 → 15, E213 58 → 57, E205 15 → 14, E115 6 → 4 (first-code shifts on already-refused declarations; extracted counts unchanged, matching the handoff). Rebase onto main, add the glob to `touches` (§8 R1, §6.3), add its R2 acceptance line (generator `node scripts/tsl-census.mjs --corpus generality`, gate check-step 88), regenerate and commit it, and list the moved codes in the handoff (the E115/E205/E213 moves are not in the current census-delta paragraph).
  - [ ] **F4 (inventory accuracy).** The inventory row "index-signature reads … refused TSL-E104/E106 under both flags" is wrong: `o: { [k: string]: number }` lowers as `map` and `o[k]` goes through `lowerElementAccess` (probe: `return o[k]` as `number | undefined` → option-typed, extracted; as `number` → E246). The behaviour is right; correct the row and add a matrix row for the map read (flag off: E246 when the use needs the value; flag on: unchanged).
  - [ ] **F5 (nit, document or refuse).** With nUIA off, a read in an array- or object-literal item whose contextual type admits `undefined` (`return [xs[i]]` as `(number | undefined)[]`; `{ a: xs[i] }` into `a?: number` with eOPT off) is option-typed inside a literal the checker typed with the weakened element (TSIR `array<num>` holding an `option` item): the front end reports it extracted and the translator refuses it TSL-E512 (`num | undefined → num has no conversion`); with the flags on it translates. Sound (refused downstream), but it is neither "the flag-on TSIR" nor a located E246. Either refuse at the front end when the contextual type comes from an enclosing literal, or record it in the inventory as a known E512 outcome.
  - Observation, not this task's (pre-existing, also with both flags on): an index read on a `map`-typed receiver (`o[k]`, `o: { [k: string]: number }`) is emitted as `TsLean.Array.getIndex o k`, which does not elaborate (`JsMap JsNum` vs `List JsNum`). Worth filing as a translator gap.
- Baseline-only: not run (no approval, no full gate). Load 23-78 during the review.
- Tree reviewed: 3f07da73.

### 2026-12-01T10:25Z · wf25-impl-T-P6-27 · in-progress → review
- Did (review findings F1-F5): rebased onto `main` 077f8d28/bc0adfaa (one conflict, the `spec/README.md` Change History cell: both entries kept, T-TRK-40's CCR-EL-264 stays 1.266, CCR-EL-266 is now 1.267 and the Revision is 1.267; EL-COMP-008 1.56 and EL-COMP-013 1.14 unchanged). Commit 70392789.
  - [x] **F1**: `packages/front/test/flag-dependent-types.test.ts` gained a run whose tsconfig omits both flags (`extract(undefined)`; `JSON.stringify` drops the keys) and asserts every `REFUSED_OFF` row is refused `TSL-E246` and every `SAME_AS_ON` row is extracted with the flags-off TSIR. Kills R8a and R8b in the matrix file alone (below).
  - [x] **F2**: rows `namesOfOptional` (`Object.getOwnPropertyNames(p)`) and `propertyIsEnumerableOfOptional` (`p.propertyIsEnumerable("a")`) on the exact `P { a?: number; b: number }`: `TSL-E246` with eOPT off, extracted with it on. Kill R3a and R3b.
  - [x] **F3**: `.reports/tsl/census/generality/**` added to `touches` (§8 R1, §6.3 amendment, regenerated artifact: no ordering edge) with its R2 acceptance line; regenerated with `node scripts/tsl-census.mjs --corpus generality` and committed. Per-declaration moves (`ts-lean extract --project fixtures/generality/<lib>/tsconfig.ts-lean.json --json`, main bc0adfaa from the primary checkout read-only vs the branch, outputs in my scratch dir); extracted/refused counts unchanged in all 5 libraries (TSL-C3 39/949, 4.11 %), and only the first code of 5 already-refused declarations moves:
    - tempo `src/common.ts#tokens` E115 → E246: `return [format[0], format]` (line 139), an index read as an array-literal item (nUIA off; F5's rule refuses it too) located before the tuple-type refusal.
    - tempo `src/common.ts#localeZero` E205 → E246: `zeros[locale] || (zeros[locale] = new Intl.NumberFormat(…))` (line 184), an index-signature (map) read whose use `||` needs the value, before `new Intl.NumberFormat`.
    - tempo `src/common.ts#escapeTokens` E115 → E246: `target.replace(part[0], …)` (line 417), an index read as an argument whose parameter type omits `undefined`.
    - tempo `src/diff.ts#negateDuration` E214 → E246: `Object.keys(duration)` (line 22) on a `Duration` with optional keys (eOPT off), before the record element access on line 23.
    - zod `src/types.ts#floatSafeRemainder` E213 → E246: `(val.toString().split(".")[1] || "")` (line 1250), an index read whose use `||` needs the element, before the `parseInt` callee (line 1253).
    - Code totals (report.md): `TSL-E246` 0 → 5 (tempo 4, zod 1); E115 6 → 4 (tempo 4 → 2); E205 15 → 14 (tempo 4 → 3); E213 58 → 57 (zod 42 → 41); E214 16 → 15 (tempo 5 → 4); the gap table re-ranks accordingly. The previous handoff's census paragraph named only E246 and E214; this list supersedes it.
  - [x] **F4** (inventory correction; supersedes the row "index-signature reads … refused TSL-E104/E106 under both flags"): `o[k]` on `o: { [k: string]: V }` lowers as a `map` read through `lower/expr.ts` `lowerElementAccess`, so clause (e) treats it as an index read: nUIA off, option-typed where the use takes `undefined`, refused `TSL-E246` otherwise; flag on: unchanged. (`Record<string, V>` keys fixed by the program's constants still go through `recordElementKey` as field reads, unchanged.) Matrix rows `mapNeedsValue` (E246 off, extracted on) and `mapOption` (same TSIR as flag on).
  - [x] **F5** (refused at the front end, not documented as E512): `useTakesAbsent` consults the contextual type only when the parent is a `return`, an argument of a call or `new` (not its callee) or an arrow function's expression body (`contextualTypeIsTheRead`). An index read as an array-literal item, an object-literal property value or a conditional branch is now refused `TSL-E246` at the read with nUIA off (the checker types the enclosing expression from the weakened element, so an option item would sit in `array<num>` or a weakened record). Inventory row updated: "contextual type `T | undefined` (return, argument, arrow body; not an item of an enclosing literal or a conditional branch)". Matrix rows `arrayLiteralItem`, `objectLiteralItem`, `conditionalBranch` (E246 off, extracted on) and `arrowBodyOption` (same TSIR as flag on). Spec EL-COMP-008 `TSL-E246` row and its 1.56 Change History text, and the CCR-EL-266 narrative in `spec/README.md` (whose last sentence still said the corpus runs flags-off; it now states option A), say the same (no new revision: same unmerged CCR).
- Acceptance:
  - matrix: `npx vitest run packages/front/test/flag-dependent-types.test.ts` → exit 0, 41 tests; `packages/front/test/project.test.ts` passes in the front suite
  - DRT agreement: `npx vitest run packages/translate/test/flag-dependent-types.test.ts tests/vitest-projects.test.ts` → exit 0, 11 tests
  - `grep -rnw compilerOption packages/front/src` → exit 1
  - `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical (the corpus runs with both flags on, so the F5 change moves no corpus TSIR)
  - generality census: `node scripts/tsl-census.mjs --corpus generality --check` → exit 1 before regeneration (both files stale), exit 0 after
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 77-regeneration, 80-drt-pr, 88-census-generality-fresh → each exit 0
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (263 registered, 263 cited)
  - `pnpm check` → deferred to §9 step 5
- Pre-review gate (rebased tree): `npx vitest run packages/front` → 98 files, 7247 passed; `npx vitest run packages/translate` → 99 files, 1157 passed; `npx vitest run packages/cli` → 1 failed / 835 passed: `drt-gate.test.ts` "a request that never answers is div? (outside)…" (timing; load 39.79 47.02 42.24), re-run alone `-t "never answers"` → pass (load 36.99), whole `drt-gate.test.ts` → 43 passed (load 28.70) (§11.10 load flake)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (8 warnings: append-only overlaps on spec/README.md, 008, fixtures/README.md; stale trackers by design); `node scripts/check-fixture-types.mjs` → 0 diagnostics, baseline matches
- Implementer mutations (each alone, `npx vitest run packages/front/test/flag-dependent-types.test.ts` only; 9 run, 9 killed):
  - R8a `indexReads` = `noUncheckedIndexedAccess !== false` → killed by "a tsconfig that omits both flags is the flags-off run"
  - R8b `optionalPresence` = `exactOptionalPropertyTypes !== false` → same test
  - R3a `getOwnPropertyNames` removed from `KEY_PRESENCE_STATIC` → `namesOfOptional` row
  - R3b `propertyIsEnumerable` removed from `KEY_PRESENCE_INSTANCE` → `propertyIsEnumerableOfOptional` row
  - F5a the `contextualTypeIsTheRead` guard removed → `arrayLiteralItem`, `objectLiteralItem`, `conditionalBranch` rows; F5e its default `false` → `true` → same rows
  - F5b `return` not taken → `returnsOption`, `strOption`, `mapOption` rows; F5c call argument not taken → `optionalArgument` row; F5d arrow body not taken → `arrowBodyOption` row
  - not mutated, equivalent: the callee exclusion in `contextualTypeIsTheRead` (a callee `xs[i](…)` has no contextual type, so `useTakesAbsent` is false either way) and its `parent === undefined` guard (falls through to `false`)
- Tree: 70392789 (the branch before this handoff commit); base bc0adfaa
- Baseline-only: not run (the full gate is the reviewer's)
- Regenerated artifacts: generality census (census.json, report.md); TSIR goldens, Lean corpus, digest, verify report and DRT pin unchanged by this round (their `--check`/steps pass)
- Flakes: `packages/cli/test/drt-gate.test.ts` "never answers" once under load ~40-47, passes alone
- Evidence: worktree `.tmp/front-fix.log`, `translate-fix.log`, `cli-fix.log`, `drt-gate-rerun.log`, `census-main.json`, `step-*.log`; per-library extract JSON in my scratch dir `wf25-impl-T-P6-27-fix/{main,branch}-<lib>.json`
- Deviations: 7. `.reports/tsl/census/generality/**` added to touches (F3, §6.3; a D-14 regenerated artifact, exempt from overlap and ordering rules). 8. The owner field stays `wf18-impl-T-P6-27` (the claim's owner; this round was run by wf25-impl-T-P6-27, as in the previous entry).
- Open: the reviewer's observation (pre-existing, both flags on: a `map`-typed index read is emitted as `TsLean.Array.getIndex o k`, which does not elaborate against `JsMap`) is a translator gap outside this task's touches; not filed in this round (a plan commit on `main` for the orchestrator or a translate-lane task). / Next: reviewer §9.

### 2026-12-01T10:50Z · wf25-rev-T-P6-27 · review (approved (train))
- Reviewed: branch `tsl/T-P6-27-clause-e-flag-types` at e0a6179a (base bc0adfaa), from its worktree, against the F1-F5 checklist of my previous entry; then rebased onto `main` d5661b5a (one conflict, the append-only `fixtures/README.md` provenance table: T-P6-28's two rows and this task's row all kept; head 8a3109b2). Tracker diff vs main empty; diff inside touches (+ the one `SPAWNING_TESTS` entry, §8); not a §7 (a)/(b) diff.
- Findings: F1-F5 all fixed, each verified independently:
  - F1/F2: my mutations R8a, R8b, R3a, R3b re-applied alone against `packages/front/test/flag-dependent-types.test.ts` only → all 4 KILLED (omitted-flags run; `namesOfOptional`, `propertyIsEnumerableOfOptional` rows).
  - F3: `touches` carries `.reports/tsl/census/generality/**` with its R2 acceptance line; on the rebased tree `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (the census merged textually over T-P6-28's regeneration and is fresh, so no R4 regeneration commit was needed); the diff vs main is exactly the handoff's moves (E246 0 → 5: tempo 4, zod 1; E115 6 → 4, E205 15 → 14, E213 58 → 57, E214 16 → 15), TSL-C3 39/949 unchanged.
  - F4: probe and matrix rows `mapNeedsValue`/`mapOption` agree with the corrected inventory row.
  - F5: `contextualTypeIsTheRead` limits the contextual type to `return`, call/`new` argument, arrow body. Deviation (a conditional branch read is now refused) accepted: sound, coverage-only loss, recorded in the spec 008 row.
- Acceptance re-run (rebased tree unless noted):
  - matrix + DRT agreement: `npx vitest run packages/front/test/flag-dependent-types.test.ts packages/front/test/project.test.ts packages/translate/test/flag-dependent-types.test.ts tests/vitest-projects.test.ts` → exit 0, 72 tests (pre-rebase); post-rebase the three non-project files → 52 passed (project.test.ts passes in the front suite)
  - `grep -rnw compilerOption packages/front/src` → exit 1; `grep -rln a:compilerOption fixtures/golden .reports packages/cli/test/golden lean/TsLeanCorpus` → exit 1
  - `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `packages/cli/test/verify.test.ts` → 33 passed (digest fresh); check-step 80-drt-pr → exit 0
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time → exit 0 each: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 80-lake-oracle, 80-drt-pr, 88-census-generality-fresh
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries; 240 links; 263 registered, 263 cited)
  - `pnpm check` → the train's full gate (§9.1)
- Pre-merge gate (rebased tree 8a3109b2): `npx vitest run packages/front` → 100 files, 7253 passed; `npx vitest run packages/translate` → 99 files, 1157 passed; `npx vitest run packages/cli` → 27 files, 844 passed; check-steps above.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (10 warnings: append-only overlaps on spec/README.md and 008, stale trackers by design); `node scripts/check-lean-axioms.mjs TsLeanCorpus` and `TsLeanProofs` → exit 0, clean; `node scripts/check-fixture-types.mjs` → 0 diagnostics, baseline matches.
- Reviewer mutations this round (independent, each alone, matrix file only; 11 run, 8 killed, 3 survivors judged):
  - R8a, R8b, R3a, R3b → killed (above)
  - Q3 `return` not taken in `contextualTypeIsTheRead` → killed (`returnsOption`, `strOption`, `mapOption`)
  - Q4 conditional branch taken → killed (`conditionalBranch`)
  - Q5 default `false` → `true` → killed (`arrayLiteralItem`, `objectLiteralItem`, `conditionalBranch`)
  - Q6 map receiver skipped like a tuple → killed (`mapNeedsValue`, `mapOption`)
  - Q1 `NewExpression` argument not taken → SURVIVED; judged equivalent on reachable inputs today and conservative in direction (removing it only refuses more): probe with flags off, `new Error(ss[i])` and `new Box(xs[i])` are refused `TSL-E205`/`TSL-E121` under both flags, `new Set<number | undefined>([xs[i]])` is `TSL-E246` (array literal); no registered constructor takes a scalar `T | undefined` argument.
  - Q2 arrow parent taken for any child → SURVIVED; equivalent (an index read's only expression child slot of an `ArrowFunction` is its body; a parameter initializer's parent is the `Parameter`).
  - Q7 callee exclusion removed → SURVIVED; equivalent, as the implementer states (a callee has no contextual type).
- Nit (not a bounce): the EL-COMP-008 1.56 Change History sentence "Index-signature types stay `TSL-E104`/`TSL-E106` … under either flag" reads as if every index signature were refused; true only of those outside `Record<string, V>` (E104's row), and the `TSL-E246` row now states the map read. Worth a wording fix in a later 008 revision.
- Open (carried, not filed here): the map index read emitted as `TsLean.Array.getIndex` (translator gap, pre-existing) is for the orchestrator to file.
- Baseline-only: n/a (the full gate is the train's). Flakes: none this round. Load 19-50 during the review.
- Tree reviewed: 8a3109b2 (rebased onto d5661b5a).
- Verdict: approved (train)
train: ready

### 2026-12-01T09:40Z · wf25-train-1 · review → in-progress (changes requested: train wf25-train-1 red)
- Train: wf25-train-1 (PROTOCOL §9.1), boarded alone at branch head d13ceb19; stacked by cherry-pick onto `main` d3fa4486 (T-P4-09 had landed). Two conflicts, both in the append-only `spec/README.md` Change History cell (§8): T-P4-09's CCR-EL-269 entry is 1.267, so this task's CCR-EL-266 entry was kept above it as 1.268 and the Revision bumped to 1.268 (in this branch's next rebase, resolve the same way). Stack head 806fad5f. R4 on the stack: TSIR goldens (51), Lean corpus (138), digest (`verify` verdict pass, 583 PROVEN) and generality census `--check` all byte-identical; no regeneration commit.
- Full gate: `pnpm check` on 806fad5f (load 21.31 at start) → exit 1, **not baseline-only**: `run-check: 1 check step(s) failed: check:json-get-by-path+JsonGetByPath` (the gate stops after the legacy steps, 40 steps run).
- Changes requested:
  - [ ] F1. `fixtures/apps/json-get-by-path.ts:43` now reads `const part = parts[i]!`; the legacy pipeline's v0 extractor refuses it: `node --experimental-strip-types src/cli.ts check fixtures/apps/json-get-by-path.ts --proof proof/Proof/JsonGetByPath.lean` → `extract: E026 43:20 expression kind "NonNullExpression" is not in the v0 dialect: "parts[i]!"`, exit 1. On `main`'s fixture the same command → status PROVEN, gate pass (verified by checking out main's file in the stack worktree; so this is the task's, not baseline). check-step 14-determinism also moves this fixture from "deterministic" to "deterministic refusal". The §7/§9 pre-merge gates did not catch it because they ran only the check-steps 49+ and package suites, not the legacy `check:*` steps that read `fixtures/apps/**`.
  - [ ] F2. The same applies to `fixtures/apps/simplify-policy.ts:118` (`flattened[0]!`): `src/cli.ts extract` → `E026 ... "flattened[0]!"`, exit 1 (main's file → exit 0). It is not a `pnpm check` step today (it is in `scripts/pilot-evidence-pack.mjs`, INV-PILOT-034), but the legacy proof `proof/Proof/SimplifyPolicy.lean` and the pilot pack depend on it extracting.
  - Fix direction (the implementer's call, within touches; §11 rule 3: `src/` and `proof/Proof/` are legacy, not in touches): rewrite the two reads without `!` in a form both the v0 dialect and `tsc` with `noUncheckedIndexedAccess` accept (e.g. a narrowing guard), then re-run the TSIR/Lean/digest generators, `check:json-get-by-path+JsonGetByPath` and `14-determinism` (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`), `node scripts/check-fixture-types.mjs`, and `node scripts/pilot-evidence-pack.mjs` if cheap.
- Evidence: stack worktree log `.tmp/full-check.log` (removed with the worktree; the failing lines are quoted above).
- Not merged; the branch head is unchanged by the train (the stacked commits were not written back). Next: implementer fixes F1/F2, then a reviewer re-boards it with `train: ready`.

### 2026-12-01T12:05Z · wf25-impl-T-P6-27 · in-progress → review
- Did (train wf25-train-1 findings):
  - [x] F1 `fixtures/apps/json-get-by-path.ts:43` `parts[i]!` and [x] F2 `fixtures/apps/simplify-policy.ts:118,125` `flattened[0]!`: fixed in the legacy v0 extractor, not in the fixtures. A fixture-side rewrite was tried and does not work: with `noUncheckedIndexedAccess` on, `tsc` needs `!` or a narrowing guard, and the v0 dialect lowers neither guard into a well-typed model (`if (part === undefined)` → `Check.lean:36:2: error: Type mismatch none … expected String`; `if (typeof part !== "string")` → a `Json` match on a `String`, same error); `?? ""` is E051, `as string` is E026; a tsc baseline entry would weaken the zero-diagnostic gate. So `src/extract.ts` now reads `xs[i]!` as `xs[i]` (a v0 index read is already total: `getD` with a default, or the `soleOr` shape for `arr.length === 1 ? arr[0] : …`), in the expression switch and in `soleOrCheck`; a `!` on any other operand still falls to E026. +3 lines.
  - The idiom-freeze ratchet (check-step 13) caught the growth (5111 > 5108): `scripts/idiom-freeze-baseline.json` max 5108 → 5111 with an `adjustments` entry giving the reason. ADR-EL-001 allows the legacy pipeline "soundness fixes and gate maintenance, but no new idiom round"; this is gate maintenance for a language construct (no new subset rule, no new diagnostic code), but the ledger so far held only soundness growth. **Reviewer: please confirm this reading; if the owner prefers, the alternative is an owner decision, since no fixture-only fix exists.**
  - New test `tests/v0-non-null-index-read.test.ts` (classified in `SPAWNING_TESTS`, membership-only, §8): both fixtures extract to ELIR equal to the same source with `]!` → `]`, simplify-policy keeps its two `soleOr` nodes, and `x!` on an identifier is refused E026.
- Touches amended (§6.3): `src/extract.ts`, `scripts/idiom-freeze-baseline.json`, `tests/v0-non-null-index-read.test.ts` (legacy paths listed explicitly per §11.3; no claimed/in-progress/review task lists `src/**`, `scripts/idiom-freeze-baseline.json` or `tests/**`).
- Acceptance / finding checks:
  - `node --experimental-strip-types src/cli.ts check fixtures/apps/json-get-by-path.ts --proof proof/Proof/JsonGetByPath.lean` → exit 0, status PROVEN, gate pass
  - `node --experimental-strip-types src/cli.ts check fixtures/apps/simplify-policy.ts --proof proof/Proof/SimplifyPolicy.lean` → exit 0, PROVEN, gate pass (the pilot-pack entry's proof; `pilot-evidence-pack.mjs` itself not run)
  - `extract`/`emit`/`map` of json-get-by-path → byte-identical to `fixtures/golden/json-get-by-path.{elir.json,lean,map.json}`; simplify-policy ELIR equal to main's fixture's (namespace aside)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 12-fixture-types 13-idiom-freeze 14-determinism` → exit 0 (0 diagnostics, baseline matches; 129/129, 5111/5111, 32/32; json-get-by-path and simplify-policy "deterministic", 50 fixtures)
  - `npx vitest run tests/` → 717 tests, only the 3 known `evaluate-decision.differential` failures (a first run also failed `run-check-known-failures.test.ts` "13-idiom-freeze runs alone": that was the ratchet catching the growth before the baseline entry; passes now)
  - `npx vitest run tests/vitest-projects.test.ts tests/v0-non-null-index-read.test.ts` → 10 passed
- Full check (§7 exception (a): `scripts/idiom-freeze-baseline.json`): `pnpm check` on 305e62ab (base 15da21b0, not rebased; load 13-29) → exit 0, 93 steps, `run-check: all steps passed`; ratchet 12486 tests, 0 unexpected, 3 known failures. baseline-only: yes. (The "`pnpm check` exits 0" line stays the reviewer's.)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (11 warnings: append-only overlaps, stale trackers by design).
- Implementer mutations (each alone, `npx vitest run tests/v0-non-null-index-read.test.ts`; 3 run, 3 killed):
  - M1 the `NonNullExpression` case never returns the read → killed by "json-get-by-path.ts: `parts[i]!` gives the same ELIR"
  - M2 `soleOrCheck` does not unwrap `!` → killed by "simplify-policy.ts: … is still the soleOr shape"
  - M3 any `!` operand accepted → killed by "a non-null assertion on anything but an index read is refused E026"
- Rebase note for the reviewer/train: on `main` d3fa4486 the `spec/README.md` Change History conflicts as the train recorded (keep CCR-EL-266 above T-P4-09's CCR-EL-269 entry, bump the Revision).
- Flakes: none. Evidence: worktree `.tmp/full-check.log`, `.tmp/tests-root2.log`, `.tmp/steps-12-14.log`, `.tmp/legacy-*.log`; mutation script in my scratch dir `wf25-impl-T-P6-27-fix/mut-v0-nonnull-2.sh`.
- Deviations: 9. legacy `src/extract.ts` changed and the idiom-freeze baseline adjusted (above), instead of the train's suggested fixture-side narrowing guard, which the v0 dialect cannot lower.
- Tree: 305e62ab (before this handoff commit). / Next: reviewer §9.

### 2026-12-01T12:40Z · wf25-rev-T-P6-27 · review → done (approved, train: solo)
- Reviewed: branch at ca2ebb33 → final tree below, against the train wf25-train-1 findings F1/F2 and the implementer's fix round (305e62ab, fc6f5541). Tracker diff vs main empty; diff inside touches plus the task file and two `SPAWNING_TESTS` entries (membership-only, §8). **Solo exception**: the diff now touches `scripts/idiom-freeze-baseline.json` (§7 exception (a)), so the reviewer ran the full gate itself and merges alone (`train: solo`).
- Findings: F1/F2 fixed. Reproduced independently:
  - `node --experimental-strip-types src/cli.ts check fixtures/apps/json-get-by-path.ts --proof proof/Proof/JsonGetByPath.lean` → exit 0, every obligation PROVEN, gate pass; same for `simplify-policy.ts` with `proof/Proof/SimplifyPolicy.lean` → exit 0, PROVEN, gate pass
  - json-get-by-path `extract`/`emit`/`map` → byte-identical (`cmp`) to `fixtures/golden/json-get-by-path.{elir.json,lean,map.json}`; simplify-policy ELIR from the branch fixture equals the ELIR from main's fixture (`jq -S` diff empty)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 12-fixture-types 13-idiom-freeze 14-determinism` → exit 0 (129/129, 5111/5111, 32/32; both fixtures "deterministic")
  - `npx vitest run tests/vitest-projects.test.ts tests/v0-non-null-index-read.test.ts` → 10 passed
- Deviation 9 (legacy `src/extract.ts` +3 lines, idiom-freeze `extractLines` 5108 → 5111 with a ledger entry): **accepted**. ADR-EL-001's decision text allows the legacy pipeline "soundness fixes and gate maintenance, but no new idiom round". This keeps an existing legacy gate (`check:json-get-by-path+JsonGetByPath`) green after the owner-decided fixture change (option A). It is semantics-preserving: TS erases `!` at runtime, so `xs[i]!` evaluates exactly as `xs[i]`, and the v0 model of `xs[i]` is unchanged. It adds no subset rule and no diagnostic code, and every other `!` operand is still E026. Probes at the interface: `o["a"]!` → E026 (SUB-R-145 shape), `(number|undefined)[]` → E014, `Record` → E012, `xs[i]!.length` → `(xs.getD i "").length` (the same model `xs[i].length` already had; pre-existing v0 semantics, not widened). For the owner: the ADR-EL-001 status line says the ledger "records only sanctioned soundness growth", and this is its first gate-maintenance entry. The ledger entry's `commit` field holds a description, not a sha (nit, not a bounce).
- Reviewer mutations (independent, each alone, `npx vitest run tests/v0-non-null-index-read.test.ts`; 5 run, 4 killed, 1 equivalent):
  - N1 any `!` operand accepted → killed ("a non-null assertion on anything but an index read is refused E026")
  - N2 `NonNullExpression` case removed → killed (json-get-by-path ELIR test)
  - N3 `soleOrCheck` does not unwrap `!` → killed (simplify-policy soleOr test)
  - N5 the case lowers the receiver instead of the read → killed (json-get-by-path ELIR test)
  - N4 `soleOrCheck` unwraps the last child instead of the first → SURVIVED, equivalent: a `NonNullExpression` node has exactly one child (the survival itself shows the last child is the element access, or the soleOr test would fail)
- Rebases: onto d3fa4486, then e37503fc (T-P6-34/35), then 5a7ed394 (T-P0-70), then 9c7edcd8 (T-P2-67). Conflicts only in append-only cells (§8): the `spec/README.md` Change History (CCR-EL-266 is now **1.270**, above T-P2-67's CCR-EL-272 1.269, T-P6-35's CCR-EL-271 1.268 and T-P4-09's CCR-EL-269 1.267; Revision 1.270), the EL-COMP-008 Change History (CCR-EL-266 is now **1.57**, above T-P6-35's CCR-EL-271 1.56; Revision 1.57; the CCR-EL-266 narrative says "EL-COMP-008 revision 1.57", reviewer commit "rebase onto main e37503fc", whose subject still says README 1.269 from before the last rebase), and the `fixtures/README.md` provenance rows (both kept). The generality census (D-14 regenerated artifact) conflicted with T-P0-70's regeneration. It was **regenerated** at the F5 commit during the rebase with `node scripts/tsl-census.mjs --corpus generality`, not hand-merged (R4/R5). The delta vs main is exactly the 5 moves the 10:25Z entry lists (TSL-E246 +5: tempo 4, zod 1; E115 −2, E205 −1, E213 −1, E214 −1); extracted counts per library are unchanged.
- R4 on the final tree: `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; digest via `packages/cli/test/verify.test.ts` in the full gate → pass. No regeneration commit except the census inside the rebased F5 commit.
- Acceptance re-run: lines 1-7 were verified in my 10:50Z entry and their artifacts re-checked above. Spec: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (266 registered, 266 cited). `pnpm check` (line 8) is ticked from the run below.
- Full gate (solo): run 1 on the tree rebased onto d3fa4486 (load 22.98) → exit 1, stopped at `14-determinism`: "difference in fixtures/apps/permission-support.ts extraction diagnostic: first differing byte offset 0". The fixture is untouched by the diff and has no `!`. Re-run alone, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 14-determinism` → exit 0, "deterministic refusal" (load 22.97). Three direct extracts gave the same E012 → §11.10 load flake. Run 2 (same tree) → exit 0, 93 steps, ratchet 12490 tests, 0 unexpected, 3 known. main then moved (T-P6-34/35, then T-P0-70, both in `packages/front`), so I ran the full gate again on the tree rebased onto 5a7ed394. Run 3 → exit 0 (e37503fc tree, ratchet 12511/0 unexpected/3 known). Run 4 → **exit 0, 93 steps, `run-check: all steps passed`, ratchet 12519 tests, 0 unexpected, 3 known `evaluate-decision.differential` failures** (load 11-26). **baseline-only: yes.**
- After run 4, main moved to 9c7edcd8 (T-P2-67: spec-only, `spec/README.md` and `spec/process/definitions-of-done.md`). Re-ran only what it can affect: spec checks above → exit 0, `tests/spec-gate.test.ts` → 3 passed, `node scripts/check-plan.mjs` → exit 0, `pnpm typecheck:packages` → exit 0, the generators' `--check` above → pass.
- Cheap gates (final tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-fixture-types.mjs` → 0 diagnostics, baseline matches; `node scripts/check-lean-axioms.mjs TsLeanCorpus` / `TsLeanProofs` → clean; `grep -rnw compilerOption packages/front/src` → exit 1; no `a:compilerOption` in committed TSIR/report/digest/corpus → exit 1.
- Flakes: `14-determinism` once (permission-support.ts, load ~23), passes alone. Evidence: worktree `.tmp/full-check-1.log` … `.tmp/full-check.log`, `.tmp/rev-*.log`; scripts in my scratch dir `wf25-rev-T-P6-27/`.
- Open (carried): the map index read emitted as `TsLean.Array.getIndex` (pre-existing translator gap, for the orchestrator to file); the EL-COMP-008 wording nit from 10:50Z.
- Verdict: approved; train: solo (§7 exception (a))
