---
id: T-TRK-03
title: "Remove the test-side waste of `pnpm check`: duplicate corpus gate, fixed oracle waits, sequential kill-timeout children"
phase: TRK
lane: process
status: claimed
owner: impl-trk03
claimed_at: 2026-10-10T20:21Z
size: M
priority: normal
depends_on: [T-PIPE-06, T-TRK-02, T-OUT-07]
human_gate: null
touches:
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "scripts/gen-loop-examples.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01, D-11]
findings: [T4]
fulfils: []
relates: [T-TRK-01, T-TRK-02]
---

# T-TRK-03 — Remove the test-side waste of `pnpm check`

> **Split from T-TRK-02 (2026-10-04, PROTOCOL §6.5).** T-TRK-02 carries the infrastructure (vitest projects, known-failures ratchet, pooled steps, load cap) and has no dependency, so it can land now. This task carries the deliverables that edit files other open tasks own (`packages/cli/test/verify.test.ts`: T-PIPE-04, T-CLAIM-02; `packages/translate/test/oracle.test.ts`: T-VAL-05, T-RUN-01, T-OUT-01, T-PIPE-06; `scripts/gen-loop-examples.mjs`: T-OUT-02), so the tracker's V8 rule orders it after T-PIPE-06, whose dependency closure holds all of them. It also waits for T-TRK-02 (the pool helper, the vitest projects and the baseline report it measures against). It is the original task's deliverables 2 and 3 and the `gen-loop-examples.mjs` and `axiom-audit.test.ts` parts of deliverable 4, with their instructions, tests, acceptance and pitfalls moved unchanged.

## Goal
After this task the three biggest remaining test-side wastes of `pnpm check` are gone, without weakening any gate: the corpus gate runs once in `verify.test.ts`, `oracle.test.ts` no longer waits a fixed 20 s on every divergent request, and step 53 runs its four divergence children concurrently. The vitest floor with file parallelism (about 3–5 min, set by `verify.test.ts` at 282 s serial) goes down accordingly.

