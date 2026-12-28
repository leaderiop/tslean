---
id: T-P6-538
title: "A project with `allowJs` is refused for the JavaScript files it holds, not for the setting"
phase: P6
lane: front
status: claimed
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
- [ ] A project with `allowJs` and no JavaScript file gives the same outcome as with `allowJs` off, a row
- [ ] No declaration is extracted from, or beside, a JavaScript file that nobody checked: rows for the forms of instruction 2, and the message names the files
- [ ] nextjs-newsroom before and after, in the handoff (../qadi is only read)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
