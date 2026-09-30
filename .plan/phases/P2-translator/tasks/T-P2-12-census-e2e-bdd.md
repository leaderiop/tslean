---
id: T-P2-12
title: "End-to-end census and BDD scenarios for translate/verify"
phase: P2
lane: translate
status: review
owner: claude-impl-p212
claimed_at: 2026-09-30T14:00:00Z
size: M
priority: normal
depends_on: [T-P2-10, T-P0-13]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - ".reports/tsl/census/**"
  - "features/ts_lean_verify.feature"
  - "features/ts_lean_verify.steps.test.ts"
  - "spec/traceability.md"
  - "spec/README.md"
  - "features/step-definitions/VerifySteps.ts"
  - "features/README.md"
  - "scripts/tsl-census-e2e.mjs"
  - "tests/tsl-census-e2e.test.ts"
  - "packages/cli/src/main.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "packages/cli/test/main.test.ts"
kpis: [TSL-C1, TSL-M1]
adrs: []
evidence: []
ccr: CCR-EL-172
---

# T-P2-12 — End-to-end census and BDD scenarios for translate/verify

> **Status:** `review` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-10](T-P2-10-cli-verify-report.md), [T-P0-13](../../P0-front-end/tasks/T-P0-13-census-v2.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md), [T-P6-02](../../P6-generality/tasks/T-P6-02-generality-census.md), [T-P2-17](T-P2-17-p217-normative.md)

## Goal

`tsl-census.mjs --translate` reports, per qadi declaration: extracted → translated → Lean-typechecked (per-module `lake env lean` with failures attributed to declarations via source maps). BDD scenarios cover `verify` (a proved property; a broken proof reported at a TS line; an ill-typed file refused).

## Why

TSL-C1 end to end (not just front-end) and TSL-M1 (gain per capability commit) are the headline product numbers. The scenarios anchor the user-visible contract.

## Read first

- `scripts/tsl-census.mjs` (T-P0-13)
- `features/` conventions

## Deliverables

- the census flag + a report
- the feature + steps + REQ ids + a CCR row

## Instructions

1. Per-declaration Lean checking: translate the module, then compile it. A failing module marks the declarations whose Lean decls appear in the error ranges (via the source map) as `lean-failed`.

## Acceptance criteria

- [x] with qadi present: the e2e census numbers are reported and deterministic
- [x] `pnpm vitest run features/ts_lean_verify.steps.test.ts` passes
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Compiling 42 qadi modules can be slow. Cache by TSIR content hash.

## Out of scope

