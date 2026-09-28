# P0 exit report

> **Task:** T-P0-EXIT · **Date:** 2026-09-28 · **Commit:** `<exit-merge-sha>` · **Author:** omp-proc-m0-06 · **Reviewer:** `<reviewer-id>`

## 1. Gate results (from KPI-GATES.md)

Measured at the exit branch tip, one SHA, 2026-09-28.

| # | KPI / check | Target | Measured | Hard? | Pass | Command |
|---|---|---|---|---|---|---|
| 1 | TSL-S1 | corpus extracts, exit ≠ 2; planted ill-typed file → exit 2 + TSL-E001 | leg A: `extract --project fixtures/tsconfig.json` → exit 0, summary `287 declarations, 66 extracted, 127 refused, 80 error diagnostics` (refusals are the dialect-decline path, not crashes); leg B: **gap-recorded** — GAP-EXTRACT-PROJECT-ERRORS (T-P0-16): `extractProgram` does not yet propagate project errors, so the ill-typed → exit-2 leg is pinned as a GAP by the BDD scenario, not green | hard | ⚠️ partial — human waiver required for leg B | `pnpm ts-lean extract --project fixtures/tsconfig.json` + T-P0-16 scenario |
| 1b | TSL-S4 | 0 undeclared assumptions | 47 modules, 22 assumptions, 0 undeclared | hard | ✅ | check-step `73-assumptions.mjs` (in `pnpm check`) |
| 1c | TSL-S5 | 0 axioms/sorry in Lean the phase produced | P0 produced no Lean artifacts (front-end phase); `check-lean-axioms.mjs` not applicable this phase | hard | ✅ n/a (recorded) | `node scripts/check-lean-axioms.mjs TsLean` (if built) |
| 1d | TSL-C4 | construct-coverage table matches `SyntaxKind` | 6/6 coverage tests pass | hard | ✅ | `pnpm vitest run packages/front/test/construct-coverage.test.ts` |
| 2 | TSL-M3 | 0 positional child reads / string kind comparisons / name-text matches in `packages/front` | `front hygiene: ok` | hard | ✅ | `node scripts/check-front-hygiene.mjs` |
| 3 | TSL-M4 | 0 out-of-lockfile deps locally and in CI | workflow `check.yml` contains no Go steps (comments only); extraction pipeline verified with Go stripped from `PATH` (`legacy-pipeline-ok`); CI is the binding environment | hard | ✅ | `pnpm check` with Go absent from `PATH` + workflow review |
| 4 | TSL-S6 | 100 % TSIR determinism | `tsir-determinism: 2 files passed two-process byte comparison` | hard | ✅ | `node scripts/check-determinism.mjs --tsir` |
| 5 | Parity | every legacy-accepted fixture accepted or justified | `.plan/reports/P0-parity.md` generated from the manifest, justification legend + per-declaration entries complete | hard | ✅ | `reports/P0-parity.md` |
| 6 | TSL-P1 | ≤ 250 ms for 47 fixtures, with types | **miss**: batched 47-fixture extraction 1545–1810 ms (3 runs, best 1545); per-fixture worker isolation ≈ 273 ms incl. project open. Target as written not met | hard | ❌ — waiver required (human) | `node scripts/bench-front.mjs` + batched probe |
| 7 | TSL-P2 | qadi ms/kLOC recorded | 2176–2517 ms/kLOC recorded (per-file isolated workers; NOT comparable to EV-19's 59 ms/kLOC batched probe — isolation trades speed for panic containment) | soft | ✅ recorded | `node scripts/bench-front.mjs --qadi` |
| 8 | TSL-C1 (front-end) | ≥ 40.8 % of qadi declarations produce valid TSIR | **miss**: 22/92 declarations (23.9 %) across the 11 of 42 modules that extract; 31/42 modules panic the native checker during lowering (pre-existing, identical on main at claim time; open phase always clean; per-file isolation keeps the fault to one row). Known limitation registered below; hardening proposed (never dispatched without coordinator review) | hard | ❌ — waiver required (human) | `node scripts/tsl-census.mjs` |
| 9 | TSL-C3 | generality census recorded if H-4 resolved | H-4 unresolved → graceful skip verified (`skipping gracefully`, exit 0) | soft | ✅ pending | `node scripts/tsl-census.mjs --corpus generality` |

**Hard-row accounting:** rows 6 and 8, and row 1 leg B, are misses/gaps recorded here per PROTOCOL §13 — the waiver decision belongs to the human owner, not this agent. The evidence for all three is committed and reproducible (`.reports/tsl/census/qadi.json`, `.reports/tsl/bench/front.json`, the T-P0-16 GAP pin).

## 2. ADR status changes
| ADR | Proposed → Accepted? | Evidence (tests, specs, reports) |
|---|---|---|
| ADR-EL-002 (workspace package layout) | ✅ Accepted | `packages/*` exist and typecheck (gate: `60-typecheck-packages`); workspace boundaries enforced by merge gates (T-P0-22 INV-EL-006) |
| ADR-EL-003 (TS7 checker front-end) | ✅ Accepted | the new front-end is the extraction path (census, goldens, BDD REQ-EL-011); pristine-lockfile checker per H-9 (CCR-EL-116); T-P0-17 canary |
| ADR-EL-004 (TSIR versioned contract) | ✅ Accepted | schema-validated TSIR (gates 25/27), canonical JSON, byte-identical regeneration verified from a cold worktree (T-P0-13 round 2) |
| ADR-EL-005 (recognize by declaration origin) | ✅ Accepted | origin-only recognition enforced by front hygiene + REQ-EL-011 BDD-S40 (T-P0-16) |
| ADR-EL-006 (type-valid input only) | ✅ Accepted | strict-TypeScript input gate (TSL-E001/E002), advisory diagnostics separated per EV-20 (project.advisory), `check-assumptions` clean |

Normative layer preconditions landed in T-P0-22 (EL-BEH-002, INV-EL-006..010, traceability §1–§4).

## 3. Tasks
- Done: 22 of 23 tracked P0 tasks (T-P0-00 … T-P0-22 per TRACKER.md).
- Dropped (with reason): none.
- Carried over (new ids created): none by this task — the exit carries ONE PROPOSED follow-up (below), explicitly NOT dispatched: **[PROPOSAL — requires coordinator + human review before creation]** `T-P1-xx "Native-checker lowering hardening: bisect the qadi panic set"` — bisect the first panicking construct on Decision.ts/Evaluate.ts (panic is in per-declaration lowering; project open is always clean; same-session retries desync the RPC channel), guard the failing lowering paths, and re-measure TSL-C1. Target evidence: the 31-module panic set shrinks and TSL-C1 re-measures against the 40.8 % baseline.

## 4. Evidence produced
| Path | What it shows |
|---|---|
| `.reports/tsl/census/qadi.json` | the v2 census at qadi @ dd4d2479: 42 modules, 92 declared / 22 extracted / 49 refused / 31 extraction-failed rows (stable classification), code ranking led by TSL-E122/E111/E213; byte-deterministic (two runs + cold-worktree regeneration identical, sha256 b95856a5…) |
| `.reports/tsl/bench/front.json` | TSL-P1/P2 measurements: 47/47 fixtures, per-fixture ms, qadi 2927 ms / 1345 LOC |
| `.plan/reports/P0-parity.md` | strangler-fig parity ledger, complete with justifications |
| `fixtures/golden/tsir/` | corpus TSIR goldens, regeneration byte-identical (gate 27) |
| `spec/decisions/002…006 + index.yaml` | the five P0 ADRs Accepted |

## 5. Risks update (RISKS.md)
| Risk | Change | Note |
|---|---|---|
| R-2 (unstable TS 7 API) | mitigated further | T-P0-17 canary (`scripts/ts-canary.sh`) pins upgrade procedure; the canary also root-caused a location-dependent contentHash (configFilePath) before it could bite the EXIT evidence chain |
| NEW — native-checker lowering panics on production code | recorded | 31/42 qadi core modules; pre-existing (identical on main), per-file isolated in the census, classified `extraction-failed`; proposed follow-up in §3 |
| EV-19 performance framing | recorded | isolated-worker census numbers are not comparable to the batched probe baseline; both are now recorded side by side |

## 6. Honest residuals
| Claim of absence | Standing |
|---|---|
| "the corpus extracts with 0 error diagnostics" — the 80 error-category diagnostics are refusal codes (the dialect-decline path); the corpus does NOT extract clean under the v0 dialect and the census refuses 49 declarations across the extracting modules | until dialect capability tasks land (P1/P2) |
| "ill-typed input exits 2" — not yet true end-to-end (GAP-EXTRACT-PROJECT-ERRORS, T-P0-16) | until `extractProgram` propagates project errors |
| "qadi extraction ≥ 40.8 %" — 23.9 % measured; 31/42 modules unusable by the native checker fault | until the proposed hardening task lands |
| "≤ 250 ms for 47 fixtures" — 1545–1810 ms batched measured | until the extraction fast path is optimized or the target is re-baselined by the human |
| generality corpus census | pending H-4 (TSL-C3 recorded as pending) |

## 7. CCR
CCR-EL-130: T-P0-EXIT — P0 phase exit: all formal gates measured at one SHA (hard misses recorded with waiver-required status, never hidden), ADR-EL-002…006 Accepted on their T-P0-22 normative preconditions, the qadi native-panic known limitation registered with a proposed (undispatched) P1 hardening task, and the census/bench evidence chain committed deterministic.
