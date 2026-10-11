---
id: T-CLAIM-09
title: "Name every analyze bench entry (module and function) so the combined report and claimInvariants can address it, or record that bench stays outside the report"
phase: CLAIM
lane: smt
status: done
owner: impl-claim09
claimed_at: 2026-10-11T06:04Z
size: M
priority: normal
depends_on: [T-CLAIM-07, T-CLAIM-08, T-RUN-05, T-RUN-09, T-TRK-19, T-TRK-25, T-TRK-34, T-CHK-16, T-P3-13]
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/cli/test/report.test.ts"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/013-tsl-report.md"
  - "docs/cli.md"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-238
decision: [D-08, D-11]
findings: [C08.11, C08.14]
fulfils: []
relates: [T-CLAIM-EXIT, T-CLAIM-03, T-CLAIM-05]
---

# T-CLAIM-09 — Name every analyze bench entry (module and function) so the combined report and claimInvariants can address it, or record that bench stays outside the report

> **Filed 2026-10-06** from the CLAIM exit report (`.tasks/reports/CLAIM-exit.md`, residual R3, branch `tsl/T-CLAIM-EXIT-claim-exit`). T-CLAIM-EXIT was in review when this was filed, so it was not amended: the CLAIM epic closes only when this task is `done` (see the epic README, "Known limits").

## Goal
Each `bench.entries[i]` of the analyze report names its module and function, `claimInvariants` locates a bench violation by that name, and the combined report either lists the bench verdict beside the function's spec headline or states in 013 section 7 why bench is excluded (decided and recorded here; D-08 is not reopened).

## Why
`smt-analyze/3` bench entries are anonymous, so the combined report ignores them and a violation can only be named `bench.entries[i]` (T-CLAIM-03 gap, T-CLAIM-05 gap c, CLAIM exit R3). T-RUN-05 and T-RUN-09 also edit `commands/analyze.ts` and T-CLAIM-07 edits `claims.ts`, hence the ordering edges (V8).

