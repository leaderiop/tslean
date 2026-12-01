---
id: T-TRK-39
title: "node scripts/run-check.mjs --step <name>... runs only the named check-step modules as a PARTIAL run (exit 3 unless TSL_PARTIAL_OK=1), and PROTOCOL §7's pre-review gate names it instead of the one-line import workaround"
phase: TRK
lane: process
status: done
owner: wf18-impl-T-TRK-39
claimed_at: 2026-12-01T04:34Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/run-check.mjs"
  - "tests/run-check-known-failures.test.ts"
  - "scripts/check-steps/README.md"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T39]
fulfils: []
relates: [T-TRK-02, T-TRK-20]
---

# T-TRK-39 — `run-check.mjs --step <name>...`: run named check-steps as a PARTIAL run

> **Filed 2026-12-01 under PROTOCOL §6 step 5** by the plan-hygiene agent (`[wf17-hygiene]`) on `main` @ 7f022380, from the §7 amendment of that commit. **Checked first (V8/V10):** no open `.tasks` task lists `scripts/run-check.mjs`, `tests/run-check-known-failures.test.ts` or `scripts/check-steps/README.md` in `touches` (T-TRK-09 and T-TRK-29 name them in prose only). Two open `.tasks` tasks list `.plan/PROTOCOL.md`: T-TRK-10 (which gains a `depends_on` edge on this task in the filing commit, so this task lands first, as T-TRK-27, T-TRK-28, T-TRK-30 and T-TRK-32 did) and T-TRK-20 (which depends on T-TRK-10, so it is ordered after this task through it). No claimed, in-progress or in-review `.plan` task lists any of the four paths. T-TRK-EXIT depends on this task.

## Goal
`node scripts/run-check.mjs --step <name> [<name>...]` runs exactly the named `scripts/check-steps/*.mjs` modules, in the order given, through the same `runCheckStep` path `pnpm check` uses, and nothing else. Like `--vitest-only` and `--ratchet-report`, it is a **PARTIAL** run: it prints the `PARTIAL RUN` banner, exits 3 when every named step passes (0 under `TSL_PARTIAL_OK=1`), and exits non-zero when one fails. PROTOCOL §7's pre-review gate names this command, so an implementer stops pasting the one-line import workaround.

## Why
Commit 7f022380 amended PROTOCOL §7: the implementer no longer runs the full `pnpm check`; its pre-review gate runs "every check-step whose input the diff can change (`71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `75-lake-corpus`, `76-lake-proofs`), run one module at a time". `run-check.mjs` has no way to run one step (its modes today: the full run, `--vitest-only [file...]`, `--ratchet-report <file>`; usage comment at :46-52, `--vitest-only` at :512-519, `discoverCheckSteps` at :179, `runCheckStep` at :295-298). The orchestrator's wave prompts therefore hand every implementer this workaround:

```sh
node --input-type=module -e 'const m = await import(process.argv[1]); const s = await m.run(); if (typeof s === "number" && s !== 0) process.exit(s)' ./scripts/check-steps/<NN-name>.mjs
```

It bypasses what `pnpm check` does around a step: the per-run `TMPDIR` under `.reports/tmp/check-<pid>` (`setUpRunTmp`), the heavy-phase slot and disk guard (`enterHeavyPhase`, :359) that every step numbered < 10 or > 19 runs under, `mustPass`'s failure reporting, and the step's `title`. A step that throws or returns a non-number, or a step whose `run()` resolves to `false`, is judged differently by the workaround than by `mustPass`. A paste is also easy to get wrong in a handoff (quoting), and the §7 text does not say how to run "one module at a time".

## Findings addressed
- T39 (new): closed in full.

## Decision
- D-01: `.tasks` is a federated root of the plan; process tooling lives in `scripts/` and is gated by `pnpm check`. A partial run must never read as `pnpm check` passing (the T-TRK-02 rule behind exit 3 and `TSL_PARTIAL_OK`).

## Read first
- `scripts/run-check.mjs`: usage comment (:46-52), `partialOk`/`partialBanner`/`partialCode` (:214-255), `discoverCheckSteps` (:179), `runCheckStep` (:295), `enterHeavyPhase` (:359), the `--vitest-only` branch (:512-519) and the step bands (`staticSteps` 10-19, `heavySteps` the rest, :522-524).
- `scripts/check-steps/README.md` (the knobs table, :35 `TSL_PARTIAL_OK`; the partial-run section, :61-63).
- `tests/run-check-known-failures.test.ts` (already in `SPAWNING_TESTS`, `vitest.config.ts` :139): how it spawns `run-check.mjs` with and without `TSL_PARTIAL_OK` (:46-47, :154-166).
- `.plan/PROTOCOL.md` §7, the "pre-review gate" bullet (:156).

