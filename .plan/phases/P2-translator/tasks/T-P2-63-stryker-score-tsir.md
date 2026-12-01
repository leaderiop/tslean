---
id: T-P2-63
title: "Raise the Stryker mutation score of @ts-lean/tsir to ≥ 80 (DoD merge-gate 45)"
phase: P2
lane: process
status: review
owner: wf26-impl-T-P2-63
claimed_at: 2026-12-01T07:18:12Z
size: L
priority: normal
depends_on: [T-P2-16]
human_gate: null
touches:
  - "packages/tsir/test/mutation-*.test.ts"
  - "packages/tsir/test/fixtures/mutation-*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-63 — @ts-lean/tsir reaches a Stryker mutation score ≥ 80

> **Status:** `todo` · **Size:** L · **Lane:** tsir · **Priority:** normal
> **Found by:** T-P2-16 (wf19-impl-T-P2-16, 2026-12-01). **Owner decision (2026-12-01):** T-P2-16 lands the gate mechanics now; its acceptance "scores ≥ 80 for the three packages" moves to T-P2-63 (@ts-lean/tsir), T-P2-63 (tsir), T-P2-64 (front) and T-P2-65 (translate). The 80 threshold stays, and nothing is excluded from Stryker's `mutate` set.

## Goal

`TSL_STRYKER_PACKAGE=tsir npx stryker run stryker.config.mjs` exits 0: mutation score ≥ 80 under the break threshold T-P2-16 set, with no change to the threshold, the `mutate` set or the skip list.

## Why (measured)

T-P2-16's full tsir run (2026-12-01, 54 min at concurrency 4): Killed 4,864, Timeout 20, Survived 2,228, NoCoverage 463, RuntimeError 162 → **64.48 %** (covered 68.67 %). Worst files (killed / survived / no-cov / score): `builtins/catalogue.ts` 419/740/8 35.9 %; `builtins/forms.ts` 826/484/221 54.0 %; `builtins/es/typed-arrays.ts` 18/126/0 12.5 %; `builtins/es/object.ts` 16/56/0; `builtins/es/members.ts` 19/51/0; `flows.ts` 664/82/94 79.0 %; `value.ts` 80.0 %; `schema.ts` 82.1 %. Most survivors are string/array literal mutants in the built-in catalogue data rows.

## Read first

- T-P2-16's handoff (`.plan/phases/P2-translator/tasks/T-P2-16-*.md`): how to run Stryker per package, `TSL_STRYKER_MUTATE` to narrow a run to files, the skip list, reports under `.reports/tmp/stryker/tsir/`.
- PROTOCOL §14 load guard: a full run of this package is long; run it under the guard, never two Stryker runs at once from this task.

## Instructions

1. Measure. Use the latest full report if one exists for the current `main`; otherwise run the full package once and keep `mutation.json`. List the files by surviving + no-coverage mutants, worst first.
2. Work file by file, worst first: run Stryker narrowed to that file (`TSL_STRYKER_MUTATE=<file>`), read the survivors, and write tests that kill them in new files `packages/tsir/test/mutation-<area>.test.ts` (fixtures under `packages/tsir/test/fixtures/mutation-<area>/`). Tests assert behaviour the spec or a model states, not the mutant's text; a data row of a built-in table is killed by a test that reads that row's observable effect.
3. A mutant that no observable behaviour can tell apart is equivalent: record it in the handoff with the reason. If more than 2 % of the package's mutants are equivalent, stop and report per §10 rather than adding `// Stryker disable` comments (they need `src` touches and an owner decision).
4. Finish with one full run of the package; cite the score and the report path.
5. If an existing test file must change, amend `touches` per §6.3 in the first commit.

## Acceptance criteria