## Findings addressed
- C08.11: closed in full by this task.
- C08.14: closed in full by this task (added 2026-10-07 by the T-TRK-25 reviewer's gap; this task is the next editor of `report.test.ts` and already depends on T-TRK-25, so the pin rides here instead of a second task on the same file).

## Decision
- D-08: Decision 1 and the one-bump rule of D-10 section 8: this is the single further format change (`smt-analyze/4`, the old document refused with a regenerate hint); if the owner decides bench stays outside the report, no format changes and the task is a spec/docs statement plus a test that the report ignores bench on purpose.
- D-11: the corpus digest claims part must not change unless bench entries enter the combined report; if it does, justify each changed field in the handoff.

## Read first
- `packages/cli/src/commands/analyze.ts` (bench rows), `packages/cli/src/claims.ts` (bench view and invariants), `analyze.test.ts:392` (`describe("bench entry verdict")`).
- `spec/components/010-smt-analyzer.md` bench sections, 013 section 7.

## Deliverables
- `analyze.ts`: bench entries carry `module` and `fn` (`smt-analyze/4`, every consumer updated), or the documented exclusion.
- `claims.ts`: bench view with ids; violations named by module and fn; combined-report wiring (or the exclusion test).
- Tests in `claims.test.ts`, `analyze.test.ts`, `report.test.ts`; specs 010/013 and `docs/cli.md` wording (one CCR).
- `report.test.ts` (C08.14, test-only, no `src` seam): a wide-VALID-rows case in the F6 group that reuses `counting(...)` and `PASS_BUDGET` (never a clock). Build a combined-report input (`smt.functions`, and with bench ids the bench entries, plus the declarations and DRT rows the combiner joins) with about 150,000 or more rows that each pass the row shape check, with the first, the middle and the last row carrying counting getters on every property the per-row loops read (`module`, `fn`, `id`, and the verdict fields the judgement reads). Run `combineClaims` and `claimInvariants` on it and assert (a) no throw and no RangeError, (b) each sentinel property was read at most `PASS_BUDGET` times, (c) liveness: the sentinels were read at least once (a count that never moves proves nothing). A walk over a copy that compares rows by property (`copy.indexOf`, `find`, `includes` on rows, a re-scan per row) reads one row's property about width times and is killed by the same budget; a walk that compares a copied array's elements by identity is out of reach of any getter and is not claimed.

## Instructions
1. Decide (record why) between ids and exclusion.
2. With ids: producer, view, invariants, combined wiring, forged-document tests (ghost function, duplicate entry, swapped module).
3. Regenerate nothing by hand; run the report pipeline and `check-report-claims`.

## Tests replaced (deleted / moved)
- **New at the interface:** bench-id tests in `claims.test.ts`, `analyze.test.ts`, `report.test.ts`; the C08.14 wide-valid-rows case in `report.test.ts`.
- **Deleted (waste once the interface tests exist):** none.
- **Kept unchanged (regression guards):** every existing `claims.test.ts` and `report.test.ts` case, the 16 default-stack child tests, `scripts/check-report-claims.mjs` on the corpus.

## Acceptance criteria
- [x] `node scripts/check-report-claims.mjs` exits 0 on the corpus.
- [x] A forged bench entry (ghost function) makes the gate exit 1.
- [x] `node spec/scripts/check-ccr.mjs` and `node spec/scripts/check-registries.mjs` exit 0.
- [x] Mutation test: each new test is killed by the mutation it names (report killed/survivors).
- [x] C08.14 wide-valid-rows case: killed, with the failure message cited, by each of (M5) a per-row `copy.indexOf(row)` or `copy.find((r) => r.module === row.module && r.fn === row.fn)` over a `.slice()` of `smt.functions` in `combineClaims` (`smtRows`), (M5b) the same over the rows of `rowsOf` or in the `verdictReasons` assembly, and (M5c) the same over the bench entries once they carry ids; the case is not killed by a linear extra pass (an added `.map`/`.filter` stays within `PASS_BUDGET`); the file passes 3 of 3 runs at 1-minute load above 100 (record the loads).
- [x] Gate: run the full `pnpm check`: the smt-analyze format is consumed by scripts and specs change; when the full `pnpm check` runs, expect exactly the 3 KNOWN-FAILURE lines of the evaluate-decision differential.
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- The wide-valid-rows case must build rows that PASS the first shape check (copy a real row of the corpus report or of `claims-world`), or the walk is refused before any per-row loop runs and the case proves nothing; assert the combined report really holds the rows (for example `summary` counts or the number of per-function entries) so a refused input cannot pass vacuously.
- Do not time the case: the bound is on reads (T-TRK-25, D-01).
- One bump only: do not stack a second format change.
- `bench.entries` order must stay deterministic (byte-identical reruns).

## Out of scope
- Spec properties on the corpus: T-CLAIM-10. `exact`: T-CLAIM-07.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-11T08:55Z · impl-claim09 · claimed → review
- Decision (step 1, D-08 not reopened): **ids, and the bench stays out of `tsl-claims/0` on purpose.** `smt-analyze/4` (the one further bump): every `bench.entries[i]` carries `module` (`bench.ts`) and `fn`, then `bug`, `verdict`, ... . A closed catalogue `BENCH_CATALOGUE` / `BENCH_MODULE` in `claims.ts` names the four seeded functions; `benchSet` (analyze.ts) takes its function names from it and `claimInvariants` checks the entries against it (ghost function, module other than `bench.ts`, a bug carried by another function or unknown, a repeated entry, a missing entry), located as `bench.entries[i] ("v:bench.ts#<fn>"): ...` with the chosen name printed through `recorded` (bounded). Why the combined report does not list the bench (013 §7, new paragraph): a seeded function is no declaration of the verified program (no verify row, no TSIR hash, so listing it would be "evidence about a declaration the verify report does not list"), a bench entry REFUTED by `spec` is the seeded bug being found (the verdict fails on any REFUTED spec), and a listing needs a `tsl-claims` format change D-08 does not allow after the `smt-analyze/4` bump. What the report does is check it: the smt input goes through `claimInvariants`, so a forged bench entry fails the verdict (`smt input: bench.entries[i] ...`) and the gate. A bench with entries changes nothing in `declarations`, `summary` or the verdict (tested equal, byte for byte, to the same input without a bench).
- Did: `packages/cli/src/claims.ts` (catalogue, `BenchEntryView`, `benchViolations`, `smt-analyze/4`), `commands/analyze.ts` (entries with module/fn, `benchSet` from the catalogue, `smt-analyze/4`, help), `commands/report.ts` (`smt-analyze/4`; an `smt-analyze/3` input is refused with the regenerate hint, exit 2); specs 010 rev 1.10 + 013 rev 1.12 + `spec/README.md` rev 1.238 (CCR-EL-238, reserved at claim), `docs/cli.md`. Files touched outside `touches` (§6.3 amendment, tests only): `packages/cli/test/support/claims-world.ts` (format name), `packages/cli/test/support/wide-child.ts` (new default-stack case `smt.bench.entries`), `packages/cli/test/analyze-lean-replay.test.ts` (format name); `spec/README.md` is the append-only Change History file (§8). None is owned by an open task.
- Tests: `claims.test.ts` (bench group rewritten: 10 cases, ghost / swapped module / swapped bug / unknown bug / duplicate / dropped / bounded name / shape; `smt-analyze/3` unsupported), `analyze.test.ts` (catalogue = `benchSet`, real `--bench` run: names, key order, `claimInvariants` of the written report, fake-oracle names), `report.test.ts` (new group "T-CLAIM-09": `smt-analyze/3` refused; a complete bench changes nothing; ghost / swapped module / duplicate / dropped entry fail the verdict, `ts-lean report` exit 1 and the gate exit 1 with `because: smt input: bench.entries[...]`; C08.14 wide-valid-rows case in the F6 group: 150,000 valid smt rows and 150,000 shaped bench entries with counting getters on `module`, `fn`, `verdict`, `query`, `depth` (rows) and `module`, `fn`, `bug`, `verdict` (entries) at the first, middle and last position; asserts no throw, one reason per row / one violation per entry (not vacuous), each sentinel property read 1..PASS_BUDGET times; measured 4 to 8 reads against the budget 32), `wide-child.ts` + `report.test.ts` default-stack child `smt.bench.entries` (300,000 entries). Deleted: none.
- Acceptance:
  - `node scripts/check-report-claims.mjs` exit 0 (inside the full check, step 90: `ok (327 declarations, 47 module hashes re-derived from a fresh extraction)`).
  - Forged ghost bench entry: `report.test.ts` "a forged bench entry (a ghost function) fails the verdict ... and the gate exits 1" (also swapped module, duplicate, dropped entry) passes; the control, a complete bench, passes the gate with exit 0.
  - `node spec/scripts/check-ccr.mjs`, `check-registries.mjs`, `check-links.mjs` exit 0; `node scripts/check-plan.mjs` exit 0.
  - Mutations (24 run, 24 as expected, 0 survivors; test run per mutation named in brackets). claims.test.ts: M1 drop module check, M2 drop ghost check, M3 drop duplicate check, M4 drop missing-entry loop, M5 drop bug/fn swap check, M6 drop unknown-bug check, M7 module not required by the shape, M12 `claimInvariants` accepts `smt-analyze/3`, M14 violations lose the declaration id, M16 names printed unbounded, M19 `confirmedCount` not re-judged: all KILLED. analyze.test.ts: M8 entries without `module`, M9 `fn` := bug, M10 catalogue renames `wrongOp`, M15 key order `bug` first, M17 analyze writes `/3`, M18 `benchSet` takes the wrong function: all KILLED. report.test.ts: M11 report expects `/3`, M13 `combineClaims` feeds the bench entries as rows: KILLED. C08.14 case: (M5) `copy.find((r) => r.module === x.row.module && r.fn === x.row.fn)` over `.slice()` of `smt.functions` in `combineClaims`: KILLED, `RangeError: smt.functions: module of row 0 of 150000 read more than 32 times (a bounded walk makes a few passes; this one is not linear)`; (M5b) the same find in the per-id "does not list" loop over `rowsOf` rows: KILLED; (M5c) the same find over the bench entries in `benchViolations`: KILLED; controls (a linear extra `.map/.filter` pass over the smt rows, a linear extra read in the bench loop): SURVIVE, as required.
  - C08.14 stability: `report.test.ts` 3 of 3 runs passed (61 tests each) at 1-minute load 17.4, 14.5, 13.3 (the machine did not reach load 100 while this ran; the case is a read count, independent of load, and its worst count is 8 of 32).
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; five `scripts/gen-*.mjs --check` (tsir-goldens, corpus-lean, lean-grids, lean-tokens, loop-examples) exit 0 (nothing regenerated: the task changes no input of the TSIR goldens, the Lean corpus or the corpus verify report; the corpus run has no `--bench`, so the digest claims part is unchanged, `verify.test.ts` passed inside the full check).
  - One full `pnpm check` on the tree of `ba277693` (this entry is the only later change, to the task file): exit 0, 90 steps, `Tests 3 failed | 10150 passed`, exactly 3 KNOWN-FAILURE evaluate-decision lines; no load-only timeouts (baseline-only: yes). Load at start 12.6 (1 min), run 1239 s of step time.
- Open / gaps: none filed. Notes for the reviewer: (1) the timings file `smt-analyze-timings/1` keeps entries keyed by `bug` (1:1 with the catalogue; no format change there, stated in 010 rev 1.10); (2) specs 010, 013 and `spec/README.md` Change History cells are append-only rebase points (CCR-EL-238 reserved at claim; other tasks reserving 238+ merge in any order, §8); (3) T-CLAIM-10 needs no change from this task: its corpus run has no bench, and `smt-analyze/4` is the format its report is produced in.

### 2026-10-11T09:20Z · reviewer-claim09 · review → done
- Reviewed: branch rebased onto main 29319c9d. Conflict only in `spec/README.md` (revision 1.238 taken by CCR-EL-230 of T-OUT-16): both Change History cells kept, ours re-bumped to **1.239** (CCR-EL-238 unique across spec, checked); 010 rev 1.10 and 013 rev 1.12 did not collide. `git diff --name-only main...` on the trackers prints nothing.
- Scrutiny of the decision (bench stays out of `tsl-claims/0`): the task text allows "lists the bench verdict ... or states in 013 section 7 why bench is excluded", and finding C08.11 ("anonymous entries, combined report ignores them, violation only `bench.entries[i]`") is met on both of its limbs: entries carry `module` and `fn`, violations are located by `("v:bench.ts#<fn>")`, and the exclusion is stated and tested (a complete bench changes nothing, byte for byte). The acceptance item "a forged ghost bench entry makes the gate exit 1" is met because the smt input goes through `claimInvariants`. No acceptance item is left unmet; no fix needed on that point. C08.14 case present in the F6 group.
- Own probes: 32 forged bench shapes through `ts-lean report` (ghost, `__proto__`/`constructor`/`toString` names, non-string/missing module and fn, path-ish and wrong-case module, swapped bugs, extra and duplicate entries, bad verdict, REFUTED without replay, BOUNDED with replay, wrong/missing/string `confirmedCount`, null/array/string entries, bench null/array/string, entries not an array, empty entries, 1,000,000-character name): every forgery exit 1, the clean bench and a reordered complete bench exit 0, an `smt-analyze/3` document exit 2. Real `ts-lean analyze --bench`: `smt-analyze/4`, four entries in key order module, fn, bug, verdict, all REFUTED by spec, `confirmedCount` 4, `claimInvariants` of the written report `[]`, two runs byte-identical. No consumer of `smt-analyze/3` is left (only historical task/decision text, the refusal tests and the refusal sentence in `docs/cli.md`); dashboards, scripts and the timings writer (keyed by `bug`, unchanged) were grepped.
- Mutations (own, beyond the implementer's 24): 16 in claims.ts / analyze.ts / report.ts (confirmedCount comparison, count over any query, duplicate index, unknown-bug branch, replay `&&`->`||`, catalogue swap, unbounded name, BOUNDED/unconfirmed rules, wrong module constant, reversed entries, report accepting any/`/3` format, missing-entry loop, module check, fn from bug): 15 killed; **N3 (duplicate remembers the last occurrence instead of the first) survived** because the duplicate test used two copies. Fixed in-task: `claims.test.ts` "an entry repeated three times names the FIRST occurrence each time"; N3 now killed. F6 walks: per-entry `some()` over a copy of the bench entries (F1) and a per-row `find` over a slice of `smt.functions` (F2) both killed by the F6 group; controls (a linear extra `filter` over the smt rows F3, a linear extra read per bench entry F4) survive as required.
- Checks: `spec/scripts/check-ccr.mjs`, `check-registries.mjs`, `check-links.mjs` exit 0; five `scripts/gen-*.mjs --check` exit 0 after the rebase (R4: nothing to regenerate); `pnpm typecheck:packages` 0; front hygiene ok; full `pnpm check` result in the merge entry below.
- Full gate: one `pnpm check` on the rebased tree (base a6e7acb1): exit 0, all steps passed, `Tests 3 failed | 10236 passed`, exactly 3 KNOWN-FAILURE evaluate-decision lines, no load-only timeouts. (It overlapped with another agent's check that started 15 s earlier; load stayed under 40.) Merged ff-only under the tsl-main lock; trackers regenerated on main.
- Main moved twice after the full run (translate tests and plan files only, other package): re-ran the five `gen-*.mjs --check`, `typecheck:packages`, the three spec scripts and `claims.test.ts` + `report.test.ts` on the final rebased tree, all green.
