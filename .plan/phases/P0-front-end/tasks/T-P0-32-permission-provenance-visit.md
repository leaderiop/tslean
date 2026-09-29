---
id: T-P0-32
title: "permission-provenance visit and permissionProvenance: identity-by-reference decision (fixture, assumption or keep refused)"
phase: P0
lane: front
status: done
owner: omp-front-32
claimed_at: 2026-09-29T21:56:07Z
size: S
priority: normal
depends_on: [T-P0-30]
human_gate: H-11
touches:
  - "fixtures/apps/permission-provenance.ts"
  - "fixtures/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/translate/test/**"
  - ".plan/reports/P2-corpus-frontier.md"
  - "proof/Proof/PermissionProvenance.lean"
  - "tests/differential/permission-provenance.differential.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-32 — permission-provenance visit and permissionProvenance: identity-by-reference decision (fixture, assumption or keep refused)

> **Status:** `review` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-30

## Goal

Decide, then do, what happens to `apps/permission-provenance.ts#visit` and `#permissionProvenance` (its caller, TSL-E217 through `visit`). After T-P0-30 the block-bodied lambda inside `reduce` lowers; `visit` is now refused with **TSL-E303** because `seen.some((r) => r === role)` compares two `Role` OBJECTS by reference (spec 007 §5 R-Identity). The refusal is correct: JS compares references, the functional translation would compare structurally, and the recursive `Role` has no `BEq` instance (T-P0-29). Only the owner can choose how to proceed.

## Why (measured 2026-09-29 by T-P0-30 and its reviewer)

- Census before/after T-P0-30 over the whole corpus: exactly one status change, `visit` TSL-E214 -> TSL-E303; `permissionProvenance` stays TSL-E217. The corpus Lean is byte-identical.
- The translate test fixture `packages/translate/test/fixtures/lambda/input.ts` holds the same function with the identity test on the primitive key (`seen: ReadonlyArray<string>`, `r === role.name`): it extracts, is a `partial_fixpoint` through `monotone_reduceM`, type-checks and `#guard`-evaluates (diamond graph: `d` granted once through the first path).

## Decision (human gate H-11 — RESOLVED 2026-09-30: option A, change the fixture)

## Options that were considered (human gate H-11, options and consequences in `.plan/DECISIONS-NEEDED.md`)

- **A. Change the fixture** to compare by the primitive key (`r.name === role.name`, or keep a `seen` list of names). Consequence: the corpus function no longer equals qadi's real reference comparison; the two agree exactly when no two DISTINCT `Role` objects of one graph share a name (qadi's `resolveRoleGraph` forbids duplicate names); the fixture gets a provenance note in `fixtures/README.md`; `visit` and `permissionProvenance` become extracted, emitted, provable (a new proof-port task would follow); the census gains 2 extracted functions.
- **B. Admit an explicit identity-by-structure assumption** for `Role` (ledger entry with the domain argument, emitted `BEq` for the recursive record, theorems stated under "no two distinct roles are structurally equal"). Consequence: R-Identity gets a scoped, audited exception; translator work (derive `BEq` for a nested-inductive record, `eq` emission for it); the emitted `visit` is faithful only under the assumption (a diamond of two distinct but structurally equal roles behaves differently in JS and the model); every future exception needs the same review.
- **C. Keep the refusal** (record TSL-E303 as the final status and ask for no change). Consequence: no code change, `visit`/`permissionProvenance` stay refused (the census keeps 2 refused there), the block-lambda and `reduce` rows keep their tests through the translate fixture.

## Deliverables

- the chosen option implemented: A: fixture + provenance row + regenerated goldens/corpus (`node scripts/gen-tsir-goldens.mjs && node scripts/gen-corpus-lean.mjs`), tests; B: assumption ledger entry, `BEq` emission, tests, spec 007 note (CCR); C: this task closed as `dropped` with the decision recorded.

## Acceptance criteria

