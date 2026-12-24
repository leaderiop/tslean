---
id: T-P6-159
title: "29 test files of `packages/translate` do not load: `builders.ts` reads `FACADE` through an import cycle before it exists"
phase: P6
lane: translate
status: in-progress
owner: wf150-impl-T-P6-159
claimed_at: 2026-12-24T22:55Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/regex-term.ts"
  - "packages/translate/test/regex-literal.test.ts"
  - "packages/translate/test/module-load-order.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-159 — `FACADE` read before it exists

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf147-rev-T-P6-139`, which met it on `main` in its package suite. The review of T-P6-135 met it in `error-constructors.test.ts`.

## Goal
Every module of `packages/translate/src` can be the first one a program imports.

## Why
On `main` (bd2c6d424) `npx vitest run packages/translate/test/adapter-json.test.ts` fails to load, every time, as do `mutation-emit-facade` and `number-predicates-interpreted`:

```
TypeError: Cannot read properties of undefined (reading 'Date.timeValue')
 ❯ packages/translate/src/builders.ts:52:84
```

`DATE_SETTERS` reads `FACADE` while `builders.ts` is evaluated. When a test imports `facade.ts` or one of its imports first, the cycle evaluates `builders.ts` before `FACADE` exists. T-TRK-54 (dd23e8b2d) added that import; the failure is there at 6c6fd9d62 too, and the review of T-P6-135 saw it before T-P6-111. In a run of several files the number that fail changes with the load order: 29 of 465 in one run of both packages, 24 and 15 of those 29 in two others, and none in an earlier run. So a package suite, and the sentinel, can be red or green on the same code. With `import "../src/translation.ts"` first, the three files pass (90 tests).

## Instructions
1. Record the failure red: each of the three files alone, and a test that imports every module of `packages/translate/src` first, each in a fresh module graph.
2. Remove the eager read (`DATE_SETTERS` computed on first use) or, better, the cycle. The `touches` list is a first guess: list the exact files in the claim commit.
3. Look for other module-level reads of an import inside the same cycle.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/module-load-order.test.ts` → exit 0, red before the fix
- [ ] `npx vitest run <file>` → exit 0 for each of `adapter-json`, `mutation-emit-facade`, `number-predicates-interpreted` and `error-constructors` alone
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The rows of `FACADE`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
