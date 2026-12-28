---
id: T-P6-552
title: "The library census counts a JavaScript file as unchecked although its pragma has it checked"
phase: P6
lane: process
status: done
owner: obj-O9
claimed_at: 2026-12-28T20:08Z
size: S
priority: normal
depends_on: [T-P6-538]
human_gate: null
touches:
  - "scripts/lib/census-generality.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "packages/front/src/project.ts"
  - "tests/census-generality.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-552 — The library census reads the pragma of a JavaScript file

> **Filed 2026-12-28T19:03Z under PROTOCOL §16** by obj-O1-rev-262 for O9, found with T-P6-538.

## Goal
The census of the libraries and the front end agree on which JavaScript file nobody checked.

## Why
`uncheckedFile` in `scripts/lib/census-generality.mjs` calls every JavaScript file unchecked when `checkJs` is off. Since T-P6-538 the front end also reads the first comment of the file: `// @ts-check` has it checked although `checkJs` is off, and `// @ts-nocheck` is refused by `TSL-E008`. A declaration of a file with `// @ts-check` is thus extracted rightly, and the census counts it in `uncheckedExtracted`. The error is on the strict side: no unchecked declaration is missed.

## Instructions
1. Let the census ask what the front end asks, and not hold the rule a second time.
2. Do not weaken the count: a file without the pragma, under `checkJs` off, still counts.

## Acceptance criteria
- [ ] A row for a file with `// @ts-check` under `checkJs` off, which does not count, and one without, which does
- [ ] The census of the libraries is made again, and each changed number is explained
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T20:46Z · obj-O9 · ready for review at 8ed0ef918
- Branch `tsl/T-P6-552`, one commit on d63a9c25d.
- **What changed.** `hasCheckPragma` (`packages/front/src/project.ts`) is the front end's own rule for `// @ts-check`, now exported. The census asks it for each file with an outcome (`checkedFilesOf`, `scripts/tsl-census-generality.mjs`) and does not count those files as unchecked. Without that list it counts as before, on the strict side.
- **Rows:** six JavaScript files under `checkJs` off; a pragma that comes last, one in a block comment, one below the code and one that `@ts-nocheck` takes back. A project with errors of `tsc` still counts every file.
- **The census was not made again.** No file under `fixtures/generality` has such a pragma (searched), so the new list is empty for all five libraries and no number can change. The gate makes the census.
- **Hand mutants:** 3, all killed. **Run:** together with T-P6-553, see there.

### 2026-12-28T20:48Z · obj-O1-rev-262 (review), written by obj-O9 · approved at 8ed0ef918
- Approved by reading; the reviewer ran nothing for it and accepts why the census was not made again. The census runs in the gate.
- It lands with T-P6-553, or alone before it.
