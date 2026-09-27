# M0 exit report

> **Task:** T-M0-EXIT · **Date:** 2026-09-27 · **Commit:** `5c32c0f` · **Author:** omp-proc-m0-06 · **Reviewer:** pending (assigned at review)

## 1. Gate results (from KPI-GATES.md)

All rows measured at commit `5c32c0fb1eb4b991f1df1fe59b3733f48c491d7e` (main tip `5c32c0f`), 2026-09-27, in worktree `../tsl-T-M0-EXIT`.

| # | KPI / check | Target | Measured | Hard? | Pass | Command |
|---|---|---|---|---|---|---|
| 1 | Fixture typecheck gate live | runs in `pnpm check`; baseline allowlist ≤ 10 and shrinking | `fixture-types: 0 diagnostics in 0 files; baseline matches`, exit 0 — runs as check-step 12; the baseline was shrunk to EMPTY by T-M0-05 (CCR-EL-102) and all 47 `fixtures/apps/*.ts` are type-valid | hard | ✅ | `node scripts/check-fixture-types.mjs` |
| 2 | TSL-S6 determinism gate live | 100 % byte-identical double run | `determinism: 47 fixtures passed two-process byte comparison` + `qadi census: deterministic (64753 JSON bytes)`, exit 0 — runs as check-step 14 (CCR-EL-099) | hard | ✅ | `node scripts/check-determinism.mjs` |
| 3 | Live soundness gaps | sort order fixed (EV-11); `===` audited; number model declared as an assumption | T-M0-06 `done` (ASM-NUM-NAT declared + report-validator gate, CCR-EL-110), T-M0-07 `done` (`mergeSort utf16Le`, CCR-EL-111), T-M0-08 `done` (E027 object-identity refusal, CCR-EL-112) — front matter at `5c32c0f` | hard | ✅ | front matter of the three task files |
| 4 | Workspace skeleton | `pnpm test` runs package smoke tests; package typecheck passes | Vitest `60 passed (60)` files / `340 passed (340)` tests; `tsc -p packages/tsconfig.json` clean; `pnpm check` exit 0 | hard | ✅ | `pnpm check` |
| 5 | ADR-EL-001…017 authored with status Proposed; registries/links/ccr green | 17 ADR files present, all Proposed at measurement; `check-registries: 5 registries OK`, `check-links: 148 active links OK`, `check-ccr: 114 registered, 114 cited, coverage OK`, all exit 0. ADR-EL-001's flip to Accepted is this exit's own act (§2 below); the other 16 stay Proposed for their phase exits | hard | ✅ | `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` |
| 6 | Plan lint | tracker regenerates identically | `check-plan: 148 tasks valid` (exit 0); two consecutive `check-plan --write` runs produce a byte-identical `TRACKER.md` (`cmp` clean) | hard | ✅ | `node scripts/check-plan.mjs` ×2 with `--write` |

**ADR-EL-001 enforcement evidence (the phase's own decision):** `idiom-freeze: within baseline (SUB-R rules 129/129, extract.ts 5108/5108 lines, codes 32/32)` — check-step 13 (T-M0-15, CCR-EL-113) over `scripts/idiom-freeze-baseline.json` (frozen at `abe2d6f` per H-2; the adjustments ledger records T-M0-08's E027 soundness fix as the first sanctioned baseline adjustment).

## 2. ADR status changes

| ADR | Proposed → Accepted? | Evidence (tests, specs, reports) |
|---|---|---|
| ADR-EL-001 (grow by constructs, never project-specific idioms; idiom rounds frozen) | **Yes** — qualified status per template T-5: `Accepted — process decision; enforced by the idiom-freeze ratchet (T-M0-15, check-step 13)` | Human-owner approval at H-2 from `abe2d6f` (DECISIONS-NEEDED resolution log); enforcement: `scripts/idiom-freeze-baseline.json` + check-step 13 green in every `pnpm check` since T-M0-15; gate row 3's soundness fixes are the sanctioned carve-out, recorded as baseline adjustments (CCR-EL-112/113); registered as CCR-EL-115 (spec/README revision 1.120) |
| ADR-EL-002…017 | No — stay `Proposed` | Their accepting phase exits are P0-EXIT (003/005/006 + 002/004), P1-EXIT (007–011), P2/P3/P4/PS/P5/P7 exits per the catalogue |

## 3. Tasks

