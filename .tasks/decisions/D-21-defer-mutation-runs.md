---
id: D-21
title: "Defer every mutation run (runner attestations, spool surveys, equivalence and census jobs) until all other work is done, then run them once at the end"
status: decided
decided_by: "human owner, 2026-12-17 (chat: \"ignore running mutation test for now until we finish all then we run it to speedup the developement\")"
date: 2026-12-17
epics: []
adrs: []
reopens: ["D-16 decision 3 and D-20 decision 2 (runner and spool run continuously): suspended until the deferral ends", "PROTOCOL §14 (agent cap of 12 and the agent-quiet nightly window while a front-core job backs off): lapse while no job runs"]
human_gate: null
---

# D-21 — Mutation runs wait until the end

## Decision

1. **The mutation runner is stopped.** The orchestrator stopped and disabled the systemd `--user` units `tsl-mutation-runner.{timer,service}` and `tsl-mutation-jobs.{timer,service}` on 2026-12-17. No attestation, area survey, equivalence job or guard census runs until the deferral ends. The spool `.plan/mutation-jobs.json` keeps its queued jobs unchanged; T-P2-152-survey-2 was stopped mid-run (its result is lost, it re-runs at the end).
2. **The deferral ends** when every task that does not wait on a mutation run is `done` (or blocked only on a mutation run, a phase exit, or the P7/P8 cutover that needs those exits). The orchestrator then re-enables both units (install steps in the `scripts/mutation-runner.mjs` header) and runs the queue at full machine capacity, D-20's levers first (T-P2-160, T-P2-161 equivalence jobs), then the area surveys, the front-core attestation, the guard census and translate.
3. **Tasks parked by this decision** (they keep their status and owner; the orchestrator does not dispatch them until the deferral ends): T-P2-69 (translate attestation), T-P2-124, T-P2-134, T-P2-135, T-P2-146, T-P2-151, T-P2-152, T-P2-153 (front-core areas), T-P2-160, T-P2-161 (cost levers, code done), T-P2-162 (guard census), and every phase exit whose criteria need an attestation or the census.
4. **Unchanged.** The score rules of D-15, D-16 and D-20 (threshold 80, strict, no sampling) and the exit binding: deferral changes *when* mutation runs happen, not what they must show. Cheap mutation evidence that is not a mutation run stays part of every task: §7 implementer and §9 reviewer hand-applied mutants (`mutation -> killing test`), the committed `tests/mutation-*.test.ts` fixture runs inside `pnpm check`, and DRT harness mutation (`scripts/drt-mutation.mjs`, KPI-GATES P4 row 2), which is not Stryker. Nothing mutation-related on CI (owner, 2026-12-13).
5. **While the runner is stopped**, the §14 rules tied to a backing-off front-core job (12-agent cap, agent-quiet nightly window) do not apply; the 16-agent cap and the load-24 guard stay binding.
6. **No Stryker at all until the deferral ends** (amended 2026-12-22, human owner, chat: "i want to stop using stryker for now, until i finish all the developement"). This replaces the part of item 4 that kept the `tests/mutation-*.test.ts` fixture runs inside a local `pnpm check`. Every local full check runs as `TSL_CHECK_PROFILE=ci pnpm check`: the existing profile skips check-step 68 and the files in `CI_EXCLUDED_TESTS` (`scripts/lib/check-profile.mjs`). **A plain `pnpm check` does the same** (T-TRK-46): while `MUTATION_DEFERRED` in that module is true, an unset or empty `TSL_CHECK_PROFILE` skips the same step and files and names D-21; an explicit `TSL_CHECK_PROFILE=local` still runs everything. Hand-applied mutants and DRT harness mutation continue. Ending the deferral means setting `MUTATION_DEFERRED` to false (with the default-profile cases of `tests/run-check.test.ts` that pin it). When the deferral ends, run one full `pnpm check` under the `local` profile (`TSL_CHECK_PROFILE=local pnpm check`) first, since the mutation tooling's own tests have not run in the meantime.

7. **The tests of the paused gate wait too** (T-P6-117, 2026-12-23, after the owner's message of that day on time lost to waiting). `tests/mutation-gate.test.ts` starts no Stryker, but it runs git many times: 997.6 s in the overloaded check of wf136-train-4, 15 s alone at load 24. While `MUTATION_DEFERRED` is true, the `ci` profile and the default one also skip it (`DEFERRED_EXCLUDED_TESTS` in `scripts/lib/check-profile.mjs`), each time with a line that names D-21. The file returns when mutation runs do: setting `MUTATION_DEFERRED` to false brings it back under every profile, CI included. `TSL_CHECK_PROFILE=local` runs it at any time. Check-steps 65 to 67 stay in every full check: they take about 13 s and guard the scope lists that tasks still edit. The file is not in `CI_EXCLUDED_TESTS`, so item 6 does not forbid running it alone: a task that changes the code it tests (check-steps 65 or 67, `scripts/mutation-*.mjs`, `stryker.config*.mjs`) runs `TSL_CHECK_PROFILE=local npx vitest run tests/mutation-gate.test.ts` before review.

## Why

The owner's call, to speed up development: on the shared machine the runner's Stryker workers kept the 1-minute load above the 24 guard for hours, which stalled every agent claim and full gate; the remaining surveys alone were estimated at 125 to 430 worker-h (D-20). Running them once at the end, on a frozen tree, also avoids re-surveying areas that later feature work changes.

## Risk accepted

Survivors in front-core analysis code (the D-16 T-P2-132 fixpoint class) are found later, so fixes land late and may touch code merged in the meantime. Mitigation: the hand-applied mutants of §7/§9 and the DRT harness mutation continue on every task.
