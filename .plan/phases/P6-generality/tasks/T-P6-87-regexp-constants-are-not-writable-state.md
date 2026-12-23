---
id: T-P6-87
title: "A module constant regular expression that no code can write is not module state: tempo's `iso8601Match`"
phase: P6
lane: front
status: done
owner: wf132-impl-T-P6-87
claimed_at: 2026-12-22T23:25Z
size: S
priority: critical-path
depends_on: [T-P6-60]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/regexp-constants.test.ts"
  - "packages/front/test/fixtures/regexp-constants/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - ".reports/tsl/census/generality/census.json"
  - ".reports/tsl/census/generality/report.md"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-365
---

# T-P6-87 — regexp constants are not writable state

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by the orchestrator, from the open points of T-P6-60's review, measured on `main` `a373a39c8` with `pnpm -s ts-lean extract --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json --json` (220 declarations, 16 extracted, 113 refused).

## Goal
An exported `const r = /…/` is refused `TSL-E244` only when code the model does not run can really change what a read of it observes.

## Why
`iso8601Match` (`src/iso8601.ts:6`) is refused: "holds module state that the function add, which is not extracted (src/add.ts:17:1) can write". `iso8601` and `fromISO` read it, so `date()` is refused with them.

## Read first
- `packages/front/src/lower/module-init.ts`; T-P6-43 / T-P6-44 (regular expressions, `match`), T-P2-56 (module state); spec 007

## Instructions
1. Find the path by which `add` reaches the constant first; record it. A flagless, non-sticky expression still has a writable `lastIndex` (read by nothing without `g`/`y`) and can be given own properties or recompiled (`compile`, Annex B): say for each what observes it, and refuse where something does.
2. A `g` or `y` expression is real state: `test`/`exec` write `lastIndex`. It stays refused.
3. The rule must rest on what the unmodelled code can do to THIS value, not on the constant's name or on tempo's shape.


## Acceptance criteria
- [x] `npx vitest run packages/front/test/regexp-constants.test.ts` → exit 0: a flagless constant reachable from an unextracted function is extracted; the `g`, the `y`, the `compile` and the written-property cases are refused
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Other module state.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T00:55Z · wf132-impl-T-P6-87 · in-progress → review
- Did: `packages/front/src/lower/module-init.ts` — a writing reach no longer taints a `const` bound to a regular-expression literal without `g` and `y` (`regexConstant`) when no use in the reach can hand it to a write. Two uses join `inertUse`: the receiver of a called `test`/`exec`, and the first argument of a built-in member of a primitive string (`patternOf`: `match`, `matchAll`, `search`, `replace`, `replaceAll`, `split`). Spec 005 §2.1 (rev 1.37), CCR-EL-365.
- Instruction 1, the path: `add` names `date`, `date` names `iso8601Match` (also through `iso8601` and `fromISO`). The write is not on the constant: `add` also names `addDay`, which calls `d.setDate(…)`, so the whole reach "writes", and `date.match(iso8601Match)` counted as handing the object on.
- Instruction 1, what observes a write to a flagless expression (Node 26 run of `"a".match(/^a$/)` after each):
  - `lastIndex = 1`: a match ignores it, a direct read sees it. `lastIndex = Symbol()`: the match throws a `TypeError` (the conversion runs under any flags).
  - `compile("b")` and an own `exec`: the result changes. An own `flags: "g"`: the match never ended (heap exhausted).
  - An own property of any other name: seen by a read of it only.
  - All of them need the object, so all are refused; a match itself writes nothing.
