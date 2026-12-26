---
id: T-P6-348
title: "`holdsUnknown` walks a declaration again on every path to it: the extraction takes a time exponential in the depth of types that mention others twice"
phase: P6
lane: front
status: done
owner: wf196-impl-T-P6-348
claimed_at: 2026-12-26T18:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/unknown-holders.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/test/mutation-project-core-unknown-holders.test.ts"
  - "packages/front/test/unknown-search-once.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-348 — the search for an `unknown`, once per declaration

> **Filed 2026-12-26 by wf195-impl-T-P6-297**, found while measuring the walk of T-P6-297 (the same on `main` before it).

## Goal
Whether a type holds an `unknown` is found in a time linear in the number of declarations.

## Why
A chain of 10 tagged unions of 4 variants, each variant with two fields of the next union (`type A0 = { k: "v0"; n: number; left: A1 | undefined; right: A1 | undefined } | …`), and `export function f(x: A0): B0 { return x }` with `B0` a copy: the extraction takes 135 s on `main` (8 unions: 1.7 s; 7 unions: 0.3 s). 8 recursive unions of 16 variants, two fields each: 379 s. A syntax tree has this shape. The profile gives `holdsUnknown` nearly all of it: it takes a declaration off its set `visiting` when it leaves it, so a declaration that holds none is walked again on every path. With the declaration left in the set the same two programs take 0.2 s and 0.4 s (measured).
T-P6-335 is the same shape of walk in the translator.

## Read first
- `packages/front/src/unknown-holders.ts`
- T-P13-03 and T-P6-250 also touch this file

## Instructions
1. Red first: the chain above, with a bound on the number of declarations read, not on the time.
2. The walk only asks whether one is held, so a declaration that was met needs no second look: leave it in the set.
3. Look for the same shape (`visiting.delete`, a set copied at each step) in the other walks of `packages/front/src`; mend those with the same cause here, after a §6.3 amendment of the touches.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/mutation-project-core-unknown-holders.test.ts` → exit 0, the new case red before the fix
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What an `unknown` maps to.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:26Z · wf196-impl-T-P6-348 · in-progress → review
- Did:
  - `packages/front/src/unknown-holders.ts`: a declaration that was met stays in the set. It is on the path, or it was read to its end and holds none, because the first `unknown` found ends the search. The carrier is found at its own node, so a nested type is no longer searched again at each of its levels.
  - `packages/front/src/lower/unknown-uses.ts` (touches amended on `main`): `admittedShape` had the same defect twice: it took a declaration off its set, and it started a new search at every node. It now keeps one set of admitted declarations and one of declarations that hold none, and searches only at the positions that must hold none (a set, a library type, a map's key, a function type that throws).
  - Tests: new `packages/front/test/unknown-search-once.test.ts`; two new cases in the mutation file. The case that pinned "leaves the caller's set as it found it" states the new contract instead (no caller in `src` relied on the old one).
- Acceptance:
  - `npx vitest run packages/front/test/mutation-project-core-unknown-holders.test.ts packages/front/test/unknown-search-once.test.ts` → exit 0, 83 passed. With the two sources of `main`: exit 1, 21 failed, the chain of this task among them.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical
  - Hand-applied mutants: see Probes
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-348` → exit 0; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical; `gen-loop-examples.mjs --check` → exit 0; steps `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens` → exit 0 each. 19 affected test files (14 of the front about `unknown`, `packages/cli/test/pipeline.test.ts`, 4 of `tests/`) → exit 0, 661 passed.
- Measured (scratch projects, one run each, busy machine): the chain of the task with 8 unions 12.1 s → 0.7 s, 10 unions → 0.6 s, 40 unions → 1.1 s; 12 recursive unions over 60 s (stopped) → 0.6 s; 23 records that hold an `unknown` 18.3 s; 24 of them now 0.6 s. The 379 s program of the task (16 variants) was not run again.
- Tree: d3a86f2918b52eeb0347fd92aaa86eeeee0e33a2 (before this entry); base ef7b9a8cc
- Baseline-only: no full run made
- Probes: 32 mutants, 32 killed (8 of the search, 24 of the judgement). 8 survived a first pass (`typeofUnion` in the search; a function's parameters, its result, a map's value, an alias, a union, a list and an option in the judgement) and are killed by the rows "a shape that is not admitted is found at every position". Throwaway comparison, not committed: old and new functions gave the same answer and the same refusal text on 300,000 random types over random declarations; how many of each answer was not recorded.
- Accepted programs lost: none; the answers are the same.
- Regenerated artifacts: unchanged
- Flakes: none
- Other walks of `packages/front/src` (instruction 3), by reading every `.delete(`, every copied set and by timing chains of 13 shapes: no other has this cause. Three grow exponentially for another one and are filed: T-P6-380 (a generic tagged union is mapped again on every path), T-P6-381 (`unifyAgainst` copies its set on purpose, T-CHK-43, and answers with bindings), T-P6-382 (a tuple has no declaration, so its type is written out). A chain of `P<P<…>>` grows polynomially (60 levels: 5 to 7 s, `polymorphicRecursion`): no task.
- Deviations: 1. a second source file (amended on `main` first). 2. The bound is tested on the functions with a counting table, not on an extraction.
- Open: T-P6-380, T-P6-381, T-P6-382 (T-P6-EXIT waits on them).
- Next: T-P13-03 and T-P6-250 also edit these files; a new position in `admittedShape` that must hold no `unknown` uses `holdsNone`, which shares the set.

