---
id: T-P6-546
title: "An import can name another file for the checker than for Node, and the report does not say so"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/runtime-resolution.ts"
  - "packages/front/test/runtime-resolution.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
---

# T-P6-546 — An import can name another file for the checker than for Node

> **Filed 2026-12-28T18:37Z under PROTOCOL §16** by obj-O1-rev-262. Found with T-P6-542; the rule is the proposal of its reviewer, obj-O6 (a7fb9eca0ca867727).

## Goal
Whoever reads a result sees when it is about another file than the one that Node loads.

## Why
A result is about the files that the checker found. Node can load others, and nothing says so:

- `paths`, `moduleSuffixes`, `rootDirs`, `customConditions`: with `"moduleSuffixes": [".x", ""]` and both `b.ts` and `b.x.ts`, `./b.js` is `b.x.ts` for us (2) and `b.ts` for Node (3).
- No option at all: `"imports": { "#v": { "types": "./v1.ts", "default": "./v2.ts" } }` in package.json gives `v1.ts` to the checker and `v2.ts` to Node.
- A symbolic link `l.ts` to `s.ts` is two files for the checker and one for Node, so a write through the link is missed: a false value, not only another file.

## Instructions
1. For each import between files of the project, compare the file that the checker found with the one that Node would load. Where they differ, or Node finds none, an entry of the report names the import and both files.
2. The two names of one file: refuse, or read them as one. This one changes values.
3. Afterwards bring `where` of the file options in `packages/front/src/compiler-options.ts` up to date.

## Acceptance criteria
- [ ] Each case above has a row, red on main
- [ ] A project that a bundler builds with `paths` is still accepted, with its entry, a row
- [ ] Nothing is newly refused in the fixtures and the libraries without a cause: counted
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