- Instruction 2: `g` and `y` stay state, also where the reach only reads `.source`.
- Acceptance:
  - `npx vitest run packages/front/test/regexp-constants.test.ts` → exit 0 (in the package run below).
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check` → exit 0, no file changed.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census.
  - `npx vitest run packages/front tests/vitest-projects.test.ts tests/census-generality.test.ts` → exit 0, 194 files, 9186 passed.
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception applies).
- D-13 §6 core of tempo, before → after, and the next refusal. Only `iso8601Match` changes:
  - `iso8601Match`: `TSL-E244` → extracted.
  - `date`: `TSL-E217` → same; waits on `iso8601` (`TSL-E246`, `iso8601.ts:16`, an index read; T-P6-88) and `fromISO` (`TSL-E230`, `date.ts:14`, a default in a destructuring declaration; T-P6-86).
  - `addDay`, `dayOfYear`, `yearDays`: `TSL-E217` → same, through `date`. `monthDays`: same, through `monthEnd` and `date`.
  - `sameDay`, `diffDays`: `TSL-E230` → same, overloaded (T-P6-85).
- Pre-review gate, all exit 0: the front run above; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh. 75 and 76 not run: no emitted Lean, proof or library file changes (74).
- Cheap gates, all exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-87`, `gen-loop-examples --check`, `drt-mutation --check-fresh`, `check-registries`, `check-links`, `check-ccr`.
- Tree: 7aa08521c752c66c681a0c4a602aa68d258be517 (base dfb22f151), then this entry.
- Baseline-only: no full check was run.
- Probes: 15 hand-applied mutants, 15 killed, each by `regexp-constants.test.ts` (rows in brackets):
  - the rule removed (every kept row); escapes ignored for it (the written and handed-on rows)
  - `g` dropped (GLOBAL, GLOBAL_READ); `y` dropped (the direct-analysis test); the flag test inverted; the flags read from the first slash (LETTERS)
  - the literal-kind guard dropped (SECOND_NAME); the `const` guard dropped (rebound)
  - `patternOf` not asked (MATCHED and others); `lastIndexFreeCall` not asked (TESTED, EXECUTED)
  - any argument position (REPLACEMENT); the callee-kind guard dropped
  - the primitive receiver dropped (OWN_PROPERTY, DEFINED); the built-in origin dropped (AUGMENTED); a cast receiver trusted (ANY_MATCH)
- Regenerated artifacts: goldens, corpus and digest inputs unchanged. Censuses:
  - generality: tempo 16 → 17 extracted, TSL-C3 13.71 % → 13.90 % (72 → 73 of 525).
  - controls: compare-versions 3 → 5 (`semver`, a flagless constant, and its reader `validate`); "0 extracted from unchecked input" holds.
  - zod: ten regex constants stay `TSL-E244`; the message now names the reach that builds code at run time (`overrideErrorMap`) instead of `ZodString`. This is the swap of two rows in the report.
  - qadi: 94 → 95 (`PredicateLiteral.ts#SUPPLEMENTARY_PLANE`).
- Hubs: none.
- Flakes: none.
- Evidence: `.reports/tsl/census/`; this branch.
- Deviations:
  1. The dispatch spoke of review findings; the task was `todo` with no branch and no findings, so it was claimed fresh (its notes say NEW CLAIM).
  2. Touches added on `main`: at the claim, spec 005, `spec/README.md`, `fixtures/README.md` and the generality census; by one amendment, `qadi.json` (check-step 71).
  3. A first version also checked at the use that the pattern is a regular expression. It was redundant for soundness, and it moved reads between targets of the panic sweep, whose list (`lower-panic.test.ts`) T-P6-85 holds; it was removed and that file is untouched. As a result a T-P0-69 lookup table given as a pattern (`s.match(TABLE as …)`) keeps its value too: it is converted to a string and holds no function (row TABLE, stated in §2.1).
- Open: none filed. The generality census and the spec registers are shared with T-P6-85, 86 and 88: whichever lands later regenerates the census and re-bumps the revisions.
- Next: review. Can board the train.

