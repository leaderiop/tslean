---
id: T-P6-553
title: "A file without an ending in the list `files` stops the TypeScript server, and the user sees its stack"
phase: P6
lane: front
status: in-progress
owner: obj-O9
claimed_at: 2026-12-28T20:08Z
size: S
priority: normal
depends_on: [T-P6-538, T-P6-552]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/support/kept-checker.ts"
  - "spec/changes/CCR-EL-553.md"
  - "packages/front/test/project.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: []
evidence: []
---

# T-P6-553 — A listed file without an ending stops the TypeScript server

> **Filed 2026-12-28T19:03Z under PROTOCOL §16** by obj-O1-rev-262 for O9, found with T-P6-538.

## Goal
A project that lists such a file gets a refusal that names the file, not the stack of another program.

## Why
With a file named `b` on disk, without an ending, and `"files": ["a.ts", "b"]` in the tsconfig, `ts-lean extract` exits with 1 and prints:

```
panic: ScriptKind must be specified when parsing source file: …/b [recovered, repanicked]
goroutine 35 [running]:
```

and the loader reports the end of the connection ("Unexpected EOF"). `allowJs` on or off makes no difference. The `tsc` of the same version stops with the same panic, so the defect is TypeScript's. No false result comes of it: nothing is written.

It needs the file itself. `"files": ["b"]` with a `b.ts` or `b.js` on disk loads as it should, and with neither the refusal is `TSL-E001` with the text of the compiler (TS6231).

## Instructions
1. Refuse the project before the server is asked, or turn the end of the connection into a project error at the tsconfig that names the file.
2. Look for other ways to such a file: `extends` with a list of its own, a triple-slash reference.
3. Look whether TypeScript knows the defect, and name its issue if there is one. Report nothing there yourself.

## Acceptance criteria
- [ ] A row for the listed file without an ending: a refusal that names it, no stack
- [ ] Rows that `"b"` beside `b.ts` still loads, and that `"b"` with no file keeps its refusal
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
