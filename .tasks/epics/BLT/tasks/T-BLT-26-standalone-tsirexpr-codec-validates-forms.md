---
id: T-BLT-26
title: "The exported standalone TsirExpr codec runs validateForms (or is not exported), with a test"
phase: BLT
lane: process
status: review
owner: wf3-impl-T-BLT-26
claimed_at: 2026-11-29T13:46:49Z
size: S
priority: normal
depends_on: [T-BLT-08, T-BLT-24, T-CHK-25, T-P3-13]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/expr-codec-forms.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.27]
fulfils: []
relates: [T-BLT-06, T-BLT-08]
---

# T-BLT-26 — The exported standalone TsirExpr codec runs validateForms (or is not exported), with a test

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-BLT-08 review.

## Goal
No exported decoder accepts a `libCall` whose `form` is missing or not accepted by its row.

## Why
`decodeTsirProgram` and `decodeTsirModule` run `validateForms`, but the exported standalone `TsirExpr` codec does not. It has no caller today; a future caller would silently accept a libCall with no or a wrong form (C03.27).

## Findings addressed
- C03.27: closed in full.

## Decision
- D-03 and T-BLT-06's `validateForms` rule (every `libCall` of a `tsir/0.3` document has its form checked). No new decision.

## Read first
- `packages/tsir/src/schema.ts` (`validateForms`, the exported codecs).

## Deliverables
- `packages/tsir/src/schema.ts`: the standalone expression decoder runs `validateForms` over the expression, or is made non-exported if `rg -n` shows no caller (state which in the handoff).
- `packages/tsir/test/expr-codec-forms.test.ts`: a `libCall` with `form` missing, a form of another row, and an out-of-bounds argument count are each rejected by the standalone decoder with the call's model in the message; a valid one decodes.

## Instructions
1. Red test. 2. Guard (or unexport). 3. Mutation: remove the guard, the three rejection cases fail.

## Tests replaced (deleted / moved)
- **New:** the file above. **Kept unchanged:** `form-migration.test.ts`, `schema.test.ts`.

## Acceptance criteria
- [x] `pnpm vitest run packages/tsir/test/expr-codec-forms.test.ts packages/tsir/test/form-migration.test.ts packages/tsir/test/schema.test.ts` exit 0
- [x] Mutation killed
- [x] `pnpm typecheck:packages` exit 0; the five `gen-*.mjs --check` exit 0 (schema.ts changed)
- [x] `pnpm check` exits 0 (diff touches `packages/tsir/src/schema.ts`)
- [x] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- No runtime import cycle between `schema.ts` and `builtins/*` (check with `node --experimental-strip-types -e "import('@ts-lean/tsir')"`).

## Out of scope
- Changing the schema version or the `form` field.


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T14:07Z · wf3-impl-T-BLT-26 · in-progress → review
- Did: chose the **guard**, not the unexport (the test Deliverable needs a standalone decoder to reject; `rg` shows no caller of any exported TSIR codec value outside `schema.ts`). `packages/tsir/src/schema.ts`: the structural expression codec is now the non-exported `TsirExprNode` (a suspend over `TsirExprUnion`), which every container codec (Place, ObjectSource, statements, specs, functions, constants, modules, programs) embeds, so the versioned document decoders are unchanged; the exported `TsirExpr` codec is `TsirExprUnion.check(makeFilter(...))`, which walks the decoded expression (`walkExpr`, nested calls included) and applies `validateLibCall` under `SCHEMA_VERSION` (a standalone expression has no envelope, so it is read under the current spelling: form required, row membership, argument bounds, `null` for a non-ES model); the refusal is the `libCall <model> at <file>:<line>: ...` message of `validateForms`. The lambda body's `TsirStmt` reference became a `Schema.suspend` (the union is now built eagerly; TsirStmt is declared after it). `packages/tsir/test/expr-codec-forms.test.ts`: 6 tests (valid ES call, valid non-ES `form: null`, missing form, form of another row (`Set.new` on `Math#floor`), 2 args to `Math.floor`, a nested missing form), each refusal matched against the model id.
- Acceptance:
  - red first: `pnpm vitest run packages/tsir/test/expr-codec-forms.test.ts` before the guard → 4 failed | 2 passed
  - `pnpm vitest run packages/tsir/test/expr-codec-forms.test.ts packages/tsir/test/form-migration.test.ts packages/tsir/test/schema.test.ts` → exit 0, 3 files, 62 passed
  - mutation (exported `TsirExpr` = the unchecked union, filter detached) → 4 failed (the three rejection cases + nested), 2 passed: killed; source restored
  - `pnpm typecheck:packages` → exit 0
  - `node --experimental-strip-types scripts/gen-{corpus-lean,lean-grids,lean-tokens,loop-examples,tsir-goldens}.mjs --check` → each exit 0
  - `pnpm check` (detached, worktree) → exit 1; vitest only, 6 failed | 10450 passed; every other of the 90 steps passed (see Baseline-only / Flakes)
  - `node scripts/check-plan.mjs` → exit 0 (521 tasks valid; stale-tracker warnings only, by design on a branch)
  - also: `pnpm vitest run packages/tsir` → 25 files, 1786 passed; `node scripts/check-front-hygiene.mjs` → ok; pitfall import-cycle probe from packages/front: `node --experimental-strip-types -e "import('@ts-lean/tsir')"` → loads, `TsirExpr` and `decodeTsirProgram` are functions
  - `git diff --stat main...HEAD` → schema.ts, the new test, this task file only; no tracker diff
- Tree: 81e3b4fd24597066a3a529a6aa97feb231a83e44 (code commit b61bb274; base 45e7b294)
- Baseline-only: yes. Failures in the full run: the 3 known `evaluate-decision.differential` tests; `oracle.test.ts` "no request that Node diverged on ... old 20 s window (T-TRK-03)" (the known latent timing test, fixed by T-TRK-36); `packages/cli/test/oracle-build.test.ts` ×2 (T-RUN-09 SIGKILL escalation, corpusOracle/Async) — see Flakes. None touches `@ts-lean/tsir` decoding.
- Probes: 1 mutation (guard removed) killed by 4 tests; no survivor.
- Regenerated artifacts: unchanged (all generator --check exit 0).
- Flakes: `packages/cli/test/oracle-build.test.ts` 2 tests failed in the full run with "the Lean toolchain is not the pinned version ... `lake env lean --version` reports \"\"" (the fake-lake version probe returned nothing under load, loadavg 21.35 20.64 18.86); re-run alone → 20/20 passed at loadavg 20.36 20.44 18.81.
- Evidence: commit b61bb274; full log in the worktree at .tmp/full-check.log (not committed).
- Deviations: 1. The other exported container codecs (`TsirStmt`, `TsirFunction`, `TsirConst`, `TsirModule`, `TsirProgram`, `Place`) are still structural only: their form rules are version-dependent and applied by `decodeTsirModule`/`decodeTsirProgram`; a direct `Schema.decodeUnknownSync(TsirModule)` skips them, as before. Out of this task's finding (C03.27 names the standalone expression codec); no caller exists (`rg` over packages/ and scripts/). Reviewer may file a follow-up if the Goal's "no exported decoder" is read as covering them.
- Open: none.
- Next: a future caller of a standalone expression decodes with `Schema.decodeUnknownSync(TsirExpr, STRICT_PARSE_OPTIONS)` and gets the current-version form rules; a caller holding an older-version expression must go through `decodeTsirModule`.