- Improving coverage

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-30T15:10Z · claude-impl-p212 · in-progress → review
- Did: (1) `node scripts/tsl-census.mjs --translate` (`scripts/tsl-census-e2e.mjs`): qadi core through the REAL CLI — `ts-lean extract --project packages/core/tsconfig.src.json --json` (every declaration outcome) and `ts-lean verify --project … --namespace TsLeanQadi` (extract → translate → `lake build` in the generated workspace; build failures located and attributed to TS declarations through the source maps by verify itself), then `lake build --no-build <Root>.<M>` per module. Per declaration: extraction → translation → `lean-checked` / `lean-failed` (error attributed through the source map; unattributable module errors fail the whole module; after a passing build, missing from the environment or located by an audit finding) / `lean-blocked` (imported module failed, or it refers transitively through TSIR refs to a declaration that did not check) / `not-reached`. Cross-checks (extract vs verify refusals, a lake-built module with an error) abort the census instead of writing numbers. Output `.reports/tsl/census/qadi-e2e.json` (no timestamps/absolute paths). Cache: the workspace persists in qadi's `node_modules/.cache/tsl-census/e2e`, Lake's content-hash traces skip unchanged modules (the task's pitfall). Whole-project extraction now runs clean on qadi (1.8 s, 0 panics, 0 TS errors with qadi's own tsconfig; the per-file worker census `qadi.json` is unchanged and keeps its own numbers, noted in the e2e header). (2) BDD-F13 `features/ts_lean_verify.feature` (REQ-EL-012, BDD-S41..S45) + `VerifySteps.ts` + runner: PROVEN kernel-checked theorem about `v:index.ts#double`; broken proof → exit 1, build failure at `index.ts:1:1 (v:index.ts#double)`; `sorry` → UNPROVEN (`sorryAx`), audit fail at the TS line; ill-typed → exit 2, TSL-E001 at `index.ts:4:14`, other steps skipped, no TSIR; no proof library → exit 0, nothing claimed. (3) CLI bug found and fixed: `packages/cli/src/main.ts` called `process.exit` with piped stdout still queued — `extract --json | …` was truncated at 64 KiB multiples (qadi: 131072 of 315464 bytes). Now drains stdout/stderr first; `packages/cli/test/main.test.ts` red before (65536 bytes), green after.
- Touches added (front matter): `scripts/tsl-census-e2e.mjs`, `tests/tsl-census-e2e.test.ts`, `features/step-definitions/VerifySteps.ts`, `features/README.md` (execution table: F12 + F13 rows), `packages/cli/src/main.ts`, `packages/cli/src/node-cli.d.ts`, `packages/cli/test/main.test.ts`. None held by an in-flight task (T-P2-50, T-PS-20, T-P2-44, T-P3-14 checked).
- Census (qadi @ dd4d2479, `packages/core/tsconfig.src.json`): **29/564 declarations extract, translate and Lean-typecheck — TSL-C1 end to end 5.14 %**. 564 outcomes: 37 extracted, 136 type-only, 39 re-exports, 352 refused by the front end. Values: 37 → 31 translated (6 refused by the translator: TSL-E502 ×5, TSL-E507 ×1) → 29 lean-checked, 1 lean-failed (`v:src/Evaluate.ts#MAX_RELATIONSHIP_DEPTH`: `TsLeanQadi/Src/Evaluate.lean:28:45: Unknown identifier DEFAULT_MAX_DEPTH`), 1 lean-blocked (`clampRelationshipDepth`, reads it). Types: 41 of 136 in TSIR, all 41 lean-checked; 81 synthesized types, all lean-checked. Lean modules 41/42 built, 1 failed (Src.Evaluate), 0 blocked. Verify verdict fail (build), audit/theorems skipped.
- Wrong behaviour found: the lean-failed row is a translator bug — a reference to another module's constant (`{k:"var", ref:"v:<other>#X"}`) is emitted unqualified and its module not imported (`moduleDependencies` follows only calls). Minimal 2-module repro recorded; filed **T-P2-55** on main (`a37469db`, depends on T-P2-50 which holds expr.ts/emit.ts). The census reports it as lean-failed (not papered over). Also filed nothing else; TSL-E502 constant initializers are existing refusals.
- CCR: CCR-EL-172 — spec/README 1.174, EL-RTM (traceability) 1.3 (REQ-EL-012 §5 row, §4 test rows, INV-EL-010 test column), EL-FEAT 1.3. Expect a rebase renumber of 1.174.
- Acceptance: `node scripts/tsl-census.mjs --translate` → 29/564 (5.14 %), ~11 s warm / ~19 s cold; three runs (warm, warm, cold with the cache deleted) byte-identical (`cmp`). `pnpm vitest run features/ts_lean_verify.steps.test.ts` → 5 passed (~85 s). `pnpm vitest run features/ts_lean_extract.steps.test.ts tests/tsl-census-e2e.test.ts packages/cli/test/main.test.ts packages/cli/test/extract.test.ts` → green (census unit tests: attribution, module-level/unlocated failures, post-build missing/audit, inconsistency aborts; integration: a clean 2-module project all lean-checked, byte-deterministic).
- Gates: `pnpm check` → exit 0 (159 files, 4240 tests; git tree clean afterwards); `pnpm tsc -p packages/tsconfig.json` → 0; `node spec/scripts/check-registries.mjs` (5 OK), `check-links.mjs` (176 OK), `check-ccr.mjs` (OK), `check-dod-table.mjs` (agree) ; `node scripts/check-plan.mjs` → 263 tasks valid.
- Open: TSL-M1 (gain per capability commit) needs census replays across commits; this task provides the e2e count (baseline 29 at this branch). The front census `qadi.json` (per-file, 41/558) was not regenerated (out of scope).
