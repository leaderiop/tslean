---
id: T-P6-607
title: "A theorem about a function that the comparison with Node refutes says so, and verify fails; a function that was not judged is not compared"
phase: P6
lane: drt
status: claimed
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
- [ ] The first row is the program above, from the shell with the real report: `verify` fails, and the lines of the function and of the theorem name the divergence
- [ ] Rows for a theorem that rests on a refuted function through a call, a refuted function without a theorem (with and without `--gate`), a flaky divergence, a `fault`, a harness failure, a function not judged and a pending timer, in `verify` and in `report`; each red without its rule
- [ ] The committed report and digest of the corpus claim nothing else than before
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- That `clash` is translated at all although the first line replaces `Math.max`: T-P6-490.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