### 2026-12-26T18:47Z · wf196-rev-T-P6-348 · review → done
- Verdict: approved (merge first, check after, §9.2)
- Diff: inside the touches on `main` (`--touches-diff T-P6-348` → exit 0), no tracker on the branch. The change of the third argument of `holdsUnknown` is sound: no caller in `src` passed one before. Both deviations accepted.
- Acceptance, run again:
  - `npx vitest run packages/front/test/mutation-project-core-unknown-holders.test.ts packages/front/test/unknown-search-once.test.ts` → exit 0, 83 passed; with the two sources of `main` 21 fail, the chain of the task among them
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical
  - `pnpm check` → deferred to the sentinel (§9.2)
- Mutations: 24 of my own, 23 killed. The survivor also admits a declaration of the set `free` without reading its shape: equivalent, since such a declaration holds no `unknown` and is admitted anyway.
- Probes (throwaway, not committed): old and new functions agree, refusal text included, on 200,000 distinct random programs (160,254 hold none, 23,948 admitted with an `unknown`, 15,798 refused). Whole extractions, one run each: the chain of the task with 8 unions 5.1 s on `main`, 0.34 s here; 10 unions stopped at 60 s on `main`, 0.36 s here; 8 recursive unions of 16 variants (the 379 s program of the task) 0.42 s here; 10 unions that hold an `unknown` 0.35 s here.
- Pre-merge gate, on the tree rebased onto 499e294e2:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 252 files, 11141 passed (record de109b75e7b59af7)
  - the static steps of §9.2 rule 3 → exit 3 (their pass); steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions → exit 0 each
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs` → exit 0; `gen-corpus-lean.mjs --check` (158 byte-identical), `gen-loop-examples.mjs --check` → exit 0
  - source guards → exit 0, 267 passed; the 8 listed test files of the wave → exit 0, 312 passed; `scale-bound` and `pipeline` of the cli → exit 0, 70 passed; the digest test of `verify.test.ts` → exit 0
  - `main` moved after that by plan commits only: nothing to run again but `check-plan.mjs`
- R4: no regenerated artifact listed; goldens and corpus unchanged
- Baseline-only: no full run made. Flakes: none
- Open: T-P6-380, T-P6-381, T-P6-382, each another cause (read and agreed).