### 2026-12-23T01:11Z · wf132-rev-T-P6-87 · review → approved (train)
- Rebased onto `main` 42657e44c; the only conflict was the `spec/README.md` Change History cell (T-P6-81's CCR-EL-362 took revision 1.368): both entries kept, this one is now 1.369. `git range-diff`: every other commit unchanged. No tracker edit; `check-plan --touches-diff T-P6-87` → exit 0, 14 paths inside.
- R4: `tsl-census --corpus generality` re-run on the rebased tree → exit 0, no change. Goldens, corpus: `--check` exit 0. qadi census: step 71 replay, 95/986, fresh.
- Acceptance, re-run on the rebased tree:
  - `npx vitest run packages/front/test/regexp-constants.test.ts` → exit 0, 35 passed
  - `gen-tsir-goldens --check` → exit 0 (53 identical); `gen-corpus-lean --check` → exit 0 (158 identical)
  - `tsl-census --corpus generality --check` → exit 0. Tempo's outcomes re-extracted: `iso8601Match` extracted; `iso8601` E246, `fromISO` / `sameDay` / `diffDays` E230, `date` / `addDay` / `dayOfYear` / `yearDays` / `monthDays` E217, as the implementer lists.
  - `npx vitest run packages/front packages/tsir` plus census-generality, vitest-projects, mutation-scope, t-p5-08-adapter-boundary and translate's sourcemap → exit 0, 237 files, 11351 passed (contains the train-bounce guards)
  - `pnpm check`: left to the train (§9.1).
- Gates, all exit 0: typecheck:packages, check-front-hygiene, check-plan, check-registries, check-links, check-ccr, gen-loop-examples --check, drt-mutation --check-fresh, check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 88.
- Mutations (own, 10; beside the implementer's 15): 8 killed, 2 survived.
  - Killed: the `eval` sweep sparing expressions; any called member in `lastIndexFreeCall`; `test`/`exec` not called; flag `i` made state; any property read inert; an assignment target inert; a non-primitive receiver in `patternOf`; `patternOf` off for a table (its first form did not change the behaviour and was rewritten).
  - Survived: `regexConstant` widened to an array literal, and to a `new` expression (each with the `"/g"` fallback removed too; with the fallback they are equivalent). The committed guard refuses both kinds, and dropping it is killed by SECOND_NAME (implementer's mutant).
- Probes at the public interface (throwaway, removed), all refused `TSL-E244`: `Reflect.set`, `Reflect.defineProperty`, `Reflect.setPrototypeOf`, `RegExp(R).compile` (returns R itself), `compile.call(R)`, destructuring and `for…of` targets `R.lastIndex`, `(R as any)[k] =`, `++`, `ns.R.compile`, destructuring a namespace, a spread argument, a conditional argument, a class field, a default parameter, module-level `R.lastIndex =` and `R.compile`, a branded string with its own `match`, a generic receiver. A `__proto__` table is refused `TSL-E214`, so the table case of `patternOf` cannot run user code.
- The ECMA-262 claim run in Node: with `lastIndex` made non-writable, `match`, `search`, `replace`, `split`, `test`, `exec` under each of no flag, `i m s u v d` never throw, so none writes it.
- Deviations judged: 1 harmless; 2 amended on `main`, correct; 3 sound (row TABLE, spec §2.1 says it).
- Nit, not blocking: the fixture's `BUILT` row has no assertion (it is refused `TSL-E205` before this analysis).
- Baseline-only: no failure in any run above; the full check is the train's.
- Verdict: approved (train)

train: ready

### 2026-12-23T02:22Z · wf132-train-2 · review → done (merge train §9.1)
- full gate: train wf132-train-2, `TSL_CHECK_PROFILE=ci pnpm check` exit 0 on the stack top 98a05581c ("run-check: all steps passed"; Test Files 1 failed | 630 passed, Tests 3 failed | 17621 passed: the 3 failures are the KNOWN-FAILURE baseline `tests/differential/evaluate-decision.differential.test.ts`; baseline-only: yes). 1-minute load at start 9.07.
- Stack: T-P6-86, T-P6-87. Position 2 of 2. Conflicts with T-P6-86, all resolved by the train (§9.1 step 2): `spec/README.md` (append-only: both entries kept, CCR-EL-365 is now revision 1.370; registries, links and ccr checks exit 0) and `.reports/tsl/census/generality/{census.json,report.md}` (regenerated with `node scripts/tsl-census.mjs --corpus generality`, then `--check` exit 0: tempo 17 extracted, TSL-C3 13.90 %, 73/525; compare-versions 5 extracted). R4: TSIR goldens (53) and Lean corpus (158) byte-identical; neither task lists the digest.
- `main` moved during a first full gate (42657e44c to a0533f674: T-TRK-49, which touches `packages/front`; that gate had also exited 0, on 2a4032bd2). The stack was rebased onto a0533f674 without conflict and the full gate above was run again on it (§9.1 step 6).
