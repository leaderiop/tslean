---
id: T-P6-588
title: 'Lake is the first process behind the wall, so nothing writes any more once its end is told'
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2026-12-29T00:32Z
size: S
priority: critical-path
depends_on: [T-P6-472]
human_gate: null
touches:
  - "packages/cli/src/lean/wall.ts"
  - "packages/cli/test/lean-wall.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-588 — Lake is the first process behind the wall

> **Filed and claimed 2026-12-29T00:32Z under PROTOCOL §16** (O1) by obj-O1, on the coordinator's order, from findings 2 and 3 of the review of T-P6-517 by a23725fad9c9aea9e. An edge of T-P6-316.

## Goal
When a call behind the wall has returned, no process of it is left that could write, and nothing behind it shows the environment of the program that built the wall.

## Why
The first process of the namespace is a helper of `bwrap`. It tells the exit code of `lake` before the namespace is gone: in 3 of 8 runs a process of the package wrote after the call had returned. It also shows its own environment in `/proc/1/environ`, with the folder where it was started. No false result is known from either: the audit reads the files later, in a process of its own. But `wall.ts` and EL-COMP-013 say that all processes end with the call, and the store of T-P6-517 rests on that.

## Instructions
`--as-pid-1`: `lake` is the first process itself, and the kernel tells its end only once all the others are gone. The probe asks for it.

## Acceptance criteria
- [x] A row, red before: `/proc/1/environ` holds the given environment only
  `npx vitest run packages/cli/test/lean-wall.test.ts -t "the program is the first process"`: before `PATH SHLVL TSL_TEST_COMMAND /usr/bin/bwrap`, now `HOME LANG PATH TMPDIR /bin/sh`
- [x] The same row, red before: eight processes in sessions of their own write in a loop; after the call has returned nothing changes, ten times
  the same row without its first line, on the wall as it was: red 3 of 3 (the files grew after the return); green now
- [x] A `bwrap` that leaves the option out gives no wall, and the reason says so
  row "is none where `bwrap` does not do what it is asked"; the whole file 27/27
- [x] Hand-applied mutants of each new branch are killed
  n1 (the option), n2 (the check), n3 (the answer of the probe): 3 killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T00:34Z · obj-O1 · ready for review
- **Rule:** the first process of the namespace is `lake`. The kernel ends every other process of the namespace before it tells that one's end.
- **What changes for a call:** a signal that a program sends to itself has no effect on the first process of a namespace, unless it handles it. An `abort()` still ends it, with 139 instead of 134; both are above 128, which `adapter.ts` takes for no answer.
- **Programs lost:** none here. A `bwrap` that does not know `--as-pid-1` gives no wall, and `verify` says why.
- The specification said already that all processes end with the call (EL-COMP-013 §1.2); it is not changed.
- Head of the code: 0ec5490c6, on b579a5091.

### 2026-12-29T00:45Z · obj-O1-a091 (review) · approved at 0ec5490c6, done
- Read: the difference to b579a5091. The kernel ends every process of the namespace before it tells the end of the first one, so the rule holds without a wait of ours; the probe asks for the number and refuses the wall without it.
- **The reproduction of the finding, on the code of T-P6-517 with this option added:** two lists of the build folder, 100 ms apart, right after `lake` had returned. Before 4 of 12 runs differed, now 0 of 25, at a load of about 60. `/proc/1/environ` holds the given variables and `PWD`, which `bwrap` sets to the folder where the call starts.
- **A failure that ends with 0:** not found. Tried as first process: `abort()` and a read of address 0 give 139, the limit of processor time 137. Signals 9, 15 and 11 sent to it from inside do nothing, and the program ends with its own code. The real `lean` gives 139 instead of 134 for a recursion without end, and 1 for a false proof, as before. All codes above 128 are no answer for `adapter.ts`.
- Run on 07277d70c: `lean-wall.test.ts`, 27 of 27.
- Not run by me: the mutants, the other test files of `verify`, step 89 and a whole suite. The author runs the test files and the step now; the gate that carries this runs the suite.