- [x] `TSL_STRYKER_PACKAGE=tsir npx stryker run stryker.config.mjs` exits 0, score ≥ 80 (cite the score and `.reports/tmp/stryker/tsir/mutation.json`) — 88.07 %, exit 0 (handoff 2026-12-01T09:30Z)
- [x] `npx vitest run packages/tsir` green
- [x] the threshold (80), the `mutate` set and `stryker.config.skip.json` are unchanged — `git diff main...HEAD -- 'stryker.config.*'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Changing the gate, its threshold or its scope (T-P2-16, DoD 45).
- Other packages (T-P2-64 front, T-P2-65 translate).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed on the owner decision that unblocks T-P2-16 (land the mechanics; the ≥ 80 acceptance moves here, per package).

### 2026-12-01T09:30Z · wf26-impl-T-P2-63 · in-progress → review
- Did: three new test files in `packages/tsir/test/` plus one golden. No `src` change, no Stryker config change, no existing test touched (so `touches` was not amended).
  - `mutation-catalogue.test.ts` + `fixtures/mutation-catalogue/catalogue.golden.json` (803 KB, one line per row / probe): pins what the built-in catalogue ANSWERS through its public interface: every registered row as `builtinRow` returns it (ref, facts, forms, ECMA-262 clause); the conservative decision tree (`probes`: every catalogued owner + `Foo`, `ArrayIterator`, `Generator`, `MapIterator`, `IteratorObject` × instance/static/constructor × every member name a row uses, recorded only where it differs from the owner's unlisted-member facts, registered rows skipped); `catalogueOwners()`; the constants. Plus interface tests: the clause citation of every row, `builtinCallOf`'s written operand, constants lookup, `libTypeFacts`. Regenerate with `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts`, which is byte-stable: three runs gave the same sha256 757ab7a1…0581. **For the reviewer:** this is a golden of the catalogue's observable output, deliberately. The rows are data, each citing its clause; `packages/front/test/builtins-lib.test.ts` checks them against the TypeScript lib, but that is a front test, so Stryker's tsir run (tsir tests only) could not see it. That is why es/*.ts scored 12-60 %. Instruction 2 says "a data row ... is killed by a test that reads that row's observable effect", and this test reads the effect of every row. A reviewed change to a row now shows up as a golden diff.
  - `mutation-forms.test.ts` (37 tests): each facade form's acceptance and every refusal branch with its exact reason (the detail of the unmodelled-call diagnostic), arg-count bounds, the checker callback-shape fall-through, the Map/Set constructor argument kinds, `constructorRefusalReason`, `JSON.stringify` shapes (key order, array-index keys, lone surrogates, optional/nullable fields, nested literals, recursion), `ownResultOf`/`memberResultOf`, `deriveLibCallForm`, `libCallThrows`, `declResolver`.
  - `mutation-ref.test.ts` (8 tests): the ES id grammar's anchors, which spellings are not canonicalised, the `value` placement, `builtinRefOfOrigin`, the spellers, `classified`, the `registerArea` duplicate guard.
  - No new test spawns a process: `npx vitest run tests/vitest-projects.test.ts tests/mutation-gate.test.ts` → 2 files, 19 passed. The skip list is unchanged and step 65 is consistent.
- Measure (Instruction 1): there was no report for current `main`, so I ran a full baseline on the branch before adding any test (sandbox of `main` + claim): 64.81 % (killed 4,889, timeout 20, survived 2,203, no-cov 463, runtime 162). Worst first: `builtins/catalogue.ts` 748 undetected, `forms.ts` 705, `value.ts` 373, `es/typed-arrays.ts` 126, `flows.ts` 175, `es/*` other ~350. After the catalogue and forms tests, a run narrowed to `packages/tsir/src/builtins/**/*.ts` scored 93.55 %.
- Acceptance:
  - `TSL_STRYKER_PACKAGE=tsir npx stryker run stryker.config.mjs` (final full run, 09:46-10:28 local, load 23-57) → exit 0, "Final mutation score of 88.07 is greater than or equal to break threshold 80". Killed 6,650, Timeout 21, Survived 644, NoCoverage 260, RuntimeError 162 (covered 91.20 %). Report: `.reports/tmp/stryker/tsir/mutation.json` (gitignored; sha256 e2414eb3…adef). Per file: es/* 97-100 %, catalogue.ts 95.37, forms.ts 92.03, ref.ts 99.12, flow-facts.ts 83.61; files not worked on are unchanged (value.ts 80.01, flows.ts 79.05, schema.ts 86.25, version.ts 70.83).
  - `npx vitest run packages/tsir` → 29 files, 1,887 passed (58 of them in the new files).
  - `git diff main...HEAD -- 'stryker.config.*'` → empty (0 bytes).
  - `pnpm check` exits 0: deferred to §9 step 5. No §7 exception applies: the diff touches no `scripts/**`, `package.json`, lockfile, lake file, schema or vitest config.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → 0 (warnings only: stale tracker on the branch, active overlaps of other tasks). No generator output can change (tests and a test fixture only).
- Pre-review gate: `npx vitest run packages/tsir` (above). Check-steps that read anything the diff could touch were run one module at a time, each exit 0: `12-fixture-types` ("0 diagnostics ... baseline matches"), `65-mutation` ("consistent for tsir, front, translate"), `14-determinism` ("50 fixtures passed"). Steps 71-76 read no tsir test file.
- Implementer mutations: the implementation adds no guard, branch or fallback (tests only), so the Stryker run is the mutation evidence. I also mutated `src` by hand to show each new file kills, restoring each mutation afterwards (`git status` clean). In each case `mutation → killing test`:
  - es/typed-arrays.ts `map` clause §23.2.3.22 → §23.2.3.2 → mutation-catalogue "every row answers its golden facts…"
  - catalogue.ts `NON_RETAINING_OWNERS` without Math → mutation-catalogue rows + probes (2 failed)
  - catalogue.ts `REFLECTS` without `Reflect#has` → mutation-catalogue rows
  - forms.ts slice refusal text → mutation-forms "flat and slice…"
  - forms.ts `isArrayIndexKey` `<` → `<=` → mutation-forms "the shape lists a record's members…"
  - ref.ts `GRAMMAR` without `^` → mutation-ref "a prefix or suffix…"
  - catalogue.ts duplicate-row guard `if (false)` → mutation-ref "registerArea refuses…"
- Equivalent mutants recorded (Instruction 3): 71 of 7,737 (0.92 %, under the 2 % stop line). No `// Stryker disable` was added.
  - catalogue.ts `DEFAULT_FACTS` (10): `conservativeFacts` returns every key, so the defaults are always overwritten.
  - catalogue.ts `NAME_FALLBACK_ORDER` entries (32): each dropped owner's names are shadowed by an identical entry of another owner. The golden probes cover every member name some row uses × an unknown owner × each placement, and survive every one of these.
  - catalogue.ts `catalogueRows` `family` spread ternary (2): `builtinRow` drops an `undefined` family itself.
  - forms.ts `callbackShapeRejection` shape branches (25, NoCoverage): its only caller (`Array.sort:cmp`) passes `facts = undefined`, so nothing after `shape === undefined` is reachable.
  - es/members.ts (2): `split(/\s+/)` → `/\s/` and the blank filter, which only differ on blank names the `filter` removes.
- Not worked: the other survivors (value.ts 373, flows.ts 176, forms.ts ~95 outside the branches above, flow-facts 39, schema.ts 73). The goal is met with 8 points of margin, so I did not classify them, and I claim none of them is equivalent.
- Open: none. Next: T-P2-64 (front) and T-P2-65 (translate) can follow the same pattern. The probe-golden idea covers any data table read through a total lookup.