## Deliverables
1. `scripts/run-check.mjs`: a `--step <name> [<name>...]` mode, parsed before `discoverCheckSteps`'s full-run path, next to `--vitest-only`:
   - a name matches a discovered module by its file name with or without `.mjs` (`72-tsir-goldens`, `72-tsir-goldens.mjs`) and, if that is unambiguous, by its slug without the number (`tsir-goldens`); two modules share number 71 and two share 80, so the bare number is **not** accepted;
   - an unknown or ambiguous name exits 2 before any step runs, listing the discovered module names; `--step` with no name exits 2;
   - the named steps run in the order given, through `runCheckStep` (so `mustPass` judges them as in `pnpm check`), the heavy ones (number < 10 or > 19) after `enterHeavyPhase`, under the same per-run `TMPDIR`, which is removed at the end as in a full run;
   - it prints `run-check: PARTIAL RUN (--step <names>)` and finishes with `partialCode(0)` on success: exit 3, or 0 under `TSL_PARTIAL_OK=1`; a failing step exits with the usual failure code, with or without `TSL_PARTIAL_OK`.
   - the usage comment gains the line `node scripts/run-check.mjs --step <name>...  (PARTIAL: the named check-step modules only)`.
2. `tests/run-check-known-failures.test.ts` (no new test file, so no `SPAWNING_TESTS` change; if the implementer prefers a new file, it is classified per `tests/vitest-projects.test.ts` rule (d) and `vitest.config.ts` joins `touches` under §6.3): spawn `run-check.mjs --step` on a **cheap static step** (the cheapest module of the 10-19 band, measured and named in the handoff; or a scratch step directory, if `CHECK_STEPS_DIR` (:167, today a constant) is made injectable for the test; say which) and pin: exit 3 and the banner without `TSL_PARTIAL_OK`; exit 0 with `TSL_PARTIAL_OK=1`; exit 2 and the module list for an unknown name, for `--step 71` (ambiguous number) and for `--step` alone; a failing step exits non-zero with `TSL_PARTIAL_OK=1`; only the named step ran (no other `> check-step` line, no vitest phase).
3. `scripts/check-steps/README.md`: the partial-run section lists `--step` with the name rules and the exit codes; the `TSL_PARTIAL_OK` row names `--step`.
4. `.plan/PROTOCOL.md` §7, the pre-review gate bullet: "run one module at a time" becomes "run one module at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN-name>`" (one command per module; several names in one command are allowed but each is still judged on its own line of the output). No other §7 wording changes; the snippet lint of `scripts/check-plan.mjs` must still pass (the command is in prose, not an `sh` fence).

## Instructions
1. Implement Deliverable 1 by reusing `discoverCheckSteps`, `runCheckStep`, `enterHeavyPhase` and `partialCode`; do not copy their bodies.
2. Write the tests (Deliverable 2) red first against `main`'s `run-check.mjs` (`--step` is unknown there, so the full run would start: guard the red run with a short timeout or run it against a stub), then green.
3. Docs (Deliverables 3 and 4).
4. Mutations (each run once, then restore): (M1) drop the `partialCode` call so success exits 0 → the "exit 3 without TSL_PARTIAL_OK" case fails; (M2) accept the bare number → the `--step 71` case fails; (M3) skip the unknown-name check (run nothing, exit success) → the unknown-name case fails; (M4) run every discovered step instead of the named ones → the "only the named step ran" case fails; (M5) ignore a failing step's verdict → the failing-step case fails. Record each `mutation → killing test`.
5. Run the new mode on the real tree once for each of `72-tsir-goldens` and `74-corpus-lean` and record exit and wall time in the handoff (with `TSL_PARTIAL_OK=1`, expected exit 0 on `main`).

