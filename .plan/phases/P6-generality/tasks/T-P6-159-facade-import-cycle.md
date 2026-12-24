---
id: T-P6-159
title: "29 test files of `packages/translate` do not load: `builders.ts` reads `FACADE` through an import cycle before it exists"
phase: P6
lane: translate
status: done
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
- [x] `npx vitest run packages/translate/test/module-load-order.test.ts` → exit 0, red before the fix
- [x] `npx vitest run <file>` → exit 0 for each of `adapter-json`, `mutation-emit-facade`, `number-predicates-interpreted` and `error-constructors` alone
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The rows of `FACADE`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T23:02Z · wf150-impl-T-P6-159 · in-progress → review
- Did: removed the line `export { REGEXP_NO_CODEC } from "./codec.ts"` of `packages/translate/src/regex-term.ts`. Its only importer was `regex-literal.test.ts`, which now imports the constant from its owner, `codec.ts`. That edge closed the cycle `facade → regex-term → codec → types/lean-names → program → builders → facade`; without it `facade.ts` always runs before `builders.ts`, so `DATE_SETTERS` stays an ordinary constant and `builders.ts` is unchanged. New `module-load-order.test.ts`: each of the 34 modules of `packages/translate/src` is imported first, in a fresh module graph.
- Red before the fix (d322c4cba): `module-load-order` exit 1 (1 failed, 34 passed: only `facade.ts` as the entry fails); `adapter-json`, `mutation-emit-facade`, `number-predicates-interpreted`, `error-constructors`, each alone: exit 1, `reading 'Date.timeValue'` at `builders.ts:52:84`.
- Acceptance:
  - `npx vitest run packages/translate/test/module-load-order.test.ts` → exit 0, 35 passed
  - `npx vitest run packages/translate/test/<file>.test.ts`, each alone → exit 0: `adapter-json` 22, `mutation-emit-facade` 64, `number-predicates-interpreted` 4, `error-constructors` 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0; `npx vitest run packages/translate/test/regex-literal.test.ts` → exit 0, 5 passed; `npx vitest run tests/vitest-projects.test.ts` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` with the ten static steps of §9.2 plus `53-loop-examples` and `74-corpus-lean` → exit 0, all ok.
- Suite: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 246 files, 3790 passed; RECORDED 10126285ced2a6ae, tree e44776d621c1f1d1.
- Tree: code commit ed1e7dd76, tree 0348623f1a6b; base d322c4cba
- Baseline-only: yes (no failure at all in the suite)
- Mutations (2 run, 2 killed): the re-export restored → `module-load-order` "facade.ts loads as the first module"; a module-level read of a `codec.ts` constant added to `types.ts` (the other cycle) → `module-load-order`, among others "codec.ts loads as the first module".
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: (1) the claim replaced `builders.ts` in `touches` by `regex-term.ts` and `regex-literal.test.ts`: the cycle is cut, no read is made lazy. (2) The assignment asked for no package suite by the implementer; §9.2 item 1 keeps exception (c) of §7 (import graph change), so the suite was run once.
- Open: two smaller import cycles stay: `types → codec → types, typeof-unions → shapes` and `convert/effect/expr/stmt/funs/model-run`. Neither has a module-level read of the other modules today (all 34 entries load), and the new test fails if one appears. The first exists partly for the same kind of re-export (`EFFECT_NO_CODEC`, `types.ts:161`).
- Next: review. No hub is held.

### 2026-12-24T23:06Z · wf150-rev-T-P6-159 · review → done (approved)
- Did: reviewed the diff, rebased onto `main` 9d7284e0d (plan commits only, no conflict), ran the pre-merge gate of §9.2. No code or test changed by the reviewer.
- Scope: `node scripts/check-plan.mjs --touches-diff T-P6-159` → exit 0; no tracker on the branch. No other file imports `REGEXP_NO_CODEC` from `regex-term.ts`.
- Acceptance, re-run: `module-load-order` → exit 0, 35 passed; each alone → exit 0: `adapter-json` 22, `mutation-emit-facade` 64, `number-predicates-interpreted` 4, `error-constructors` 3, `regex-literal` 5 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `pnpm check`: deferred to the sentinel (§9.2).
- Red, reproduced with the re-export restored: `module-load-order` exit 1 (only `facade.ts`), the four files exit 1, `reading 'Date.timeValue'`.
- Second method: each of the 34 modules imported by plain `node --experimental-strip-types` in its own process → all load; `facade.ts` of `main` fails the same way (`Cannot access 'FACADE' before initialization`). An import-graph scan finds two cycles left, the two of the implementer's Open line.
- Mutations of the source (4 run, 4 killed by `module-load-order`): the re-export restored → `facade.ts`; an edge `regex-term → types` without an eager read → `facade.ts`; an eager read of `expr.ts` in `effect.ts` → `expr.ts`; an eager read of `convert.ts` in `builders.ts` → `convert.ts`, `model-run.ts`.
- Mutations of the test: `modulesIn` not recursive → "finds the modules" fails; `vi.resetModules()` dropped with the cycle restored → 35 pass, so the reset is what makes each module the entry.
- Pre-merge gate: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, `REUSED … 3790 passed (3790), files 246 passed (246); record 10126285ced2a6ae, tree e44776d621c1f1d1` (printed in the reviewer's run); the ten static steps of §9.2 plus `53-loop-examples` and `74-corpus-lean` → exit 3 (partial pass), all ok; `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `gen-loop-examples.mjs --check` → exit 0; the 8 cross-package files of the wave prompt → exit 0, 312 passed.
- Deviations: both accepted. (1) cutting the cycle is what Instruction 2 prefers, and `touches` were set in the claim; (2) §7 exception (c) does ask for the suite.
- R4: no regenerated artifact is listed or changed.
- Baseline-only: yes (no failure at all)
- Verdict: approved, merged under §9.2.