## Why
All numbers are **measurements on a shared, loaded machine** (load average 7–80 on 12 cores) unless marked ESTIMATE, from the expert reports of 2026-10-04 (`PERF-vitest.md`, `PERF-steps.md`, `PERF-process.md`, copied into T-TRK-02's Why; repeated here so the task stands alone).
- `verify.test.ts` is 282 s serial and the floor of the parallel vitest run. `verify.test.ts:66-76` runs `verify --gate` on the corpus twice (one gate = 24 s warm, about 18 s of it audit/kernel replay, which check-steps 49/72/74–78 already do). The scratch-proof tests (`:141-295`) pay for audits of `TsLeanCorpus`/`TsLeanProofs` they do not exercise.
- `oracle.test.ts` waits a fixed 20 s on every divergent request (lines 322, 366, 451) though the Node side gives up at 3 s: about 100 s of pure waiting (ESTIMATE from reading the code). The file takes 148.3 s.
- Step 53 sleeps 4 x 5 s sequentially (`scripts/gen-loop-examples.mjs:154-190`, step 20.9 s).
- `axiom-audit.test.ts:378` ("the repository's TsLean library passes") audits the exact tree that check-steps 51/52 audit (T-TRK-02 reduced that to one audit).

## Findings addressed
- **T4, the test-side part:** T-TRK-02 closes the infrastructure part; with this task T4 is closed. T-TRK-EXIT depends on both.

## Decision
- **D-01** (federation): plan-tooling task of the TRK epic; it adds no rule and changes no `.plan` process text.
- **D-11** (regenerated artifacts): `packages/cli/test/verify.test.ts` is the staleness gate of `packages/cli/test/golden/corpus.report.digest.json`. Deliverable 1 keeps that gate exactly as strong (the digest assertion stays; the generator command in D-11 still works).

## Read first
- `packages/cli/test/verify.test.ts:66-76` (corpus test) and `:141-295` (scratch-proof tests); `packages/translate/test/oracle.test.ts:315-409, 440-590`; `packages/drt/test/run.test.ts:184` (the retry-with-a-longer-budget test and `timeoutMs: 5000`, the pattern to copy; this file is **not** edited).
- `scripts/gen-loop-examples.mjs:154-190`.
- `packages/cli/test/axiom-audit.test.ts:378` ("the repository's TsLean library passes").
- `.tasks/decisions/D-11-regenerated-artifacts.md`; `.plan/PROTOCOL.md` §6 step 5, §7.
- T-TRK-02's deliverables 1–2 (projects, `scripts/lib/check-pool.mjs`) and its handoff baseline (serial vitest JSON report, per-step times).

## Deliverables
1. **`packages/cli/test/verify.test.ts`.** Remove the duplicate `verify --gate` of the corpus test (`:66-76`): the determinism assertion is kept, but the second run is the cheapest that still proves byte-identical reports (for example `verify --gate` once plus one rerun that skips the audit/kernel replay if `verify` can do so without a source change; if a source change is unavoidable it goes in a follow-up, not here: see Out of scope). Remove the audit/replay duplication with the check-steps: the scratch-proof tests that only need the build verdict stop paying for the `TsLeanCorpus`/`TsLeanProofs` audits they do not exercise, and `axiom-audit.test.ts:378` ("the repository's TsLean library passes") is dropped because steps 51/52 audit that exact tree (keep the synthetic-bypass tests). The corpus digest golden assertion stays.
2. **`packages/translate/test/oracle.test.ts`.** Shorten the fixed 20 s waits (`:322`, `:366`, `:451`) to about 5 s, with one retry at the longer budget on a timeout, as `packages/drt/test/run.test.ts:184` does. An "agree" case must never be turned into a timeout verdict by the shorter budget: the retry applies only to the first attempt, and a second timeout on an agree case fails the test. Divergent cases keep treating a timeout as the expected outcome. The `lake build tsl-oracle` in `beforeAll` and the 300 s test limits stay.
3. **`scripts/gen-loop-examples.mjs`** (step 53): run the four divergence children (`DIVERGENCE_CHECKS`) concurrently with `spawn` (the pool helper `scripts/lib/check-pool.mjs` of T-TRK-02 may be used); keep the 5 s kill timeout and the "started"/no-"ok"/no-status assertions per child.
4. **Other duplicate-audit dedupe in `packages/cli/test/axiom-audit.test.ts`** is limited to the removal named in deliverable 1 (`:378`). Any further dedupe found in that file is only made if it removes a case whose exact tree a check-step already audits and a mutation proves the same bypass tests still fail; otherwise it is listed in the handoff as a follow-up.

## Interface
No new interface. Test files and one script change; the observable contracts are the same pass/fail sets as before (see Acceptance).

## Instructions
1. Re-read T-TRK-02's handoff baseline. Record a serial `oracle.test.ts` and `verify.test.ts` timing (with `uptime`) before editing.
2. Deliverable 3 (`gen-loop-examples.mjs`), then prove the same pass/fail with a mutation (see Acceptance).
3. Deliverables 1 and 2 (test-side dedup and waits), each with its mutation proof.
4. Re-run the full suite in the parallel mode (as T-TRK-02 deliverable 1) three times and record the wall time against T-TRK-02's measurement; regenerate the trackers (`node scripts/check-plan.mjs --write` if T-TRK-01 has merged, else `node .tasks/tracker.mjs --write`).

## Tests replaced (deleted / moved)
- **New at the interface:** none (the mutation proofs are run by hand and recorded in the handoff).
- **Deleted (waste once the duplicates are gone):** the second `verify --gate` of the corpus test; `axiom-audit.test.ts` "the repository's TsLean library passes" (steps 51/52 audit that tree); the repeated audit of `TsLeanCorpus`/`TsLeanProofs` in the scratch-proof `verify` tests that do not exercise it.
- **Kept unchanged (regression guards):** the byte-determinism assertion of the corpus test; the digest golden assertion; every synthetic-bypass test in `axiom-audit.test.ts`; the `lean-toolchain.test.ts` seam test; `packages/drt/test/run.test.ts` entirely; all Gherkin steps files.

## Acceptance criteria
- [ ] Corpus gate mutation (deliverable 1): break one proof in `proof/TsLeanProofs` and, separately, seed an axiom in `lean/TsLeanCorpus`; the **same** set of tests that failed before the change (`verify.test.ts` corpus and scratch-proof tests, `axiom-audit` bypass tests) fail after it. Record both lists in the handoff. `verify.test.ts` still contains the determinism assertion and the digest assertion (`rg -n "digest" packages/cli/test/verify.test.ts` → present).
- [ ] Oracle waits (deliverable 2): `oracle.test.ts` passes 5 times in a row, at least twice at load above 10 (record `uptime`); its wall time is below 90 s (from 148.3 s); a mutation that makes one "agree" case time out fails the test (the retry does not hide it).
- [ ] Step 53 (deliverable 3): `node scripts/gen-loop-examples.mjs --check` takes at most 8 s (from 20.9 s) and fails when `forever(1)` is mutated to return.
- [ ] The full parallel vitest run passes with the same sorted `(file, fullName, status)` set as T-TRK-02's baseline minus the deleted tests, the only failures still the listed known failures; wall time is reported against T-TRK-02's parallel measurement.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0 (before T-TRK-01 merges: `node .tasks/tracker.mjs` exits 0)

## Pitfalls
- **Timings are noisy.** The figures above were taken at load 7–80 on a shared machine; "ESTIMATE" figures are not measurements. Re-measure, record `uptime`, and do not tune the targets to one quiet run.
- **An "agree" case must never become a timeout verdict** because of the shorter budget: retry once at the longer budget, then fail. Do not lower any existing timeout elsewhere, and keep sub-second instances where a test asserts timing (load-flake budgets already exist: `record-field-accounting.test.ts:58`, `check-isolation.test.ts:70`).
- **Do not weaken the corpus gate.** Fewer audits in the scratch-proof tests must not let a broken proof or a seeded axiom through: the mutation proof of the Acceptance is the evidence, not the reading of the code.
- **D-11.** The corpus digest golden is a regenerated artifact; keep the generator command of D-11 working and never hand-edit the digest.
- **`vitest related` / `--changed` cannot see CLI-spawning tests** (`verify.test.ts`, `oracle.test.ts` run `packages/*/src` through child CLIs); see T-TRK-02's Pitfalls.
- **Shared files (the reason this task is last).** Every open `.tasks` task that touches `verify.test.ts` (T-PIPE-04, T-CLAIM-02), `oracle.test.ts` (T-VAL-05, T-RUN-01, T-OUT-01 via `packages/translate/test/**`, T-PIPE-06) or `gen-loop-examples.mjs` (T-OUT-02) is in the dependency closure of T-PIPE-06 (V8), so `depends_on: [T-PIPE-06, T-TRK-02]` orders this task after all of them. Rebase onto their final form before editing; their tests change those files' contents (the line numbers above are on main @ 32ae9cee and will have moved). If an edge looks wrong when you claim, raise it under PROTOCOL §10; do not drop it.
- **DoD traceability.** Step modules and titles are not touched by this task; if `gen-loop-examples.mjs` output text that the DoD table quotes changes, update the table in the same commit (`spec/scripts/check-dod-table.mjs`).

## Out of scope
- Anything T-TRK-02 delivers: vitest projects, the known-failures ratchet, pooled `check(...)` steps, step 14 pooling, the duplicate `TsLean` audit in steps 51/52, the slot semaphore, disk guard and per-worktree TMPDIR, the Knobs README.
- A source change to `verify` to make a cheaper determinism rerun possible (a follow-up), running `verify.test.ts` against recorded toolchain answers (PERF-steps D7, about 88 s, needs design work), sharing one built Lake workspace per file (ESTIMATE 30–60 s, medium effort).
- Protocol changes (tiered checks, landing queue, ledger by tree hash); editing `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