- Done: T-M0-00…T-M0-18 — every M0 task in TRACKER is `done` except this exit task (`review`). Includes the three soundness-gap tasks (06/07/08), the process set (01/02/03/04/09/10a-c/12/13/14), the workspace (11), the ratchet (15), planned gates (16), review (17), and review-filed hygiene (18).
- Dropped (with reason): none.
- Carried over (new ids created): **T-M0-19 — Settle the committed-dashboard generatedAt tension** (S, legacy, `todo`): the committed `extraction-dashboard.json` / `qadi-census.json` carry a wall-clock `generatedAt` that changes on every regeneration — flagged during T-M0-08, recorded here as an observation with two dispositions (schema fix: drop `generatedAt` from committed JSON or pin it to the measured commit; or stop-tracking). Recommended: the schema fix.

## 4. Evidence produced

| Path | What it shows |
|---|---|
| `.plan/reports/M0-baseline.md` (existing, T-M0-01) | the baseline this exit re-measured: corpus 47 apps / 46 proofs, qadi `dd4d247`, CCR-EL-090 high-water, 226/554 = 40.79 % |
| `.plan/reports/M0-exit.md` (this file) | every M0 gate row measured at `5c32c0f` |
| `spec/decisions/001-grow-by-constructs-not-idioms.md` + `spec/decisions/index.yaml` | ADR-EL-001 Accepted (qualified) |
| `spec/README.md` revision 1.120 | CCR-EL-115 registration |
| `scripts/idiom-freeze-baseline.json` + `scripts/check-steps/13-idiom-freeze.mjs` (T-M0-15) | the enforcement mechanism the Accepted status leans on |
| `.reports/data/extraction-dashboard.json` (committed, CCR-EL-112) | positive 32/32 extracted+Lean-compiled, negative 36/36, 0 misfires |

## 5. Risks update (RISKS.md)

| Risk | Change | Note |
|---|---|---|
| Legacy pipeline growth past the freeze | **Closed for M0** | ratchet gate (step 13) enforces mechanically; adjustments require an in-commit reason |
| `tsgoparse` Go bridge + pinned TypeScript clone (P-9/EV-01, TSL-M4) | Unchanged — by design | CI is now pinned (go 1.27, TS tree, `.node-version` per T-M0-14); full removal is T-P0-15's deliverable, re-measured at P0-EXIT |
| Committed JSON regenerates with a fresh `generatedAt` | Open → T-M0-19 | standing drift-vs-commit tension; disposition recommended in the task |

## 6. Honest residuals

| Claim | Status | Why |
|---|---|---|
| TSL-C1 real-code extraction re-measured | **223/554 = 40.3 %** (was 226/554 = 40.79 % at the baseline census; qadi pinned `dd4d247`) | the −3 declarations / +4 E027 refusals are the sanctioned object-identity soundness fix (CCR-EL-112) — the ADR's own carve-out working, not idiom decay; TSL-C2 whole-module rate unchanged at 8/42 |
| TSL-M1 gain per change | 0 idiom rounds since `abe2d6f` | the +0.75-declarations-per-commit pattern is what the freeze stopped; the ratchet, not a census delta, is now the evidence |
| TSL-M2 idiom share / M3 fragility trio | legacy values frozen (extract.ts 5108 lines; 323 `.kind ===`-style reads across legacy src) | M3 = 0 is a `packages/front` target (P0-EXIT hard row); the legacy counts exist only until P7 deletes them |
| TSL-M4 out-of-lockfile deps | tsgoparse Go bridge + pinned TS clone still required | retirement owned by T-P0-15 (CI aligned and pinned by T-M0-14) |
| TSL-P1 / TSL-P2 bench scripts | not built in M0 | they are P0 deliverables (`bench-front.mjs` / `tsl-census.mjs --bench`, T-P0-EXIT rows 6–7); the research values (376 ms; ≈59 ms/kLOC) stand as the baselines those gates measure against |
| Fresh census/dashboard artifacts | not committed by this exit | regenerating them rewrites `generatedAt` (not in this task's touches) — numbers recorded here instead; disposition owned by T-M0-19 |

## 7. CCR

CCR-EL-115: ADR-EL-001 Accepted at the M0 exit — process decision approved at H-2, enforced by the idiom-freeze ratchet; all hard M0 gate rows green at `5c32c0f`; baseline deltas recorded (extraction 40.79 % → 40.3 % entirely from sanctioned E027 soundness refusals; freeze holding). Registered at spec/README revision 1.120; cited in `spec/decisions/001-grow-by-constructs-not-idioms.md`.
