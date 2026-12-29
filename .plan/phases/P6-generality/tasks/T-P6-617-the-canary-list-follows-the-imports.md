---
id: T-P6-617
title: "The list of the TypeScript canary names each module that we import and the candidate does not have"
phase: P6
lane: process
status: done
owner: obj-O3-rev-409
claimed_at: 2026-12-29T11:07Z
size: S
priority: critical-path
depends_on: [T-P6-501]
human_gate: null
touches:
  - "scripts/ts-canary-known.txt"
  - "tests/ts-canary-modules-guard.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: ["aeefe41f8"]
---

# T-P6-617 — The list of the TypeScript canary names each module that we import and the candidate does not have

> **Filed 2026-12-29T11:07Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order. Owner: obj-O3-rev-409. Reviewer: ab8aa09ce4c03d8c2. Follows T-P6-501.

## Goal
The nightly shows the move to TypeScript 7.1.2 (T-P6-505) as the known failure again, and a new import of a module of TypeScript is seen here, before the night sees it.

## Why
The nightly run 52491423285 (663fb05c9) is red in `ts-canary` with "not the known failure". The list and that run differ in one line: `missing typescript/unstable/fs`. `packages/front/src/tsapi.ts` imports that module since eb6ae2923 (T-P6-545, 2026-12-28 19:54), and the list is from 13:11 of that day. In 7.1.2 no name under `typescript/unstable/` is left, so each of them that we import is missing there.

## Instructions
1. The line comes into the list, as the run printed it.
2. A row that every gate runs: the modules `typescript/unstable/*` that the files of `packages/` import, those that the canary type-checks, are exactly those that the list calls missing.

## Acceptance criteria
- [x] Before the change of the list the row is red and names `typescript/unstable/fs`
- [x] The row is red for a list that names a module that nothing imports any more
- [ ] The next nightly is looked at: `ts-canary` is green with its notice
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T11:07Z · obj-O3-rev-409 · ready for review
- **The list** gets the one line `missing typescript/unstable/fs`. It is now, line for line, the block that run 52491423285 printed under "and this run has". I compared the whole block; nothing else differed.
- **The row** is in `tests/ts-canary-modules-guard.test.ts`, which the check `guards` takes by its name, for every change. It reads the files that `packages/tsconfig.json` names, as the canary's type check does, and holds their imports of `typescript/unstable/*` against the list, in its order.
- **Tried:** red before the change of the list, with `typescript/unstable/fs` named; red for a list with a module that nothing imports; red for another order.
- **The canary itself, here, on aeefe41f8** with 7.1.2: "known failure, T-P6-505: exactly what scripts/ts-canary-known.txt names".
- **What the row does not see:** any other fact of the list, that is a new version of TypeScript or another error of the goldens. Only the canary sees those. And it takes an import that stands in a comment or a string too; its message says so.
- After T-P6-505 nothing imports a name under `typescript/unstable/` and the list names none, so the row holds then without a change.
- The test stands in `SPAWNING_TESTS`, since the reader of imports lies in a file that can start a process; the check `source-readers` asked for it.
- **Open:** the next nightly, the gate.

### 2026-12-29T11:09Z · obj-O7-rev-421 · review → done
- Verdict: done at 9fd1a04fe. I tried the row on 2c93a6a3a; since then only the line in `vitest.config.ts` came, and with it the two test files that look at the list are green, 13 of 13. The list equals the block that the job `ts-canary` of run 52491423285 printed, line for line; I read it in the log.
- **The row**, tried by me: red without the `fs` line, for a module too many, for a new import in another package, for an `import()` in a test, and for a list whose lines have another form. Green as it is, 2 of 2. The order is by code unit on both sides.
- **It is the same set of files:** the type check also takes 35 fixtures that a test imports, which the row does not read. None of them names `typescript/unstable/`. An import there would be seen by the nightly only.
- Not run by me: the canary itself (run by the author on aeefe41f8), the gate. The next nightly is looked at by whoever lands this.
