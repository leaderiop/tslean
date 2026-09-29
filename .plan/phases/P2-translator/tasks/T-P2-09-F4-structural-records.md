---
id: T-P2-09-F4
title: "F4 corpus build gate live (step 75, whole-library axiom audit) and cross-module structural record identity"
phase: P2
lane: translate
status: done
owner: omp-lean-p1-04
claimed_at: 2026-09-29T00:00:00Z
size: S
priority: critical-path
depends_on: [T-P2-09-F3, T-P2-09-F2, T-P0-24, T-P0-23]
human_gate: null
touches:
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/test/shapes.test.ts"
  - "packages/translate/test/wellformed.test.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "lean/TsLeanCorpus/**"
  - "scripts/check-steps/75-lake-corpus.mjs"
kpis: [TSL-S5]
adrs: [ADR-EL-013]
evidence: []
---

# T-P2-09-F4 — Structural record identity across corpus modules

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-09-F3](T-P2-09-F3-field-projection.md), [T-P2-09-F2](T-P2-09-F2-externals.md), [T-P0-24](../../P0-front-end/tasks/T-P0-24-object-shorthand-dropped.md) (the 47 / 47 gate needs them all; F1 is already on `main`)
> **Unblocks:** the flip of check-step 75 to a real `lake build TsLeanCorpus` (+ whole-library axiom audit) and the phase-exit claim "the corpus builds".

## Reality check (T-P0-24 review, 2026-09-28)

Measured on `main` after T-P0-24 and T-P0-23 (reviewer): per-module `lake build TsLeanCorpus.Apps.<M>` is **47 / 47**, root `lake build TsLeanCorpus` succeeds (65 jobs), `node scripts/check-lean-axioms.mjs TsLeanCorpus` is clean (49 files, 1624 declarations). The class-6 failure this task was written for (`Application type mismatch` between two per-module records at a `LabelLattice` -> `SecurityLabel` call) **no longer reproduces: it was a symptom of the front-end resolving a module's own `compareLabels` to another module's** (`declNames` last-writer-wins, fixed by T-P0-24's per-module shadowing). `label-lattice` defines its own copy and imports nothing from `security-label`. So **no corpus module needs record identity across modules today**; the gap is latent (any real cross-module call passing a structural record would still hit it, since each module declares its own `structure`), and "47 / 47" is a **type-check result**, not a proof (see the frontier report: opaque externals, `hasRelationship` / `hasSignature` absent until T-P0-25). What genuinely remains is therefore:

1. **Make the corpus build a real gate**: `scripts/check-steps/75-lake-corpus.mjs` still has `const SKIP = true` and a title saying "DEFERRED: facade classes". Remove the skip, retitle, and after `lake build TsLeanCorpus` run `node scripts/check-lean-axioms.mjs TsLeanCorpus` in the same step (whole-library audit as a gate, not a manual command). One full `pnpm check` on the result is mandatory (run it in the F4 worktree, never in the primary checkout, PROTOCOL §6).
2. **Update `.plan/reports/P2-corpus-frontier.md`**: the "Order of work that reaches 47 / 47" paragraph and the class-6 row still describe F4 as required for 47 / 47; restate them (the reviewer already marked them superseded, keep the report and this file consistent).
3. **Latent record identity**: write the failing case FIRST (two modules, the same record shape, a real `import` and a cross-module call passing it; note T-P0-26 is a prerequisite for a correct import-to-callee resolution when two modules export the same name). If it reproduces, implement option 1 or 2 below; if it cannot be made to fail through the real pipeline, record that with the test as evidence and drop item 3 (the task then closes with 1 and 2).

## Goal

TypeScript typing is structural: `{ level: number; compartments: readonly string[] }` declared in two modules is the same type. The translator declares one Lean `structure` per module and per declaration, so `LabelLattice.Record_RecordCompartmentsLevel` and `SecurityLabel.Record_RecordCompartmentsLevel` are different Lean types and the cross-module call `compareLabels a b` is rejected (`Application type mismatch`). Make a value of a structurally identical record type usable across modules.

## Why

Measured by T-P2-09-F2 (`.plan/reports/P2-corpus-frontier.md`, class 6): after T-P2-09-F1 and T-P0-24 this is the last error of `apps/label-lattice.ts`, hence the last one between the corpus and 47 / 47.

## Read first

- `.plan/reports/P2-corpus-frontier.md` (class 6)
- `packages/translate/src/emit.ts` (`emitTypeDecls`), `expr.ts` (`call`, `qualifiedCallee`, `moduleDependencies`)
- `scripts/gen-corpus-lean.mjs` (decodes one program per golden module: the callee's parameter types are not visible to the caller)

## Deliverables

One of (record the choice in the handoff log; the second is preferred because it also removes the duplicate declarations):

1. **Convert at the call boundary**: load all corpus modules into one program so `fnSigs` covers foreign callees, and for a record-typed argument whose declaration differs from the callee's parameter declaration emit the field-wise structure literal `({ f := a.f, … } : Foreign.Record_S)`; or
2. **Shared shape declarations**: canonicalise record declarations by shape (field names and canonical field types) into one `TsLeanCorpus/Shapes.lean` imported by every module, and name a `ref` by its shape.

## Acceptance criteria

- [x] `lake build TsLeanCorpus.Apps.LabelLattice` reports no `Application type mismatch` (already true on `main`; keep as a regression check)
- [x] a unit test: two modules declaring the same record shape and a real cross-module call; it either fails before the fix and type-checks after (`lake env lean` on the generated pair, or the emitted text shape for option 1), or is recorded as not reproducible and item 3 is dropped with that evidence
- [x] `node scripts/gen-corpus-lean.mjs --check` exits 0
- [x] `~/.elan/bin/lake build TsLeanCorpus` exits 0 with 47 / 47 modules, `node scripts/check-lean-axioms.mjs TsLeanCorpus` exits 0, and `scripts/check-steps/75-lake-corpus.mjs` RUNS both (no `SKIP`), verified in the `pnpm check` output
- [x] `pnpm check` exits 0

## Out of scope

- Effect adapters and `Union_*` interpretation (P5).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T23:58Z · omp-reviewer · todo (updated, not closed)
- Did: rewrote Goal-adjacent text after measuring `main` post T-P0-24 / T-P0-23: 47 / 47 green, root build and whole-library axiom audit pass; class 6 does not reproduce (it was the last-writer-wins callee resolution fixed by T-P0-24). Added the Reality check section; depends_on gains T-P0-23 (its signature change to `External.lean` is what the gate is measured on).
- Decision: step 75 is NOT flipped by the reviewer. It is a gate change that needs its own full `pnpm check` and belongs to the task that owns the file (touches list it), so it is left to F4 item 1. Root build and audit were run by hand instead (see above).
- Open: F4 stays `todo`. T-P0-25 (multi-spread records) and T-P0-26 (imported callee by symbol) were created from the same review.

### 2026-09-29T01:10Z · omp-lean-p1-04 · in-progress → review
- Did (1, gate): `scripts/check-steps/75-lake-corpus.mjs` is a real gate: `lake build TsLeanCorpus` then `node scripts/check-lean-axioms.mjs TsLeanCorpus` (no SKIP, retitled). Red-gate evidence, run through the step's `run()` with a temporary module imported from the root `TsLeanCorpus.lean` (reverted, `git status` clean): `def broken : Nat := "x"` -> step exit 1 ("lake build TsLeanCorpus failed"); `axiom evil : False` -> the lake build passes (an axiom compiles), the audit fails `forbidden Lean token "axiom"`, exit 1; `theorem t : 1 = 2 := by sorry` -> audit fails `forbidden Lean token "sorry"`, exit 1; after revert: exit 0, `50 source files, 1009 declarations, clean`. Note: lake builds only modules imported from the root, so an orphan `.lean` is not built; `gen-corpus-lean --check` (step 74/77) already rejects orphan corpus files.
- Did (3, identity): NOT latent-only. The same-shape record exists twice even inside one module (`LabelLattice`: `Record_RecordCompartmentsLevel` and `Record_SecLabel` are both `{level, compartments}`), and a cross-module call with a same-shape record is a `type mismatch` in Lean (reproduced by the new control test). Decision: option 2, canonical shape declarations. `packages/translate/src/shapes.ts`: one `structure Shape_<fields>_<sha256[0..8]>` per record shape in `lean/TsLeanCorpus/Shapes.lean` (fields sorted by name; nested records named by their own shape, enums by `JsString`, aliases by target, unions by `TslValue`; optionality is part of the shape); every per-module `Record_X` is now `abbrev Record_X := TsLeanCorpus.Shapes.Shape_...`, so literals, projections and `with` updates are unchanged and two declarations of one shape are definitionally the same type. Why over option 1 (convert at the call boundary): it needs whole-program signatures, fixes only calls not same-module aliasing, and copies fields (O(n) and wrong for nested records); shapes give TS's structural identity by construction and remove ~100 duplicate declarations. Records that cannot be canonicalised (recursive, or referencing an undeclared type) stay nominal per-module structures (the only remaining per-declaration identity; none in the corpus). Also fixed a latent `derivable` stack overflow on recursive records.
- Test: `packages/translate/test/shapes.test.ts` (8): two modules + a reordered same-shape `Tag`/`Twin`, real cross-module call and same-module call, translated and type-checked with `lake env lean` (plus `#guard`s); the control rewrites the same output to one structure per declaration and asserts Lean REJECTS it with a type mismatch, so the test fails if shape identity regresses. Shape-dedup, distinct-shape, nested-shape and recursive-nominal unit tests. `wellformed.test.ts` updated to the abbrev form.
- Did (advisory, numLit): `TsLean.JsNum.frac` is a nullary constructor, so the reviewer's "unapplied, ill-typed" claim is not accurate as a type error, but the literal was emitted unparenthesised through `ident` and the neighbouring cases were wrong: `1e21` printed as `1e+21` (invalid Lean), `NaN`/`Infinity` fell into `frac`. `numLit` now emits `JsNum.int <plain decimal digits>` (BigInt), `nan`/`posInf`/`negInf` by name, and `frac` (Num.lean: finite non-integer, value erased on purpose) for other values. Tests in `shapes.test.ts` (text) and Lean-checked `#guard`s for `1.5`, `1e21`, `-3`.
- Acceptance: `lake build TsLeanCorpus.Apps.LabelLattice` no mismatch (green); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` twice -> `50 corpus files byte-identical` x2 (after a regenerate); `lake build TsLeanCorpus` -> 66 jobs, exit 0; per-module builds 47/47 green; `check-lean-axioms TsLeanCorpus` -> 50 files, 1009 declarations, clean (was 1624: records are abbrevs now, not generated structures); `pnpm check` -> exit 0 in the F4 worktree, step 75 ran both commands (title "lake build TsLeanCorpus (every corpus module builds) + whole-library axiom audit"); `node scripts/check-plan.mjs` -> 166 tasks valid. Vitest: 711 passed. `.plan/reports/P2-corpus-frontier.md` updated (class 6 row, order of work, step-75 line).
- Residuals: (a) the hygiene gate (step 70) rejects `refText` as a "corpus-specific name"; renamed `refLean` rather than touch the gate. (b) Shape names are content hashes: readable but not the TS name; the original TS name survives only in the per-module abbrev docstring. (c) A record with a recursive or foreign-typed field stays nominal (no cross-module identity for it); none exists in the corpus. (d) 47/47 remains a type-check result, not a proof (opaque externals; T-P0-25 / T-P0-26 / P5 unchanged). No spec/ change, so no CCR.

### 2026-09-29T03:20Z · omp-reviewer · review → done
- Verdict: APPROVED, merged ff-only after a rebase onto `main` (T-P0-26 and T-P0-25 merged first). Conflicts: the frontier report (two sentences) and the two generated corpus files (`PermissionKey.lean`, `PolicyRelationshipSignature.lean`), resolved by taking main's side and REGENERATING with `gen-corpus-lean.mjs` (no hand merge); `--check` twice afterwards (48 goldens / 50 corpus files byte-identical).
- Red gate re-verified by the reviewer through the step's `run()` with a temporary module imported from `TsLeanCorpus.lean` (all reverted, `git status` clean): `def broken : Nat := "x"` -> exit 1 (lake build failed); `axiom evil : False` -> exit 1 (audit: forbidden token "axiom"); `theorem t : 1 = 2 := by sorry` -> exit 1 (audit: forbidden token "sorry"); `native_decide` -> exit 1 (Lean itself rejects it here, build failed); after revert exit 0 (`50 source files, 1036 declarations, clean`).
- Interaction found after the rebase (T-P0-25 x F4): the T-P0-25 Lean probe (`spread-merge.test.ts`) emitted `abbrev Record_R := TsLeanCorpus.Shapes.Shape_...` but only imported `TsLean`, so `Record_R` was unknown and `pnpm check` failed. Reviewer fix: the probe declares the canonical shapes inline (`renderShapesFile(collectShapes([m]))`); the perturbation check (a wrong expected value fails the test) was repeated afterwards.
- Unification checked: in the regenerated `PolicyRelationshipSignature.lean`, `Record_Record_tagDepthFieldsRelation` and `Record_RelationshipPolicy` are both `abbrev`s of `Shape_tag_depth_fields_relation_e72ae5d1`, and `Record_Record_tagFieldsMeaningScopeSignerRole` and `Record_SignaturePolicy` of `Shape_tag_fields_meaning_scope_signerRole_53809835`: the synthesized records unify with the declared ones.
- Shape soundness findings: (1) COARSENESS, now stated in the frontier report: the key is field names plus canonical Lean types, so records differing only in a string-literal vs `string` field (`_tag: "A"` vs `"B"`), enum vs `string`, one union vs another (all `TslValue`), `k?: T | undefined` vs `k: T | undefined` (both `Option T`) are ONE Lean type. This cannot make an ill-typed TypeScript program translate (the checker gate runs first and the discriminating value stays a field), and those distinctions were never in the Lean field types (literal/enum/union fields were already opaque), but the Lean build is a weaker guard against record confusion than before (a translator mistake between same-shape records used to be a type error) and no proof may rely on a record's Lean type for its tag, brand or variant. `readonly` is correctly ignored (TS ignores it for assignability of properties). Optional vs required stays distinct (`Option T` vs `T`). (2) HASH COLLISION: a name collision (8 hex digits) silently returned the first shape; the reviewer made it an internal error (`ts-lean internal error: record shape name ... denotes two different structures`) when the two structure texts differ; no test can provoke a real collision, the corpus is unaffected. (3) Determinism: fields sorted by code unit, key uses `JSON.stringify(name)`, shapes emitted dependencies first then by name, `--check` byte-identical twice. (4) Nested records are named by their own shape; recursive or foreign-typed records stay nominal per module (none in the corpus). (5) `numLit`: `1e21` prints as plain digits, `NaN`/`Infinity` by name; note `JsNum.frac` is value-erased on purpose (Num.lean), so two different non-integral literals are equal in the model: pre-existing model design, not changed here.
- Acceptance re-run on the rebased branch: `pnpm check` -> exit 0 (step 75 ran `lake build TsLeanCorpus` and the whole-library audit); `lake build TsLeanCorpus` -> 66 jobs OK; `check-lean-axioms TsLeanCorpus` -> 50 files, 1036 declarations, clean; per-module builds over the 47 app modules -> 47 / 47; `lake build TsLeanCorpus.Apps.LabelLattice` -> no type mismatch; `check-registries` 5, `check-links` 176, `check-ccr` 140 / 140 OK; `check-plan` 166 valid. No spec/ change, so no CCR (correct).
- Measured on the merged tree (goldens, `manifest.json`): 47 modules, 68 functions and 6 constants extracted, 103 declarations refused (top codes TSL-E103 x34, E101 x21, E118 x14, E121 x9, E213 x8).
