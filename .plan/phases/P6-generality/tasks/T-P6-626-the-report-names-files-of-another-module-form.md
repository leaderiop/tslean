---
id: T-P6-626
title: "The DRT report names the files that Node runs as ES modules though the project says CommonJS"
phase: P6
lane: drt
status: claimed
owner: obj-O1
claimed_at: 2026-12-29T23:16Z
size: S
priority: critical-path
depends_on: [T-P6-609]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/front/src/extract.ts"
  - "packages/tsir/src/goldens.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/drt/test/module-form.test.ts"
  - "packages/cli/test/drt-module-form.test.ts"
  - "vitest.config.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/changes/CCR-EL-626.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-626
---

# T-P6-626 — A pass of the comparison says which files ran in another module form

> **Filed 2026-12-29 under PROTOCOL §16** (O1) by obj-O1, on the coordinator's word, found while T-P6-609 was built.

## Goal
Where TypeScript takes a file for a CommonJS module and Node's type stripping runs it as an ES module, the DRT report names that file among its blind spots. A project without such a file gets no new sentence.

## Why
Node takes a `.ts` file with `import` or `export` for an ES module when no `package.json` states a type. The exports of an ES module cannot be written, those of a CommonJS module can. So the entry `a:unwritten` of T-P6-609, that nobody writes such an export, cannot be refuted by the comparison for these files, and a pass does not say so.

## Instructions
1. The kind that TypeScript gives a file comes from `packages/front/src/lower/file-kind.ts` (T-P6-609). The form in which Node runs it is what the runner loads (`packages/drt/src/tsrunner.ts`).
2. The report names the files concerned, not a general sentence in `BLIND_SPOTS`.
3. A file of kind `unknown` is named too.

## Acceptance criteria
- [ ] A CommonJS project with `.ts` files: the report names each such file that the run loads, and no other one; red without the rule
- [ ] An ES project, and a CommonJS file that Node runs as CommonJS (`.js` without `import` and `export`): nothing is added, and the committed DRT reports do not change
- [ ] Merged reports of several shards name each file once
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
To run the file in the other form: T-P6-627.

## Handoff log
