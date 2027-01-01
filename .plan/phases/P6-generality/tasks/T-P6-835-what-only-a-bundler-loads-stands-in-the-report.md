---
id: T-P6-835
title: "What only a bundler loads stands in the report: ES syntax in a folder of CommonJS, and an import without an ending"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-01T15:49Z
size: S
priority: critical-path
depends_on: [T-P6-826]
human_gate: null
touches:
  - "packages/front/src/imported-files.ts"
  - "packages/front/src/project.ts"
  - "packages/front/test/imported-files.test.ts"
  - "packages/translate/test/recorded/**"
  - "spec/changes/CCR-EL-847.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-847
---

# T-P6-835 — What only a bundler loads stands in the report

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O5, found by the reviewer of T-P6-826. The coordinator decided how it is treated and ordered it after T-P6-826 and before T-P6-505.

## Goal
A result that holds only because a bundler loads the files says so, in the entry where `paths` stands already (`a:files.1`).

## Why
With `moduleResolution: bundler` TypeScript takes two things without an error that Node 22 and 26 do not load:
1. **ES syntax in a folder of CommonJS.** With `module: esnext` the compiler writes `export` into `i.js`, and the nearest package.json says `"type": "commonjs"`. Node: "Unexpected token 'export'", also for the file by itself. ts-lean says nothing. `npm init` of npm 11.20.0 writes this `type` into a fresh package.json; that of 10.9.8 writes none.
2. **A relative import without an ending** (`./i` for `i.ts`, `./d` for `d/index.ts`) in an ES module. Node: ERR_MODULE_NOT_FOUND and ERR_UNSUPPORTED_DIR_IMPORT. Without a build ts-lean has no entry. With `i.js` built beside it the entry says "Node loads i.js", which is untrue for an ES module.

## Decision of the coordinator (2027-01-01)
Accepted, with an entry in the report, as for `paths`; no refusal. `bundler` says that something other than Node loads the files, the plan has one rule for that case, and the values of the functions do not change.

## Instructions
1. The entry names the file and the package.json, says that Node itself does not load the file and that the result holds only for a program that a bundler has made, and how to get rid of it (`"type": "module"`).
2. It counts as an open assumption wherever the entry of `paths` does, so a strict run treats both alike.
3. Where Node alone can be meant (module node16, node18, node20, nodenext) nothing changes.
4. An import without an ending gets the same entry, in the same words whether the JavaScript is built or not. Where the compiler writes `require`, Node finds the file, and nothing is said of it.
5. Count the entries in qadi and the five outside projects, and which recordings change.

## Acceptance criteria
- [ ] Rows for both cases, built and not built, compared with the Node that runs the test → exit 0
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `node scripts/record-tsir.mjs --check`: unchanged, or each difference with its reason
- [ ] The count of instruction 5 stands in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A refusal of either case.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
