---
id: T-P6-739
title: "An import attribute that Node does not take refuses the project"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-30T22:33Z
size: S
priority: normal
depends_on: [T-P6-685]
human_gate: null
touches:
  - "packages/front/src/imported-files.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "docs/unsupported-features.md"
  - "packages/front/test/imported-files.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-739.md"
ccr: CCR-EL-739
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P6-739 — An import attribute that Node does not take

> **Filed 2026-12-30 under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order. Found by the census of T-P6-685: the only one of its programs that Node does not load and of which the report says nothing.

## Goal
An `import`, `export … from` or `import()` with an attribute that Node does not take for that file refuses the project, with the place and what Node says. The source shows it, so no assumption stands for it.

## Why
`import { v } from "./b.ts" with { type: "json" }` and `with { foo: "bar" }` are accepted without an entry. TypeScript reports nothing. Node 26.13.0 loads nothing of the file. Each run on 2026-12-30:

| Import | Node |
| --- | --- |
| `./d.json` with `type: "json"`, also in `export … from`, `export *` and `import()` | runs |
| `./d.json` without an attribute, or with an empty `with {}` | ERR_IMPORT_ATTRIBUTE_MISSING |
| a JavaScript file or `node:fs` with `type: "json"` | ERR_IMPORT_ATTRIBUTE_TYPE_INCOMPATIBLE |
| any file with another key (`foo`, `resolution-mode`), or with the type `css`, `text`, `bytes`, `wasm`, `javascript` | ERR_IMPORT_ATTRIBUTE_UNSUPPORTED |
| a JavaScript file with an empty `with {}`, `import(x, {})`, `import(x, undefined)` | runs |
| `import type … with { "resolution-mode": "import" }`, or with any other attribute | runs (dropped) |
| a `.ts` file with `type: "json"` | runs when Node strips the types; the compiled file is JavaScript, where it does not |

## Instructions
1. The rule asks what kind of file Node loads, which `packages/front/src/imported-files.ts` knows already, and refuses every attribute that is not `type: "json"` at a JSON file.
2. An import of JSON without the attribute throws in an ES module; in a CommonJS file `require` takes it. Say what we do with each.
3. `import()` with a second argument that is not a literal: say what is known of it.
4. The price on the programs of `compare-outputs`.

## Acceptance criteria
- [ ] Each line of the table has a row, run in Node, as `import`, `export … from` and `import()`
- [ ] The price is written down
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T21:58Z · obj-O9 · filed
- Taken after T-P6-685, by obj-O9.

### 2026-12-30T22:33Z · obj-O9 · todo → claimed
- Branch `tsl/T-P6-739`, on the head of T-P6-685 (a1b0eb0b4), whose code it follows.
