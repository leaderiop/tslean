---
id: T-P4-14
title: "DRT: the outside pin stays fresh (a declaration unpinned because its module's TSIR changed fails the gate)"
phase: P4
lane: drt
status: done
owner: wf10-impl-T-P4-14
claimed_at: 2026-11-30T05:03:33Z
size: S
priority: normal
depends_on: [T-P4-13]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-251
---

# T-P4-14 — The outside pin stays fresh

## Goal

A change that changes a corpus module's TSIR re-pins the PR report in the same change: `ts-lean drt --pin` (check-step 80) fails when a declaration is unpinned because its module's `tsirHash` differs from the pinned one, instead of listing it and passing.

## Why

Found by the review of T-P4-13 (finding F4). The outside pin (EL-COMP-009 §8.6) holds a declaration only while its module's TSIR hash is the pinned one. A declaration whose module's TSIR changed is unpinned **until the next re-pin**, across every later change, and nothing requires a TSIR-changing change to re-pin: T-P5-05 changed the TSIR goldens and added `apps/volume-quote.ts` without regenerating `.reports/tsl/drt/pr.json`. Every translation defect whose only effect is a model failure in such a module passes the gate until someone re-pins. §8.6 (revision 1.11) states this blind spot and names this task.

## Read first

- EL-COMP-009 §8.6 "The outside pin"; `outsideDrift` in `packages/drt/src/run.ts` (the `unpinned` list and its `why`)
- `packages/cli/src/commands/drt.ts` (`--pin`, `pinLines`); `scripts/check-steps/80-drt-pr.mjs`
- `.plan/PROTOCOL.md` §8 (regenerated artifacts: `.reports/tsl/drt/pr.json` is NOT in the closed D-11 class, so tasks that change TSIR do not list it today)

## Deliverables