- [x] the owner's decision is recorded under H-11 in `.plan/DECISIONS-NEEDED.md` (Resolved, date, option)
- [x] A/B: `apps/permission-provenance.ts#visit` and `#permissionProvenance` are absent from `refused` in `fixtures/golden/tsir/manifest.json`, `lake build TsLeanCorpus` and `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0, `pnpm check` exits 0
- [x] C: n/a (option A chosen) with the reason in the handoff log

## Pitfalls

- Never weaken R-Identity or the TSL-E303 check to admit `visit`; the wiring lives in `packages/front/src/lower/expr.ts` (`checkIdentityEquality`).
- Option B changes what a proof about `visit` means: state the assumption in every theorem that uses it.

## Out of scope

- Any other identity-based refusal (T-P3-08 owns the remaining R-Identity halves).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (moved from T-P0-30's first acceptance criterion)
- Created while approving T-P0-30 with an amended acceptance. Waiting on H-11.

### 2026-09-30 · omp-orchestrator · H-11 resolved
- The human owner chose **option A** (change the fixture to compare by `name`). Recorded in `.plan/DECISIONS-NEEDED.md` (resolution log). Status needs-human → todo. Implement A per Deliverables; keep R-Identity/TSL-E303 untouched; add the provenance row; then T-P2-27 ports the 14 PermissionProvenance theorems.

### 2026-09-29T22:10Z · omp-front-32 · in-progress → review
- Did (option A, minimal): `fixtures/apps/permission-provenance.ts#visit` guard `seen.some((r) => r === role)` → `seen.some((r) => r.name === role.name)` (one code line; `seen` stays `ReadonlyArray<Role>`, every type, the fold and `permissionProvenance` identical). The module doc comment, which claimed the guard compares references, is rewritten to state the deviation. R-Identity / TSL-E303 (`checkIdentityEquality`) untouched.
- Status changes (whole manifest, `before`=main `14d9b1c`): exactly two. `v:apps/permission-provenance.ts#visit` TSL-E303 → extracted; `#permissionProvenance` TSL-E217 → extracted. `refused` 77 → 75, `errorDiagnostics` 77 → 75, modules 47, typeSpans 112. Source-map totals: functions 94 → 96, constants 6, types 146 (68 spanned), front refusals 77 → 75, translator 0 (`packages/translate/test/sourcemap.test.ts` updated). Emitted with no external; oracle entries generated (`lean/TsLeanCorpus/Apps/PermissionProvenance/Oracle.lean`, root import in `Oracle.lean`).
- qadi claim verified in source (`../qadi/packages/core/src/Role.ts`, qadi `dd4d247`): `resolveRoleGraph` fails with `DuplicateRoleDefinition` on a repeated definition name AND memoizes one `Role` object per name (`resolved`), so in its graphs name ⇔ object; also checked by running it under Node (duplicate → Failure `DuplicateRoleDefinition`; a resolved diamond shares the grandparent object). qadi's own `flattenPermissions` doc calls name keying a bug for by-value `role()` graphs — stated in the provenance row.
- Touches extended (PROTOCOL §6.3, overlap checked against every claimed/in-progress/review task and every `tsl/*` branch: none): `proof/Proof/PermissionProvenance.lean` and `tests/differential/permission-provenance.differential.test.ts`. Reason: `pnpm check` runs the LEGACY `src/cli.ts check` on this fixture and the legacy differential test; after the change the legacy extractor emits `seen.any (fun r => decide (r.name = role.name))` and no `roleEq`/`BEq Role`, so the legacy proof no longer compiled (UNPROVEN, gate block) and the differential test's last case (two distinct same-named roles agree) became false. Legacy proof: 12 theorems PROVEN (3 `roleEq` lemmas removed as obsolete, `visit_seen_guard` restated on the name guard, `seen_any_false_of_names_ne` added), `node --experimental-strip-types src/cli.ts check fixtures/apps/permission-provenance.ts --proof proof/Proof/PermissionProvenance.lean` → gate pass. Differential test: the adversarial case now pins the DIVERGENCE (qadi 2 grants, fixture 1), plus `resolveRoleGraph` refuses duplicates, plus a seeded (3203) sweep of 400 `resolveRoleGraph` catalogues comparing fixture vs real qadi on every resolved role → 10/10 pass.
- `fixtures/README.md`: on main the file was 9 lines — T-P2-09 (`ec81d32`) had overwritten its body (rules, layout, type-validity ratchet, the whole provenance table, change history 1.17–1.21; the last cell ends mid-sentence). Restored from `ec81d32^`, kept 1.22, added 1.23 and the `apps/permission-provenance.ts` provenance row (deviation, agreement domain, witnesses).
- Faithfulness: `packages/translate/test/permission-provenance.test.ts` (new, 4 tests): Node runs of the fixture vs the reference-comparison version (agree on diamond/chain/repeated parent; differ on twins), and real-Lean `#guard`s of the COMMITTED `TsLeanCorpus.Apps.PermissionProvenance` against Lean literals rendered from those Node results (diamond, chain, repeated, twins, `visit` seen order, a same-named role in `seen`), plus a control (the reference answer for twins fails in Lean; checked by hand that it fails on the value: `did not evaluate to true`).

