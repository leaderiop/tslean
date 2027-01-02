---
id: T-P6-891
title: "An ES module that takes a CommonJS file's own \"module.exports\" has one value in Node 22 and another in Node 26: refused, and the rule for two Nodes stands in the spec"
phase: P6
lane: front
status: in-progress
owner: obj-O5
claimed_at: 2027-01-02T11:49Z
size: S
priority: critical-path
depends_on: [T-P6-862]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/required-modules.ts"
  - "packages/front/test/what-a-load-gives.test.ts"
  - "scripts/modules-in-two-nodes.mjs"
  - "spec/changes/CCR-EL-891.md"
  - "spec/components/007-ownership-tier1.md"
  - "packages/front/test/two-nodes.test.ts"
  - "tests/compiler-runs.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-891
---

# T-P6-891 — `"module.exports"` of a CommonJS file, asked by an ES module

> **Filed 2027-01-02 under PROTOCOL §16** (O5) by obj-O5: found while the rows of T-P6-862 were compared under Node 22.22.0 and 26.13.0.

## Goal

ts-lean gives no value to what an ES module takes from a CommonJS file by the name `"module.exports"`, for it is not the same in each Node that ts-lean supports.

## Why

`k.cts` has `const rate = 7; export { rate as "module.exports" }`, and `main.mts` has `import { "module.exports" as w } from "./k.cjs"; export const f = (): number => w`. On main `f` is extracted with the value 7. Node 22.22.0 gives 7. Node 26.13.0 gives the object of all exports, also behind an `export *`. ts-lean does not know which Node the user runs, so it is refused and not modelled by version.

## Acceptance criteria

- [ ] The name taken directly, behind one or more `export *`, and handed on by an `export … from`: refused (`TSL-E242`) with the place, under both Nodes
- [ ] What is the same in each Node stays translated: a CommonJS file asks, an ES module has the name, a type has the name
- [ ] The generated comparison of both Nodes is a script of the repository and has this form; ts-lean accepts no program of it on which the two differ
- [ ] The rule is in the spec once: an answer holds for every supported Node; where they differ, ts-lean refuses or names a premise that the user can read

## Handoff log
