---
id: T-TRK-39
title: "node scripts/run-check.mjs --step <name>... runs only the named check-step modules as a PARTIAL run (exit 3 unless TSL_PARTIAL_OK=1), and PROTOCOL §7's pre-review gate names it instead of the one-line import workaround"
phase: TRK
lane: process
status: in-progress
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
- [ ] `npx vitest run tests/run-check-known-failures.test.ts` → exit 0, the new `--step` cases among the passes.
- [ ] `node scripts/run-check.mjs --step 72-tsir-goldens; echo $?` → `PARTIAL RUN` banner, the step's `> check-step 72-tsir-goldens.mjs` line only, exit 3; with `TSL_PARTIAL_OK=1` → exit 0.
- [ ] `node scripts/run-check.mjs --step 71; echo $?` and `node scripts/run-check.mjs --step no-such-step; echo $?` → exit 2, the module list printed, no step run.
- [ ] Mutations M1 to M5 each killed, listed in the handoff.
- [ ] `grep -n 'run-check.mjs --step' .plan/PROTOCOL.md scripts/check-steps/README.md` → a match in §7's pre-review gate bullet and in the README's partial-run section.
- [ ] `pnpm check` exits 0 (reviewer, §9 step 5). The diff touches `scripts/**`, so §7 exception (a) applies: the implementer runs the full check once too.
- [ ] `node scripts/check-plan.mjs` exits 0.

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
