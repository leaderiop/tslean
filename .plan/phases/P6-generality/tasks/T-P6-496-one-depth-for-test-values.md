---
id: T-P6-496
title: "How deep a test value may be depends on the free stack of the engine, so the same program and seed can give two reports"
phase: P6
lane: drt
status: done
owner: obj-O2
claimed_at: 2026-12-29T00:29Z
size: S
priority: normal
depends_on: [T-P6-484]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/test/run.test.ts"
  - "spec/components/009-drt-encoding.md"
  - ".reports/tsl/drt/pr.json"
  - "packages/cli/src/commands/drt.ts"
  - "packages/drt/test/effect-gate.test.ts"
  - "spec/changes/CCR-EL-587.md"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-496 — One fixed depth for test values

> **Filed 2026-12-28T10:32Z under PROTOCOL §16** by obj-O7, a slice of O7, on the coordinator's order. Found in the review of T-P6-484. It does not hold T-P6-484.

## Goal
The same program and the same seed give the same report, whatever the state of the engine.

## Why
Since T-P6-484 a value too deep to draw, to encode or to shrink no longer ends the run: the function is left out with the reason, or the divergence stands without a smaller input. But what is too deep is decided by the engine, when its stack is full. Measured with a chain of records that each require the next, on one machine, at the state of T-P6-484:

| records | what happened |
| --- | --- |
| 1,000 to 2,300 | drawn; shrinking overflowed in a plain process, and did not in the reviewer's runs |
| 2,300 | the list of chains was compared in one process and left out in another |
| 2,400 | compared in one process and left out in another |
| 2,450 and more | left out |

## Requirements
- A fixed depth in our own code, well below what the stack allows, counted while a value is drawn, encoded and shrunk. A measurement chooses the number; it has to be below 1,000, where shrinking overflowed.
- The report says the number, and a function that is left out for it says so.
- The catch of the stack error stays as the last net only.

## To decide
- Whether a case past the depth leaves out the case or the whole function, as now. With a fixed depth both are repeatable.
- Whether the type alone can answer: the expansion has a bound (`maxDepth`) and the smallest values of a declaration have a rank, so the depth of a type's values may be known before one is drawn.

## Acceptance criteria
- [x] A chain just below the depth is drawn, encoded and shrunk, and one just above it is left out with the number in the reason: as itself, as an optional and in a list, over several seeds.
- [x] The report is the same byte for byte in a fresh process, and in one where many other values were drawn before.
- [x] No row reaches the catch of the stack error, except the one that gives the failure on purpose.
- [x] The reports of the recorded programs change only by the stated number.

## Out of scope
- How deep a value the program under test makes itself: that stays `node-stack`.

## Handoff 2026-12-29 (obj-O2)

Branch `tsl/T-P6-496-fixed-depth`, head 7b40255a4.

**What it does.** `DEPTH_LIMIT = 200` levels of a generated value, decided from the type before a value is drawn (the second question under "To decide": yes, the type alone answers). A function whose smallest input is deeper is left out of the run, with the limit and the depth it needs. The report states the limit under its blind spots. Where the engine has no stack left all the same, the reason of the function, or `shrinkEnded` of the divergence, says so and that another run may differ; `tsl drt` prints it.

**Why 200.** Measured on this machine, the deepest chain that passes (drawn / encoded / shrunk):

| shape | stack 984 kB, Node's own | 500 kB |
| --- | --- | --- |
| records | 2984 / 1984 / 984 | |
| unions in turn | 1484 / 1592 / 734 | shrunk 374 |
| tuples | 3984 / 3468 / 1826 | |

200 is below the smallest of them at half the usual stack.

**A deviation from the acceptance text, for the reviewer to judge.** An optional of a too deep chain, and a list of them, are not left out. They are drawn with their smallest values only (none, the empty list), with `shallower` in the report and a warning that names the limit. It is the rule T-P6-448 has for the count of parts; leaving them out would lose a comparison that can be made.

