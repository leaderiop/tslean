---
id: T-P6-892
title: "A file that imports a name which only some Node has loads only there: the premise says so, with the name"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-863, T-P6-891]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "docs/getting-started.md"
  - "packages/front/src/lower/ends-normally.ts"
  - "packages/front/src/lower/missing-exports.ts"
  - "packages/front/src/lower/node-exports-of-some.ts"
  - "packages/front/src/lower/node-modules.ts"
  - "packages/front/src/lower/required-modules.ts"
  - "packages/front/src/lower/unread-code.ts"
  - "packages/front/test/node-lacks.test.ts"
  - "packages/front/test/two-nodes.test.ts"
  - "scripts/node-lacks.mjs"
  - "spec/changes/CCR-EL-892.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P6-892 — The premise about what a Node has

> **Filed 2027-01-02 under PROTOCOL §16** (O5) by obj-O5, decided by the coordinator on the same day.

## Goal

Where a file loads in one supported Node and not in the other, each claim about it names that in words that a user understands.

## Why

`import { SlowBuffer } from "node:buffer"` loads in Node 22.22.0 and not in 26.13.0, and `import { setGlobalProxyFromEnv } from "node:http"` the other way round. Another function of the file is accepted. The claim names `a:declared-types.1`, whose text speaks of the values of a type, not of a name that is missing. Code that nobody read can also load in one Node only: `a:unread-code.debugger` says from T-P6-863 on that its loading ends normally, without a word about the Node.

## Acceptance criteria

- [ ] An import of a name that Node 22.22.0 or 26.13.0 lacks in a module of Node: the claim says that the file loads only where Node has it, with the name; the list is made from both Nodes
- [ ] `a:unread-code.debugger` says that the loading ends in the Node that runs the program
- [ ] The forms of 2027-01-02 that ts-lean accepts and the two Nodes run differently are rows that hold under both

## Handoff log
