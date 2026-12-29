---
id: T-P6-387
title: "The content hash of a program with `paths` depends on where the checkout is"
phase: P6
lane: front
status: claimed
owner: obj-O2
claimed_at: 2026-12-29T00:20Z
size: S
priority: normal
depends_on: [T-P6-326]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/paths-base-in-the-content-hash.test.ts"
  - "packages/translate/test/recorded-tsir.test.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "tests/record-tsir.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-387 — The content hash of a program with `paths` depends on where the checkout is

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf198-impl-T-P6-363, from finding F1 of its review.

## Goal
The TSIR of one program is the same document in every checkout, its content hash included.

## Why
A tsconfig with `paths` makes TypeScript give the option `pathsBasePath`, an absolute path. `serializableOptions` (`packages/front/src/lower/module.ts`) leaves out `configFilePath` for that reason, but not this one, so `project.compilerOptions` and the `contentHash` over it differ between two checkouts. Measured with `packages/front/test/fixtures/project-outside-root/paths-import`. T-P6-363 writes a neutral path in its recordings and makes the hash again, so its tests do not see it; the program of a user does.

## Read first
- `packages/front/src/lower/module.ts`: `serializableOptions`
- `packages/translate/test/support/recorded-program.ts`: `inTexts`

## Instructions
1. Red first: extract the same program below two roots and compare the documents. Rows: `paths`, `baseUrl` if TypeScript still takes it, `rootDir`, `outDir`, `declarationDir`, `tsBuildInfoFile`, an option inherited by `extends`.
2. One rule for every option that holds an absolute path, not a second name in the list: below the root it is written relative to it. Say what an option outside the root becomes.
3. The recordings of T-P6-363 whose text changes are made again with `node scripts/record-tsir.mjs --all`.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/paths-base-in-the-content-hash.test.ts` → exit 0, red before the fix
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Absolute paths in the messages of a refused project.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