**Not counted by the limit.** Values drawn from an Effect schema: they are bounded by Effect's own size.

**Acceptance.**
- Chain at the limit drawn, encoded and shrunk, one above it left out: rows in arbitrary.test.ts and run.test.ts.
- One report byte for byte: fresh processes at stack sizes 492, 984 and 1968 kB, and one at 984 kB that made four other runs before.
- No row reaches the catch except on purpose: in a throwaway copy each use of it was written to a file; three uses in the three test files, all from the row that gives the failure.
- Recorded programs: the PR profile was run (227 of 227 compared, PASS); its report differs by one line, the stated limit, and is committed. `nightly.json` is not made again: it comes from the CI run, so it has no such line until then.

**Run.** arbitrary, run and effect-gate tests of packages/drt: 150 of 150. tsc clean. Eight mistakes made by hand: seven were caught at once, and the eighth (the net removed where a smaller input is encoded) after a row was added for it.
**Not run.** The whole drt and cli suites, and the full check.

## Handoff 2026-12-29 (obj-O2), after the review of a868d9042a7000864

Head 9fd2e1a2c.

- **Copies.** `correlate` copied a structure of the case to a deeper place, so a value could have up to 368 levels. A copy that would pass 200 is undone now. A copy of the reviewer's program: nothing over 200; types with room still get their copies.
- **Counting.** A set counts two levels, a value typed `unknown` as many as it is drawn with. Both counted one.
- **What the report says.** The blind spot and §8.7 say that behind three references to a declaration only its smallest value stands, with no warning, and that a parameter drawn from an Effect schema does not follow the limit. The refusal says "the value drawn as the smallest of the type X".
- **Rows.** A record that holds itself by an optional, a list and a map; the exact limit of a copy (200 made, 201 not); a set and an `unknown`. Eight mistakes by hand are each red.
- **Run.** arbitrary, run, effect-gate: 155 of 155; then the row of the exact limit, green with the other rows on deep types (13 of 13). tsc clean. The PR profile again: PASS, 227 of 227; its report differs from main's by the one stated line.
- **Not run.** The whole drt and cli suites, the full check.
- **Open.** A copy can still take a value past the 100,000 parts of T-P6-448, which are an estimate from the type.

### 2026-12-29T01:21Z · obj-O1-rev-430 · review → done (head 9fd2e1a2c)
- Did: read the whole difference a0ddd38c5..9fd2e1a2c. The findings on 7b40255a4 (values of up to 368 levels after the copies; a blind spot that read as if every type were tried to 200 levels) are repaired in f3139e056.
- Acceptance: 1, the rows of arbitrary and run; the deviation is accepted by the reviewer and the coordinator, since an optional and a list of a too deep chain are compared with their smallest values, with a warning that names function and parameter. 2, the row with three stack sizes and a used process. 3, by the author's trial, not repeated. 4, pr.json differs by the one stated line, read; nightly.json comes from CI.
- Tree: 119140d97baac7c5233d9950ea791deab77db6f5 before this entry.
- Probes, on f3139e056: 18 types (records, tuples, lists, maps, plain objects, sets, unions, `unknown`, chains, two types that hold each other), 12 seeds of 60 cases: no value over 200 levels, on 7b40255a4 9 of the 18 types had one; each value can be encoded; types with room still get their copies.
- Mutants: none by me; eight by the author, all caught.
- Commands, on f3139e056: `npx tsc -p packages/tsconfig.json` 0; arbitrary, run, effect-gate 156 of 156. 9fd2e1a2c adds only the report of the PR profile.
- Limits: a copy can still take a value past the 100,000 parts of T-P6-448; a type that holds itself is tried to a few levels only, and the report says so.
- Not run: `pnpm check`, the whole drt and cli suites, the PR profile by me.
- Valid for: this head, and one move of it if range-diff shows only "=". Take this file whole on the rebase.
- Baseline-only: no. Regenerated artifacts: none by me. Flakes: none.
