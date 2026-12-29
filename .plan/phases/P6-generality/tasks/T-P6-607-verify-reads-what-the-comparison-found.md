---
id: T-P6-607
title: "A theorem about a function that the comparison with Node refutes says so, and verify fails; a function that was not judged is not compared"
phase: P6
lane: drt
status: done
owner: obj-O2
claimed_at: 2026-12-29T05:50Z
size: M
priority: critical-path
depends_on: [T-P6-604]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/node-comparison.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/claims.test.ts"
  - "spec/components/013-tsl-report.md"
  - "docs/cli.md"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/drt-nothing-compared.test.ts"
  - "packages/cli/test/proven-limits.test.ts"
  - "packages/drt/src/run.ts"
  - "spec/changes/CCR-EL-607.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-607
---

# T-P6-607 — verify reads what the comparison found

> **Filed 2026-12-29T05:38Z under PROTOCOL §16** (O1) by obj-O2, on the coordinator's order, from a question in T-P6-604.

## Goal
A theorem about a function that the comparison with Node refutes says so in its own line, and `verify` fails for that reason. A function whose comparison was not judged is not compared.

## Why
Run from the shell on 2026-12-29 at b1ff6c051, with `fixtures/apps/clash.ts` as a new file:

```ts
Math.max = () => 1
export function clash(x: number): number { return Math.max(0, 0) }
```

The first line is refused (TSL-E242), `clash` is translated: Lean answers 0, Node 1. The theorem: `theorem clash_zero (x : JsNum) : clash (ε := Empty) x = pure (JsNum.int 0) := by rfl`.

- `drt --profile pr`: exit 1, `DIVERGENCE v:apps/clash.ts#clash [ok/ok] confirmed, 200 case(s)`.
- `verify` with that report in `.reports/tsl/drt/pr.json`: **exit 0, `verdict pass`**. `clash_zero: PROVEN · rests on …`, no word of the divergence, and `compared: "itself"` in `report.json`.

`wasCompared` counts a case that diverged as a comparison, which it is; nothing else in `verify` reads what the comparison said, but the input domains. Two proof files were left out of that run (the refused line makes the front end refuse two Effect modules too).

Check-step 80 fails on such a function by itself, so main was covered while that step ran.

## Instructions
1. **A confirmed divergence of a function.** Every theorem that is about it, or rests on it through calls, says so in its own line, and `verify` fails with a reason of its own: not PROVEN with a remark. A divergence of a function that no theorem rests on is listed, and fails under `--gate`.
2. **Not judged, a timer still pending after the runner's 100 ms, a DRT run that ended early or is of another state of the program:** not compared, with the reason. Go through the other warnings of the DRT report and say for each whether it belongs here.
3. A `fault` is a divergence here. A flaky one is not: nobody showed it again, `report` has always said `untested` of it, and the function is not compared, with that reason (decided 2026-12-29; first filed as a divergence). The `divergences` of a function are 0 for a `fault`: it stands only in the report's list.
4. Decide what a function is that has both agreeing cases and harness failures, and write it down.
5. A project without a DRT report stays as it is: `never compared with Node` is honest.
6. `report` on the same documents: whether it is right on each of these rows, and that both commands say the same.