## Tests replaced (deleted / moved)
- **New at the interface:** the `--step` cases of `tests/run-check-known-failures.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** the `--ratchet-report` and `--vitest-only` cases of the same file; `tests/check-plan.test.ts` (snippet lint over PROTOCOL); `tests/check-dod-table.test.ts`.

## Acceptance criteria
- [x] `npx vitest run tests/run-check-known-failures.test.ts` → exit 0, the new `--step` cases among the passes.
- [x] `node scripts/run-check.mjs --step 72-tsir-goldens; echo $?` → `PARTIAL RUN` banner, the step's `> check-step 72-tsir-goldens.mjs` line only, exit 3; with `TSL_PARTIAL_OK=1` → exit 0.
- [x] `node scripts/run-check.mjs --step 71; echo $?` and `node scripts/run-check.mjs --step no-such-step; echo $?` → exit 2, the module list printed, no step run.
- [x] Mutations M1 to M5 each killed, listed in the handoff.
- [x] `grep -n 'run-check.mjs --step' .plan/PROTOCOL.md scripts/check-steps/README.md` → a match in §7's pre-review gate bullet and in the README's partial-run section.
- [x] `pnpm check` exits 0 (reviewer, §9 step 5). The diff touches `scripts/**`, so §7 exception (a) applies: the implementer runs the full check once too.
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- Two modules share a number (`71-census-freshness`, `71-tsir-determinism`; `80-drt-pr`, `80-lake-oracle`): a bare number is ambiguous by construction, which is why it is refused.
- A step that needs the Lake build (49-53, 75-78, 80-82) is slow and takes the heavy slot; the tests must use a cheap static step, never a Lake step.
- `--step` must not reach the vitest phase or the ratchet: a partial run that also ran vitest would make the banner lie about what ran.
- `TSL_PARTIAL_OK=1` only maps the success exit 3 to 0; it must never turn a failing step into 0 (the existing "a failing partial run still exits 1" rule).

## Out of scope
- Changing which check-steps §7 lists, or the cheap gate set (T-TRK-20 owns the generator list).
- A `pnpm check --step` alias in `package.json` (a separate decision; the `--vitest-only` forward exists, adding one here would widen `touches`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T05:50Z · wf18-impl-T-TRK-39 · in-progress → review
- Did: `scripts/run-check.mjs --step <name>...` (PARTIAL). New `resolveNamedSteps` (file name with or without `.mjs`; unique slug; a bare number refused with "a bare number is ambiguous"; unknown/ambiguous/no name → exit 2 via `finish(2)` before any step runs, listing every discovered module). The named steps run in the order given through the existing `runCheckStep` (→ `mustPass`), the first one numbered < 10 or > 19 after the existing `enterHeavyPhase` (once), under the existing `setUpRunTmp` TMPDIR (the branch sits after it, before `--vitest-only`), then `finish(partialCode(0))`. `discoverCheckSteps` gained a `dir` parameter (default `CHECK_STEPS_DIR`); no body copied. Usage comment line added as specified. Docs: README partial-run section (now three modes, name rules, exit 2, failure code) and the `TSL_PARTIAL_OK` row names `--step`; PROTOCOL §7 pre-review gate bullet names `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN-name>`, no other §7 wording changed.
- Deviation for the reviewer (allowed by Deliverable 2, "say which"): the tests use a **scratch step directory**: `CHECK_STEPS_DIR` is made injectable through `TSL_CHECK_STEPS_DIR`, read by `--step` **only** (the full run still calls `discoverCheckSteps()` with the constant, so the gate cannot be redirected); documented as a knob row in the README. Scratch modules 10-alpha, 11-beta, 12-fails (returns 7), 71-one, 71-two, 72-alpha (heavy; prints its TMPDIR). Plus one real-tree case on the cheapest static step, `13-idiom-freeze` (in-process, measured 1-3 ms; 11-dod-table 64 ms, 10-plan-lint 90 ms; 12/14 spawn). Same test file, already in `SPAWNING_TESTS`: no vitest.config change.
- Red first: the 6 new tests against main's `run-check.mjs` (no `--step`; the arg was ignored and the full gate started) did not finish within `timeout 300` (exit 143); no orphan processes left (checked). Green: 31/31 in 4.9 s.
- Acceptance:
  - `npx vitest run tests/run-check-known-failures.test.ts` → exit 0, 31 passed (6 new `T-TRK-39` cases among them).
  - `node scripts/run-check.mjs --step 72-tsir-goldens; echo $?` → `PARTIAL RUN (--step 72-tsir-goldens)` banner + the `NOT \`pnpm check\` passing` banner, one check-step line `> check-step 72-tsir-goldens.mjs`, exit 3, wall 2.2 s; with `TSL_PARTIAL_OK=1` → exit 0, wall 2.1 s.
  - Instruction 5: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0, wall 0.40 s (`gen-corpus-lean --check: 138 corpus files byte-identical`; heavy slot taken first); without it exit 3. (72 is the TSIR goldens `--check`, 2.1 s.) Load 13.98 at the time.
  - `node scripts/run-check.mjs --step 71; echo $?` → exit 2, "a bare number is ambiguous", the 30-module list, 0 check-step lines; `--step no-such-step` → exit 2, "no such check-step module", the list, 0 check-step lines.
  - Mutations (each once, restored with `git checkout`, script in the private scratch dir), test filter `-t T-TRK-39`:
    - M1 `finish(partialCode(0))` → `finish(0)` → killed by "a passing named step exits 3 …" and "the real tree: … 13-idiom-freeze".
    - M2 accept the bare number (run every module with that number) → killed by "refuses with exit 2 … a bare number …".
    - M3 skip the problems check (exit success, run nothing) → killed by "refuses with exit 2 …".
    - M4 run every discovered step instead of the named ones → killed by 5 cases incl. "only the named steps run, in the order given …" (the real-tree case timed out: it started the real heavy steps).
    - M5 judge the step with `timed` instead of `mustPass` (verdict ignored, check-step line kept) → killed by "a failing step exits with its own status …".
    - extra M6 never enter the heavy phase → killed by "a heavy step (number > 19) runs after the heavy-phase slot …"; M7 drop the no-name check → killed by "refuses with exit 2 …" (`[]` case); M8 drop the slug match → killed by "only the named steps run …" (`beta`); M9 enter the heavy phase for every step (also static) → killed by "a heavy step …" (`10-alpha` must not take the slot).
  - `grep -n 'run-check.mjs --step' .plan/PROTOCOL.md scripts/check-steps/README.md` → PROTOCOL.md:156 (§7 pre-review gate bullet), README.md:63 (partial-run section).
  - `node scripts/check-plan.mjs` → exit 0 (573 tasks valid; 2 warnings: both trackers stale on the branch, by design).
  - `pnpm check` exits 0: left unticked, deferred to §9 step 5 (reviewer). §7 exception (a) applies (diff touches `scripts/**`), so the implementer ran it once: detached in the worktree, exit 0, `run-check: all steps passed`, ratchet 12372 tests, 0 unexpected, 3 KNOWN-FAILURE evaluate-decision.differential (baseline), vitest 834 s; baseline-only: yes. Load at start 13.10, peak seen 24.03.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0. No generator output can change (no package, TSIR, corpus or Lean input touched).
- Pre-review gate: no `packages/<pkg>/` in the diff (no package suite). None of check-steps 71-76 has an input the diff changes; the static steps that read PROTOCOL/README ran through the new mode: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 11-dod-table 13-idiom-freeze` → exit 0, each on its own `STEP` line (90 / 64 / 3 ms). Regression guards kept unchanged and green: `npx vitest run tests/check-plan.test.ts tests/check-dod-table.test.ts tests/run-check-known-failures.test.ts` → 3 files, 227 passed.
- Scope: `git diff --stat main...HEAD` → `.plan/PROTOCOL.md`, `scripts/check-steps/README.md`, `scripts/run-check.mjs`, `tests/run-check-known-failures.test.ts` and this task file only; no tracker edits. Main moved after the claim (1f883db5 edits PROTOCOL §9 only; the §7 line is untouched, so the rebase should be clean).
- Open: none. Not done (out of scope): a `pnpm check --step` forward in package.json.

### 2026-12-01T05:35Z · wf18-rev-T-TRK-39 · review → done
- Review (§9 step 1): diff vs Deliverables 1-4, Out of scope, Pitfalls and D-01 matches. The `--step` branch reuses `discoverCheckSteps` (now with a `dir` parameter), `runCheckStep`/`mustPass`, `enterHeavyPhase` and `partialCode`, and copies none of their bodies. It sits after `setUpRunTmp`, so `finish` cleanups remove the per-run TMPDIR, including on the exit-2 refusal path. It never reaches the legacy chain, `lake build EffectLean`, vitest or the ratchet. `TSL_PARTIAL_OK` maps only the success exit 3 (failing step → its own code). §7 change limited to the pre-review gate bullet. Scope: `git diff --name-only main...HEAD` → the 4 touches + this task file; tracker diff empty. Deviations accepted: `TSL_CHECK_STEPS_DIR` (Deliverable 2 explicitly allows an injectable dir; read only by `--step`, the full run calls `discoverCheckSteps()` with the constant, verified in the source); the implementer's full run falls under §7 exception (a).
- Acceptance re-run (worktree, before rebase, load ~12):
  - `npx vitest run tests/run-check-known-failures.test.ts` → exit 0, 31 passed.
  - `node scripts/run-check.mjs --step 72-tsir-goldens` → banner, the one line `> check-step 72-tsir-goldens.mjs`, exit 3 (2.2 s); with `TSL_PARTIAL_OK=1` → exit 0. `TSL_PARTIAL_OK=1 … --step 74-corpus-lean` → exit 0 (slot taken first, 393 ms step).
  - `--step 71` → exit 2, "a bare number is ambiguous", 30 module lines, 0 `> check-step` lines; `--step no-such-step` → exit 2, "no such check-step module", 30 module lines, 0 step lines.
  - `grep -n 'run-check.mjs --step' .plan/PROTOCOL.md scripts/check-steps/README.md` → PROTOCOL.md:156, README.md:63.
  - `node scripts/check-plan.mjs` → exit 0 (573 tasks; 2 stale-tracker warnings, by design on a branch).
- Reviewer mutations (independent; perl edit, `npx vitest run tests/run-check-known-failures.test.ts -t T-TRK-39`, restore with `git checkout`), all killed, 0 survivors:
  - R1 ambiguous slug accepted (`bySlug.length >= 1`) → "refuses with exit 2 … ambiguous slug".
  - R2 exact file-name match disabled → 5 tests.
  - R3 `.mjs` suffix not stripped → "only the named steps run … .mjs and an unambiguous slug".
  - R4 refusal `finish(2)` → `finish(1)` → "refuses with exit 2 …".
  - R5 heavy threshold `> 19` → `> 72` → "a heavy step (number > 19) runs after the heavy-phase slot".
  - R6 `TSL_CHECK_STEPS_DIR ||` → `??` (empty value no longer falls back) → "the real tree: … 13-idiom-freeze".
  - R7 module list not printed on refusal → "refuses with exit 2 …".
  - R8 names run in reverse order → "only the named steps run, in the order given" + "a failing step … stops the run".
  - R9 `step.run()` called directly instead of `runCheckStep` → 4 tests.
  - R10 bare-number regex `^\d+$` → `^\d$` (71 falls through to "no such module") → "refuses … a bare number".
  - R11 unknown-name problem dropped → "refuses with exit 2 …".
  - Test-side: RT1 scratch `12-fails` returns 0 → "a failing step exits with its own status"; RT2 scratch heavy module renumbered 72 → 18 → 2 tests.
- Throwaway probes: a step that throws → `threw: Error: boom`, exit 1 with `TSL_PARTIAL_OK=1`; `--step 13-idiom-freeze --vitest-only` → exit 2 ("--vitest-only": no such module, vitest not run); `--step idiom-freeze` (slug) → exit 0; `--step 80` → exit 2 (bare number); no `check-*` dir left under `.reports/tmp`.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0; `node scripts/check-plan.mjs` → exit 0; `npx vitest run tests/check-plan.test.ts tests/check-dod-table.test.ts tests/run-check-known-failures.test.ts tests/vitest-projects.test.ts` → 4 files, 234 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 11-dod-table` → exit 0.
- §9 step 5: rebased onto main 3454a8ba (clean). R4: no regenerated artifact listed (none applies). Full `pnpm check` once, detached in the worktree (load 19.4 at start, ~46 peak from other agents): exit 0, `run-check: all steps passed`; ratchet 12380 tests, 0 unexpected, 3 KNOWN-FAILURE evaluate-decision.differential; vitest 1154 s. baseline-only: yes.

- main moved after the full run (to 69827932: plan commits + T-P6-26, which touches `packages/front` and `spec/`, none of this task's files). Rebased (clean) and re-ran what those commits can affect (§9 "If `main` moved"): `pnpm typecheck:packages` → exit 0; `node scripts/check-plan.mjs` → exit 0 (575 tasks; warnings: stale trackers on the branch, and an unrelated T-P2-16/T-P6-25 overlap); `npx vitest run packages/front tests/run-check-known-failures.test.ts` → 98 files, 7233 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 71-census-freshness 72-tsir-goldens 73-assumptions 74-corpus-lean` → exit 0 (load ~30). Later plan-only commits on main (claims/filings) are rebased over by the merge script without a re-run.
- main moved again (T-P6-01b merged at c06b04d9: `fixtures/generality/**`, `scripts/fetch-generality.sh`, `fixtures/README.md`, `THIRD_PARTY_NOTICES.md`; no package and none of this task's files). Rebased (clean) and re-ran: `pnpm typecheck:packages` → exit 0; `node scripts/check-plan.mjs` → exit 0; `npx vitest run tests/census-generality.test.ts tests/run-check-known-failures.test.ts tests/check-plan.test.ts` (the only test reading `fixtures/generality`) → 3 files, 242 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 71-census-freshness` → exit 0.