| input | Node (fixture) | Lean (emitted) |
|---|---|---|
| diamond child→{pa,pb}→grand(doc:read) | [doc:read by grand via child,pa,grand] | same (#guard) |
| chain child(view:read)→parent(approve:write)→grand(audit:read) | 3 grants child, parent, grand in order | same (#guard) |
| dup→[leaf, leaf] | [doc:read by leaf via dup,leaf] | same (#guard) |
| twins child→[grand(doc:read), grand'(doc:write)] | [doc:read] only (qadi: both) | [doc:read] only (#guard) |

- Acceptance: manifest `refused` has neither declaration (diff above); `node scripts/gen-tsir-goldens.mjs --check` ×2 → 48 byte-identical; `node scripts/gen-corpus-lean.mjs --check` ×2 → 129 byte-identical; 47/47 `lake build TsLeanCorpus.Apps.<M>`; `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → ok (230 jobs); `check-lean-axioms` TsLean 1285 decls / TsLeanCorpus 82 files 2398 decls / TsLeanCorpus.Oracle 495 decls / TsLeanProofs 841 decls → clean; `TSL_ORACLE_REPORT=… pnpm vitest run packages/translate/test/oracle.test.ts` → 10 passed, seed 1592606752, `permissionProvenance agree=14`, 0 disagree (`visit` is not exported, so it has no DRT row; its #guards are above); `pnpm tsc -p packages/tsconfig.json` → 0; `node scripts/check-plan.mjs` → 0 (overlap warnings on generated goldens/corpus only); `pnpm check` → exit 0 (run 2, 3m03s, 3740 + 6 tests; run 1 failed only on the package typecheck of the new test's `process.env`, fixed in `40b3e31`).
- Rebase note: T-P0-54, T-P2-32, T-PS-12 also regenerate goldens/corpus; on a rebase regenerate (`node scripts/gen-tsir-goldens.mjs && node scripts/gen-corpus-lean.mjs`), never hand-merge; re-derive the sourcemap totals.
- Open: `scripts/pilot-evidence-pack.mjs` (legacy, INV-PILOT-035 narrative) still describes the reference/structural argument; legacy lane, not a gate, deleted in P7 — left untouched. Next: T-P2-27 (stacked on this branch).

### 2026-09-30T01:55Z · omp-reviewer · review → done
- Rebased onto `main` e746001 (T-P2-32 and T-P0-54 merged since the branch point): no textual conflict. `gen-tsir-goldens --check` then reported the permission-provenance golden stale: regenerated with the generator (commit on the branch) — T-P0-54's symbol-keyed captures drop two false captures (`l:path` in the `ownGrants` map lambda, `l:seen` in the reduce lambda: both are PROPERTY names there, `path: here`, `state.seen`); `gen-corpus-lean` → Lean corpus unchanged (129 files byte-identical).
- Re-derived totals after the rebase: manifest `refused` 77 → **75**, `errorDiagnostics` 75, modules 47 — exactly two status changes (`#visit` TSL-E303 → extracted, `#permissionProvenance` TSL-E217 → extracted); `check-corpus-sourcemaps`: **96 functions** + 6 constants, 146 types, 75 front-end refusals, 0 translator refusals (`sourcemap.test.ts` totals hold).
- H-11 option A checked: the only code change is the guard `seen.some((r) => r.name === role.name)`; R-Identity / TSL-E303 untouched.
- `fixtures/README.md` restoration: `diff <(git show ec81d32^:fixtures/README.md) fixtures/README.md` → only the Revision (1.21 → 1.23), the two new Change History entries (1.23 new; 1.22 byte-identical to `main`'s line 8) and the new provenance row; no other row lost or changed (no commit touched the file between `ec81d32` and this branch).
- Legacy touches (§6.3) necessary and sound: `pnpm check` runs the legacy `src/cli.ts check` on this fixture, whose extractor no longer emits `roleEq`/`BEq Role`, so the 3 `==`-on-`Role` lemmas cannot exist; the other claims keep their statements (`visit_seen_guard` restated on the name guard, `seen_any_false_of_names_ne` added). `node --experimental-strip-types src/cli.ts check fixtures/apps/permission-provenance.ts --proof proof/Proof/PermissionProvenance.lean` → 12/12 PROVEN, gate pass. The differential test's adversarial case now pins the documented divergence (qadi 2 grants, fixture 1) and the seeded 400-catalogue sweep compares with real qadi on `resolveRoleGraph` graphs.
- Gates: `pnpm check` → exit 0 (318 s, load 4–8; vitest 138 files / 3862 tests); targeted `sourcemap`/`permission-provenance`/legacy differential/`oracle` tests → 4 files / 39 passed; `pnpm tsc -p packages/tsconfig.json` → 0; generators `--check` ×2 → 48 / 129 identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 0 (233 jobs); `check-lean-axioms` TsLean 1397 / TsLeanCorpus 2398 / Oracle 495 / TsLeanProofs 841 → clean; spec gates (registries/links/ccr 158/158/dod-table) → 0; `check-plan` → 0.