## Acceptance criteria
- [x] The first row is the program above, from the shell with the real report: `verify` fails, and the lines of the function and of the theorem name the divergence
- [x] Rows for a theorem that rests on a refuted function through a call, a refuted function without a theorem (with and without `--gate`), a flaky divergence, a `fault`, a harness failure, a function not judged and a pending timer, in `verify` and in `report`; each red without its rule
- [x] The committed report and digest of the corpus claim nothing else than before
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- That `clash` is translated at all although the first line replaces `Math.max`: T-P6-490.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T06:56Z · obj-O2 · claimed → review
- Did: branch `tsl/T-P6-607-on-604`, c712fd972, b6b68ccc9 and 61dc6e8c7 on 5b1c46f1e (gate B's tree, T-P6-598, 602, 600, 593, 604). `readDrt` in `claims.ts` is the one reader of a DRT report, for `verify` and `report`. A theorem about a function that Node refutes, or that rests on one through calls, says so in its own line, and `verify` ends 1 with the boundary `fidelity-refuted`. A refuted function without a theorem is listed, and fails under `--gate`. Not judged, a pending timer, a run that ended early or of another program state: not compared, with the reason. Without a DRT report nothing changes.
- Acceptance: the first row from the shell, with the real report: with the theorem `clash_zero`, `verify` and `verify --gate` exit 1, "verdict fail: Node refutes what 1 of 950 theorems rest on"; without a theorem `verify` exits 0 and `--gate` lists the function and fails. The corpus: on one tree, `verify --gate` with the code of 5b1c46f1e and with 61dc6e8c7 exits 0 and writes the same 2,124,704 bytes; nothing committed changes. 227 functions are compared there themselves and 30 through others. The digest as such is made again for gate E, after T-P6-593. `pnpm check` is left to the sentinel (§9.2).
- Tree: clean
- Baseline-only: none
- Probes: 21 mistakes, each red; one was green first and has a row now.
- Regenerated artifacts: none; spec 013 §2.3, §3, §7, CCR-EL-607, `docs/cli.md`
- Flakes: none
- Evidence: on this head verify, drt-gate, proven-limits, theorem-notes-on-screen, one-throw and run 627 passed, one skipped (for Node 22); claims, report, drt-nothing-compared, tsrunner, vitest-projects 444 with one-throw; types, registries, links, ccr, dod-table 0.
- Deviations: a flaky divergence is no refutation, the function is "not compared". Agreeing cases beside failures of the harness: not compared. The other warnings of a DRT run (outside ratio, clock, depth, cut short) take no claim away.
- Open: `clash` itself is refused by T-P6-490 when that lands; the row then needs another program with a real divergence.
- Next: review

### 2026-12-29T10:57Z · obj-O2 · review → review
- Did: the two remarks of the review and the rebase onto the repaired T-P6-604: `tsl/T-P6-607-on-604b`, a09bb4cbb (its own commits are the last four). (1) A listed divergence counts whether or not `functions` has its declaration, and the counts of two entries of one key are added. (2) A divergence for which the project has no translated function fails the verdict; verify names it in a line of its own and in the last one, and the report has `unplacedDivergences`, a key that is there only then. One of a module of the project whose TSIR has changed since stays with STALE COMPARISON.
- Acceptance: rows for (1), and for a function, an untranslated declaration and a module that the project does not have. Eleven test files: 1,109 of 1,109.
- Tree: clean
- Baseline-only: none
- Probes: ten mistakes, each red (one was green at first: the row named a type that is not in the project).
- Regenerated artifacts: none
- Flakes: none seen
- Evidence: `spec/components/013-tsl-report.md` §2.3, CCR-EL-607. `report` already fails when the DRT report's own verdict is not `pass`.
- Deviations: none
- Open: what T-P6-604 says of a stopped worker goes through `notJudged`, so it arrives as not compared.
- Next: review; the first acceptance row from the shell on the final head.

### 2026-12-29T11:10Z · a091-successor · review → done (0b1479e45)
- **Did:** read the four commits. 0b1479e45 differs from a09bb4cbb only by T-P6-604's words, in three files.
- **The first criterion, from the shell on a09bb4cbb with the real report:** `clash.ts` as above; `drt --profile pr` exits 1 with the divergence. With two theorems, `clash_zero` and one whose statement reaches `clash` only through a definition of the proof file, every step of `verify` passes and yet `verify` and `verify --gate` exit 1: both theorems read "PROVEN OF THE LEAN MODEL ONLY, REFUTED BY NODE in clash", and the last line is "verdict fail: Node refutes what 2 of 951 theorems rest on". Without the theorems `verify` exits 0 and names the refuted function; `--gate` exits 1, "verdict pass, but --gate fails: Node refutes a function (above)". As in the author's run, the proof files ClassServicePort and SignatureHistory were left out.
- **Commands:** claims, drt-gate, drt-nothing-compared, proven-limits, report, theorem-notes-on-screen, verify, not-begun, one-throw, run and stopped-worker on 0b1479e45, Node 26: 924 passed, one skipped (it is for Node 22).
- **Not run by me:** the author's mistakes and the byte comparison of the corpus report; the gate (the merge runs it), `pnpm check` (sentinel, §9.2).
- **Valid for:** this head, and a move of it where range-diff shows only "=".