- `outsideDrift` (or the command) distinguishes "unpinned: the module's TSIR changed" from "new declaration" / "new module"; under `--pin` the first fails the run (exit 1, a named line) unless an explicit, documented flag or policy says otherwise; decide and document whether a new module (not in the pin's `modules`) also fails
- EL-COMP-009 §8.6 updated (the blind spot closed or narrowed), a CCR
- `.reports/tsl/drt/pr.json` re-pinned if the corpus moved since T-P4-13
- a test that fails if a TSIR-changed declaration is again only listed

## Acceptance criteria

- [x] a pin whose `modules[].tsirHash` differs from the run's for a module fails `ts-lean drt --pin` with exit 1 and names the module — `pnpm vitest run packages/drt/test/run.test.ts packages/cli/test/drt-gate.test.ts` → exit 0
- [x] check-step 80 passes on the unmodified corpus after any needed re-pin
- [x] the consequence for other tasks is stated: which open tasks change TSIR goldens and must now re-pin `pr.json` (they gain it in `touches` by a plan commit, or the policy makes the re-pin part of the golden regeneration)
- [x] `pnpm check` exits 0

## Pitfalls

- Making it a failure turns `pr.json` into something every TSIR-changing task must regenerate; concurrent tasks then conflict on it. Consider whether it should join the regenerated-artifact class (needs a superseding decision, §8) or whether the re-pin should be ordered by `depends_on`.

## Out of scope

- pinning `nightly.json`; per-case indices for outside cases.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T06:58Z · wf10-impl-T-P4-14 · in-progress → review
- Did: `outsideDrift` (`packages/drt/src/run.ts`) gains `stale: StaleModule[]` (`{path, pinned, now}`, sorted by path): every module whose `tsirHash` differs between the pin's `modules` and the run's, a module the pin lacks (`pinned: null`) and a module the run lacks (`now: null`). `ts-lean drt --pin` (`packages/cli/src/commands/drt.ts`) fails (exit 1) on any stale module via `pinHolds` (no rise AND no stale module), prints `drt: STALE PIN <path>: <why>; its declarations are not held: re-pin in this change (ts-lean drt --profile pr, then commit <pin>)` per module, and counts `N stale module(s)` in the pin summary line; help text and header doc updated. The per-declaration `unpinned` list (why: not in the pin / module TSIR changed / case count) is kept as before. EL-COMP-009 revision 1.12 §8.6 (CCR-EL-251, reserved in the claim commit; `spec/README.md` 1.252): freshness defined, re-pin required with any change that moves corpus TSIR, the old blind spot replaced by the narrower one (a defect made in the same change that moves its module's TSIR is baselined by that change's re-pin, caught only by reviewing the re-pinned report). `.reports/tsl/drt/pr.json` re-pinned.
- Decisions taken (Deliverables "decide and document"): (1) a NEW module also fails, and so does a REMOVED one: the rule is "the pin's `modules` equal the run's", one rule instead of three, and a new corpus module is exactly the T-P5-05 case that opened the hole; `--only` cannot make a pin stale because `modules` is the corpus scope (§8.6), tested. (2) No waiving flag: the only way past a stale pin is to re-pin, which takes ~30 s (`ts-lean drt --profile pr`, 20003 cases in 26 s here); a waiver would re-open the hole. (3) `pr.json` stays OUTSIDE the D-11 regenerated class (the class is closed; joining it needs a superseding decision, and condition 1 of D-11 is doubtful: the exempt `div?`/`crash`/`node-stack` counts depend on load). So a re-pinning task lists `pr.json` in `touches` and re-pinning tasks are ordered (§3.4 / V8).
- Consequence for other tasks (acceptance 3): every open task that changes corpus TSIR must now re-pin `.reports/tsl/drt/pr.json` after TSIR goldens -> Lean corpus -> digest, or `pnpm check` fails twice (the new vitest freshness test in drt-gate.test.ts, and check-step 80). Open tasks whose `touches` include `fixtures/golden/tsir/**`, `fixtures/apps/**`, `lean/TsLeanCorpus*` or the digest, on main at claim time: T-P0-27, T-P0-31, T-P0-45, T-P0-53 (claimed), T-P0-57, T-P2-25, T-P2-26, T-P2-31, T-P2-42, T-P2-60, T-P5-03b, T-OUT-24. None lists `pr.json` today. NOT done here (it edits 12 other task files and, for the .tasks ones, adds V8 ordering edges between them, a plan decision): recommended follow-up, a plan commit by the orchestrator that either (a) adds `.reports/tsl/drt/pr.json` to those `touches` (§6.3) and orders them, or (b) better, a superseding D-11 decision that makes `pr.json` a regenerated artifact (generator `pnpm ts-lean drt --profile pr`, gate: check-step 80 + the drt-gate freshness test, last in the R4 order) so concurrent TSIR tasks do not serialize on it. Until then each such task takes it as a §6.3 scope amendment. A reviewer rebasing any TSIR-changing branch onto a main that re-pinned regenerates the pin on the rebased tree.
- Acceptance:
  - `pnpm vitest run packages/drt/test/run.test.ts packages/cli/test/drt-gate.test.ts` -> exit 0, 82 passed (new: run.test "the pin is stale (T-P4-14) ..."; drt-gate "a stale pin fails (T-P4-14) ..." (changed / new / removed module each exit 1 with STALE PIN named, the declaration listed unpinned, the own report under `--only` passes) and "the committed pin is fresh (T-P4-14)" (pr.json `modules` == the corpus TSIR now); updated pinLines/summary expectations). Before the re-pin the freshness test FAILED on main's pr.json (8 modules) - the hole was live.
  - check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(m=>process.exit(m.run()))'`): before the re-pin, the new code on the old pin -> FAIL, "61 declaration(s) held ..., 0 rise(s), 8 stale module(s), 42 unpinned" (apps/json-keys.ts new; ledger-service, number-guard-erasure, payment-service, policy-trees, predicate-agreement, predicate-tree, volume-quote changed). After the re-pin -> exit 0, "103 declaration(s) held ..., 0 rise(s), 0 stale module(s), 0 unpinned", PASS; re-run after rebasing onto main 9044b497 (T-P3-07, T-P5-03c touched packages/drt) -> exit 0, same line.
  - Re-pin claims: verdict pass, 103 functions, 20003 cases, divergences 0, flaky 0, harness 0. Per-declaration diff old->new pin: the 9 json-keys declarations are new (outside counts recorded: amountField, countOrNull, scoresLine, settingsLine have fail:nonIntegral/fail:unsafeNumber; the other 5 none); every declaration of the 7 changed modules has identical cases/ok/throw/outside counts: 0 rises to justify. Regenerated with `--out .tmp/...` and only pr.json copied (divergences.json, not in touches, untouched).
  - Determinism: a second `ts-lean drt --profile pr --no-build --out .tmp/drt-repin2` -> pr.json byte-identical (cmp).
  - consequence stated: above.
  - `pnpm check` (full, detached, pre-rebase tree) -> exit 1 with 5 failed tests: the 3 KNOWN-FAILURE evaluate-decision.differential + 2 load flakes, each re-run alone and PASSED: `packages/translate/test/scale-translate.test.ts` "5,000 top-level functions" (ratio 3.11 > 3 under load; alone 5/5 passed, loadavg 32.52 46.81 51.85) and `packages/cli/test/drt-gate.test.ts` "a request that never answers is div? ..." (a pre-existing T-P4-05 timeout test, code path not touched by this diff; alone passed, loadavg 28.78 45.28 51.27). Every other step of the 90 passed, including 80-drt-pr (0 stale, 0 rise).
- Cheap gates (rebased tree): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (warnings: stale tracker on a branch, by design; spec/README.md overlap with T-P2-33, append-only); `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` exit 0 (247 -> 248 registered and cited); affected vitest (run, drt-gate, drt, tsir value) 131 passed. No generator `--check` applies: the diff changes no TSIR/Lean/digest input.
- Tree: rebased on main 9044b497. Baseline-only: yes (the 3 KNOWN-FAILURE tests; the 2 extra failures passed alone, recorded above).
- Probes (mutations, all killed): M1 `pinHolds` ignores `stale` -> drt-gate stale test fails; M2 `outsideDrift` returns `stale: []` -> 2 run.test tests fail; M3 iterate only the run's modules (removed module missed) -> run.test stale test fails; M4 drop the new-module case (`before !== null`) -> run.test stale test fails.
- Regenerated artifacts: none of the D-11 class changed. `pr.json` (not in the class) re-pinned as above.
- Flakes: the 2 above, passed alone.
- Deviations: none from the Goal/ADR; acceptance 3 is met by stating the list and the recommendation, not by the plan commit (it edits other tasks' files: a plan decision for the orchestrator).
- Open: the follow-up plan commit / superseding D-11 decision above; T-P0-53 (claimed, touches TSIR goldens) must re-pin when it lands after this.
- Next: reviewer: after rebasing, if main moved corpus TSIR, `drt: STALE PIN` will fail check-step 80 and the freshness test: re-pin (`pnpm ts-lean drt --profile pr --out <tmp>`, copy pr.json) and commit `T-P4-14: re-pin pr.json after rebase`.

### 2026-11-30T06:25Z · wf10-rev-T-P4-14 · review → done
- Reviewed (§9, reviewer distinct from the implementer, nothing taken from the implementer's log): diff vs Deliverables / Out of scope / Pitfalls and §7; files changed = touches exactly (`git diff --stat main...HEAD`); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Acceptance re-run (clean branch tree):
  - `pnpm vitest run packages/drt/test/run.test.ts packages/cli/test/drt-gate.test.ts` → exit 0, 82 passed.
  - check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0, "103 declaration(s) held ..., 0 rise(s), 0 stale module(s), 0 unpinned", PASS.
  - Independent re-pin `pnpm ts-lean drt --profile pr --no-build --out .tmp/rev-repin` → exit 0; `cmp` with the committed `.reports/tsl/drt/pr.json` → byte-identical (determinism and pin correctness).
  - The hole was real: the new code against main's pin (`--pin` = `git show main:.reports/tsl/drt/pr.json`) → exit 1, 8 STALE PIN lines (apps/json-keys.ts new; ledger-service, number-guard-erasure, payment-service, policy-trees, predicate-agreement, predicate-tree, volume-quote changed), 61 held, 42 unpinned.
  - Re-pin justification checked: old→new pin per declaration: 94 same (cases/ok/throw/outside identical), 9 new (json-keys), 0 removed, 0 rises.
  - Acceptance 3: the 12-task list reproduced independently (open tasks whose touches include TSIR goldens, fixtures/apps, the Lean corpus or the digest: T-P0-27, T-P0-31, T-P0-45, T-P0-53, T-P0-57, T-P2-25, T-P2-26, T-P2-31, T-P2-42, T-P2-60, T-P5-03b, T-OUT-24) → matches.
- Deviations judged: (1) acceptance 3 asks for the consequence to be stated; it is, with a list that matches; the plan commit / superseding D-11 decision is correctly left to the orchestrator (it edits other tasks' files) — accepted, follow-up stays Open. (2) new and removed modules also fail, no waiving flag: within "decide and document", documented in §8.6 and the help — accepted. (3) the implementer's "pnpm check" box rested on a baseline-only run; superseded by the reviewer run below. (4) rebase: fine; re-rebased by the reviewer.
- Mutations (independent; 9 run, 8 killed, 1 survivor):
  - run.ts: R2 stale only when both hashes set (new/removed missed) → killed; R3 only new modules → killed; R4 swap pinned/now → killed; R1 drop `.sort()` on the union of paths → SURVIVED (nit: the run.test "Sorted by path, whatever order the lists are in" input [pin a,b; run c,a] is already in sorted insertion order; a new module that sorts before a pinned one, e.g. apps/0.ts together with a changed module, would kill it. Output ordering only, no gate effect; not a bounce).
  - drt.ts: C1 exit code ignores stale → killed; C2 printed PASS/FAIL ignores stale → killed; C3 `pinHolds` ignores stale → killed; C4 swap the new/removed messages → killed.
  - tests: T1 the "changed" fixture keeps the real hash → the stale test fails (killed); T2 put main's old ledger-service hash back into pr.json → "the committed pin is fresh" fails (killed).
- Cheap gates (branch): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (warnings: stale tracker on a branch, T-P2-33 spec/README.md append-only overlap); `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` exit 0 (248 registered, 248 cited).
- Rebase: onto main 9e03513b (T-PS-23: plan files only). R4: the task lists no D-11 artifact; `pr.json` (outside D-11) verified byte-identical by the independent re-pin, and the main delta moves no corpus input.
- Full run (rebased tree, once, detached): `pnpm check` → exit 1; vitest 4 failed / 11878 passed: the 3 KNOWN-FAILURE evaluate-decision.differential + `packages/translate/test/scale-translate.test.ts` "20,000 locals in one function" (ratio 3.18 > 3, a timing test in a package this diff does not touch); re-run alone → 5/5 passed (loadavg 20.43 31.45 38.63; during the full run ~44). Every other of the 90 steps ok, including 80-drt-pr (103 held, 0 rise, 0 stale, 0 unpinned). baseline-only: yes.
- Open: the orchestrator's follow-up (pr.json into the 12 tasks' touches with ordering, or a superseding D-11 decision); T-P0-53 (claimed) must re-pin when it lands. Nit: the R1 sort survivor above.
- Main moved after the full run (b1b19209..58b1d274: plan commits filing T-TRK-38 (the scale-translate ratio flake seen above), T-P5-12, T-P2-61, claiming T-P0-64; T-P0-53 merged, a test in packages/front/test/types.test.ts only, no corpus TSIR change). Rebased onto 58b1d274; re-ran what they can affect: `pnpm typecheck:packages` exit 0; `node scripts/check-plan.mjs` exit 0; spec registries/links/ccr exit 0; `pnpm vitest run packages/front/test/types.test.ts packages/drt/test/run.test.ts packages/cli/test/drt-gate.test.ts` → 120 passed (incl. "the committed pin is fresh").
