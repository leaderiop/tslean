---
id: T-P6-538
title: "A project with `allowJs` is refused for the JavaScript files it holds, not for the setting"
phase: P6
lane: front
status: done
owner: obj-O1-rev-262
claimed_at: 2026-12-28T18:01Z
size: S
priority: normal
depends_on: [T-P6-04, T-P6-37]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/types/codes.ts"
  - "packages/front/test/project.test.ts"
  - "packages/front/test/ts-nocheck.test.ts"
  - "packages/front/test/any-typed-boundaries.test.ts"
  - "packages/front/test/unchecked-javascript.test.ts"
  - "packages/front/test/diagnostics.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/decisions/006-type-valid-input-only.md"
  - "spec/changes/CCR-EL-528.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-528
---

# T-P6-538 — A project that allows JavaScript and has none

> **Filed 2026-12-28T18:01Z under PROTOCOL §16** by obj-O1-rev-262, a slice of O6, on the coordinator's order. Found by obj-O6 in T-P6-498 (`.plan/OBJECTIVES.md`, O6, "Found on the way").

## Goal
A project whose tsconfig has `allowJs` and not `checkJs` is verified when every source it holds was checked, and refused with the names of the files when one was not.

## Why
T-P6-04 refuses the setting (`TSL-E007`, ADR-EL-006 clause (b)): the checker reports no error in a JavaScript file then, so its types are no evidence. Next writes `allowJs` into every new project, most of which hold no JavaScript file. `examples/nextjs-newsroom` of qadi loses all of its 300 declarations; with `allowJs` off, main extracts 30.

What can do harm is a JavaScript file that nobody checked, not the setting.

## Instructions
1. The refusal is decided by the files that the program holds. None unchecked: no refusal.
2. If there are some, find out by examples whether only what reaches such a file has to go: a global declared in a JavaScript file, `module.exports`, JSDoc types, an unchecked file that changes state. Take the narrower way only if it can be shown to be complete. In doubt the whole project stays refused, and the message names the files.
3. A file under `// @ts-check` is checked by the checker, whatever `checkJs` says: show it by comparison with the checker before it counts as checked.

## Out of scope
- A JavaScript file that comes in through a package, or beside a hand-written `x.d.mts`: T-P6-521 decides that. What is refused here today stays refused.
- Editing `tsconfig.json` files of projects.

## Acceptance criteria
- [x] A project with `allowJs` and no JavaScript file gives the same outcome as with `allowJs` off, a row
- [x] No declaration is extracted from, or beside, a JavaScript file that nobody checked: rows for the forms of instruction 2, and the message names the files
- [x] nextjs-newsroom before and after, in the handoff (../qadi is only read)
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T18:13Z · obj-O1-rev-262 · in-progress → review, 3d400ff70
- `tsl/T-P6-538-javascript-files`, one commit on main ef60779d7 (CCR-EL-528).
- **The rule** (`uncheckedJavaScriptErrors` in `packages/front/src/project.ts`): `checkJs` is not on, and the program holds a `.js`, `.jsx`, `.mjs` or `.cjs` file without `// @ts-check`. One `TSL-E007` at the tsconfig names the files, five at most, and counts the rest. The setting `allowJs` is not read any more.
- **`// @ts-check`:** the reader of the pragma that `TSL-E008` has already. A row compares nine wrong files: the checker gives the same errors under the pragma as under `checkJs`.
- **Why the whole project stays refused:** nothing in `a.ts` names the file, and `require("./a.ts").S.v = 2` in an unchecked `b.cjs` changes what `a.ts` reads. On ef60779d7 `S` and `read` were lowered with 1 behind the refusal, and Node reads 2. Most other forms were seen (an import, a wrong JSDoc type, a computed `require`), so the narrower way is not complete, by this form at least.
- **The same line in checked JavaScript is a false result on main:** T-P6-539 (a4acaf9379d5cf3d7). No row here depends on it.
- **A file of a package** counts always, whatever pragma it has: the loader asks for no diagnostics of a package. That is what main does with `allowJs` alone; T-P6-521 decides about it. With `checkJs` on nothing changes.
- **nextjs-newsroom of qadi, on a copy** (removed again): before, `TSL-E007`, so `verify` gives nothing. After: no error, 30 extracted, 241 refused, 19 re-exports, 10 types; with `allowJs` off the same numbers.
- **Run:** the six affected front files, 170 of 170; the quick checks `source-readers`, `source-rows`, `guards`, `static-steps`; four checks of `spec/scripts`. Hand mutants: nine, all killed, one (the order of the names) only after a row was added.
- **Not run:** the other front tests, the census of the libraries (luxon holds unchecked files, so it should stay refused with the same code) and compare-outputs.
- **To look at:** ADR-EL-006 clause (b) is text that the owner approved (H-14). The sentence is changed and the old one stands beside it; the coordinator is asked whether his order is enough for that.

### 2026-12-28T19:00Z · obj-O1-rev-262 · review → done
- Review: obj-O6 (a7fb9eca0ca867727) read and approved the code and the text.
- Tree: d68c4d6a15c73647d9b6c2ede66706fa866cd0fd, head f9603fe16 on main 30fe76b2e. Moved from 8f533114d on ef60779d7; `git range-diff` shows the eight commits of the stack (T-P6-538, 541, 542) as "=".
- Acceptance before the move, one run for the three tasks, `packages/` as in the final head apart from what main brought: `npx vitest run packages/front` on e400e06f2 → exit 0, 314 files, 15,549 tests; census of the libraries and its `--check` → exit 0, no recorded file changed; compare-outputs against ef60779d7 → 2 of 703 programs changed, only the text of `TSL-E007`, TSIR 0, Lean 0.
- Acceptance on the final head: tsc of the packages → exit 0; the changed test files, the front tests that main brought and four guard tests → 15 files, 798 tests, exit 0; the quick checks `source-readers`, `source-rows`, `guards`, `static-steps` → green. **Not repeated there:** the whole front suite, the census, compare-outputs. `pnpm check`: deferred to the sentinel (PROTOCOL §9.2).
- Flakes: none in these runs
- Deviations: ADR-EL-006 clause (b), text approved in H-14, was replaced. Decided by the leader on 2026-12-28 under the owner's standing delegation, reported to the owner. If the owner objects, the task is taken back with one revert.
- Open, found on the way: (1) `noCheck` switches the checker off: T-P6-541; (2) `scripts/lib/census-generality.mjs:545` decides by `checkJs` alone, which errs on the strict side; (3) `files: ["b"]` without an ending makes the TypeScript server panic, and the user sees "Unexpected EOF". (2) and (3) have no task.
- Next: the gate, as one branch.
