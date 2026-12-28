---
id: T-P6-545
title: "The checker reports nothing in the sources of a referenced project, and they are extracted"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/test/project-references.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
---

# T-P6-545 — The sources of a referenced project are not checked

> **Filed 2026-12-28T18:37Z under PROTOCOL §16** by obj-O1-rev-262. Found by obj-O6 (a7fb9eca0ca867727) in the review of T-P6-542.

## Goal
A source of a referenced project is evidence only if its errors are reported.

## Why
With `"references": [{ "path": "./sub" }]` in the tsconfig, an import of `./sub/b.ts` brings the source of the other project into the program, and the checker reports no error in it. `export const n: number = "x" as string` in `sub/b.ts` is extracted as a number, on main, without a warning. The options of `sub/tsconfig.json` are not looked at either: `noCheck` and `strict: false` pass there.

## Instructions
1. Either ask for the errors of those files as the referenced project has them, with its options through the same gate, or refuse the project and name the reference. `disableSourceOfProjectReferenceRedirect` is to be looked at with it, and `where` of its row in `packages/front/src/compiler-options.ts` afterwards.
2. A reference to a project that no file imports refuses nothing.

## Acceptance criteria
- [ ] The program above, and the same with `noCheck` and with `strict: false` in `sub/tsconfig.json`: rows, red on main
- [ ] A reference that nothing uses is accepted, a row
- [ ] Nothing is newly refused in the fixtures and the libraries without a cause: counted
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
