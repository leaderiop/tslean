---
id: T-P6-897
title: "The command runs from an installed package: what is shipped is JavaScript, made from the sources when it is packed"
phase: P6
lane: process
status: blocked
owner: obj-O6
claimed_at: 2027-01-02T15:40Z
size: L
priority: normal
depends_on: [T-P6-883]
human_gate: null
touches:
  - "packages/cli/package.json"
  - "packages/drt/package.json"
  - "packages/front/package.json"
  - "packages/smt/package.json"
  - "packages/translate/package.json"
  - "packages/tsir/package.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-897 — The command runs from an installed package

> **Filed 2027-01-02 under PROTOCOL §16** (O6) by obj-O6, by decision of the coordinator. It is a fault and not only a cost, so it begins as soon as T-P6-883 has landed.

## Goal
Who installs ts-lean can run it, and does not pay at each start for taking types out of our sources.

## Why
- **A fault:** all packages export `./src/*.ts`, and Node takes no types out of a file under `node_modules`. Tried at aef057a25 with the packages copied into a `node_modules` folder, `--experimental-strip-types` given: `ts-lean --help` ends with `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` in Node 22.22.0 and in Node 26.13.0. It works in the repository, where the packages are links to folders outside `node_modules`. No release exists today (all packages are `private`, version 0.0.0), and docs/getting-started.md starts the command in the repository.
- **A cost:** processor time to load front, means of three: 0.97 s from .ts, 0.52 s from text without types (a hook stood in for the build), 0.37 s with a filled compile cache of Node.
- **No compile cache:** Node compares only the length and the CRC-32 of a source with the entry. Who can write into the folder can put other code there, so a verdict could be changed. It is used neither for the shipped verifier nor for the tests.

## Instructions
1. First a row that packs the packages as they would be published, installs them in a real `node_modules` outside the repository, and runs `--help` and a small `verify` there, under both Nodes. Nothing is published.
2. The starts per gate (front, cli, a full run) decide only which tests, beyond those that start the shipped command, run the built form.
3. The touches are completed when the form of the build is chosen.

## Acceptance criteria
- [ ] The command runs from a packed and installed package, in Node 22.22.0 and 26.13.0, and its verdicts and reports are those of the sources
- [ ] What is shipped is made from the sources when it is packed, never when a user starts it, and a form that is older than the sources is red
- [ ] The positions in messages, and the sources that the trust report names, are right
- [ ] The rows that start the shipped command run it in the form that users get
- [ ] The test recorder sees the source behind each built file: a changed source reuses no old result
- [ ] Processor time of a start before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- To publish a release.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
