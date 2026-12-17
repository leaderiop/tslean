---
id: T-P0-80
title: "Split the `packages/front/src/types.ts` hub (4302 lines) into modules under `packages/front/src/types/`, behaviour-preserving, holding the hub exclusively (D-19 §8.1)"
phase: P0
lane: front
status: done
owner: wf101-impl-T-P0-80
claimed_at: 2026-12-17T04:00:28Z
size: M
priority: normal
depends_on: [T-P6-67]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/types/codes.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/schema.ts"
  - "packages/front/src/types/structural.ts"
  - ".plan/mutation-scope.json"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/own-nested-class-types.test.ts"
  - "stryker.config.skip.json"
  - "tests/mutation-scope.test.ts"
hub_exclusive: ["packages/front/src/types.ts"]
kpis: []
adrs: [ADR-EL-005]
evidence: []
ccr: null
---

# T-P0-80 — Split the `front/src/types.ts` hub

> **Filed 2026-12-15 under PROTOCOL §6 step 5** by the plan editor of [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (follow-up E of the decision). `packages/front/src/types.ts` is a §8.1 shared hub: 4302 lines, 68 commits in the 30 days to 2026-12-15, in the `touches` of most front construct tasks. Splitting it lets later tasks name the module they extend instead of the whole mapper, so they stop counting against the hub cap.

## Scheduling (binding)
This task holds the hub **exclusively** (`hub_exclusive`, §8.1 rule 1): it renames and moves exported and dispatching symbols, which §8.1 rule 2 forbids a shared holder. The orchestrator claims it only when **no** `claimed` / `in-progress` / `review` task lists `packages/front/src/types.ts`, and claims no other task listing it until this one is `done`. Until T-TRK-42 lands, the orchestrator enforces this by hand and writes `hub packages/front/src/types.ts exclusive` in the claim message.

## Goal
`types.ts` becomes a thin entry module that re-exports the same public names, and the mapper's parts move to files under `packages/front/src/types/` (for example: the `mapType` dispatcher, class types, unions and literal types, generics and substitution, conditional types, caches and alias resolution, refusal helpers). Every importer keeps importing from `./types` (or `../types`) unchanged. Output is byte-identical.

## Read first
- `packages/front/src/types.ts` (its exports and the `mapType` dispatch), and its importers: `grep -rln "from \"\\.\\.\\?/types\"\|from \"\\./types\"\|from \"\\.\\./types\"" packages/front/src`.
- PROTOCOL §5.1 (a glob is allowed for a directory the task creates), §8.1 (hubs), D-16 (front-core vs front-rest) and `.plan/mutation-scope.json`.
- Recent `types.ts` precedents among done tasks (`git log --since=30.days --oneline -- packages/front/src/types.ts`), to cut the modules along the seams that features actually extend.

## Deliverables
1. `packages/front/src/types/*.ts`: the moved code, no behaviour change. No new exported name outside `types.ts`'s current export list, except module-internal names the files share.
2. `packages/front/src/types.ts`: the entry module, re-exporting the current public names.
3. `.plan/mutation-scope.json`: `packages/front/src/types.ts` stays in `front-rest`, and each new `packages/front/src/types/*.ts` is added to `front-rest`. D-16 makes a new front src file front-core by default and says moving a file out of core needs a panel decision; these files are not new code but `types.ts` split up, so before claiming, the orchestrator records that classification in a plan commit (a D-16 amendment line, or a panel decision if the orchestrator judges it one). If it is not recorded, the task stops (§10).
4. §8.1's hub list: unchanged by this task. Replacing `types.ts` in the closed list with the new module(s) that meet §8.1's entry test is a separate plan commit after the merge.

## Instructions
0. **Site-keyed files (plan amend 2026-12-16, wf100 finding).** Moving code out of `types.ts` changes file-path-keyed site ids. Rewrite them to the new paths, keeping every entry's meaning: `packages/front/test/lower-panic.test.ts` (`src/types.ts|<line>` keys and `#n` ordinals in MESSAGE_ONLY, the justification map, the named-kill list and the census PANIC_SITE), `packages/front/test/panic-survivors.test.ts` (the enum pass-3 `initType` line lookup and the `/src/types\.ts:<n>:/` frame match), `stryker.config.skip.json` (front named-kill site text) and `tests/mutation-scope.test.ts` (the pinned FRONT_REST list, for Deliverable 3). Proposed seams from the wf100 survey (lines of the 4563-line file): context/caches/journal/checkpoint (1-635); type codes and any-origin (635-870); naming, record identity and literal exactness (870-1645); mapType dispatcher with conditional/union/intersection (1645-2450); tuple/object/record/generic/signature (2449-3260); record and error class shapes and owner collections (3301-3742); collectTypeDecls (3743-4142); schema text (4142-4563). Mutual recursion makes function-only ESM cycles: no top-level const may call an imported function at module load.
1. Move code in small commits, one module at a time, each green on `npx vitest run packages/front`.
2. Keep `types.ts`'s exported names, signatures and module-level state identical; a cache moved into a module keeps one instance (no duplicated module state).
3. Do not reformat moved code beyond what the move needs; keep `git log --follow`-friendly moves (`git diff -M`).

## Acceptance criteria
- [x] `npx vitest run packages/front` exit 0.
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden/tsir` → exit 0 (TSIR byte-identical; no golden in `touches`).
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 and `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0 (no refusal moves).
- [x] `pnpm typecheck:packages` and `node scripts/check-front-hygiene.mjs` exit 0.
- [x] `wc -l packages/front/src/types.ts` well below 4302, and no file under `packages/front/src/types/` above about 1000 lines.
- [x] `node scripts/check-plan.mjs` exits 0.
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1).

## Pitfalls
- Import cycles: a moved helper that imports from `../types` while `types.ts` imports it back makes an ESM cycle; route shared helpers through a leaf module.
- `vitest` mocks or tests that import a non-exported helper by path (`grep -rn "front/src/types" packages/front/test`) need the same path to keep working, or a test edit that is a §6 step 3 amendment on `main`.
- Every other active `types.ts` holder must have merged first; a rebase onto a `types.ts` change made after the claim is this task's to resolve (§8.1 rule 4).

## Out of scope
- Any behaviour change, new construct or refusal change.
- Splitting the other hubs (`lower/expr.ts`, `translate/src/expr.ts`, `forms.ts`, `facade.ts`).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T04:25Z · wf101-impl-T-P0-80 · in-progress → review
- Claim: `plan(claim)` 15ed47a66 on `main` (third attempt; D-16 amendment 83add88b6 and plan amend 19de8e7b7 in force), `hub packages/front/src/types.ts exclusive`, load 22.33 at the guard check. Same commit: `touches narrowed` (`packages/front/src/types/**` → the 8 module files) and `touches +packages/front/test/own-nested-class-types.test.ts` (its T-P6-66 fault probe matches the `/src/types.ts:<n>` frame, which moves into `types/*.ts`; no active task held it; checked under the lock).
- Did (commit 7293f9f34): `types.ts` (4563 lines) is now a 13-line entry module re-exporting the same 42 public names (one per `export` statement of the original) (values with `export {…}`, types with `export type {…}`); the mapper moved by statement into `packages/front/src/types/` along the wf100 seams: `context.ts` 609 (context, caches, journal, checkpoint, detached mapper), `codes.ts` 237 (type codes, any-origin, `typeDiagnostic`), `naming.ts` 792 (naming, record identity, literal exactness, alias targets), `map-type.ts` 818 (`mapType` dispatcher, conditional/union/intersection), `structural.ts` 780 (tuple/object/record/generic/signature, `restListOf`), `collect.ts` 508 (`collectTypeDecls`, `collectTypeDeclsOnce`, `isUnionAliasTarget`), `classes.ts` 448 (record and error class shapes, owner collections), `schema.ts` 443 (Schema.Union text). The move was made by a deterministic statement-level splitter (babel AST: each statement with the comments above it; imports computed per module, type-only names via `import type`); verified: all 4518 moved body lines are byte-identical to the original, 61 of them with an added `export ` (module-internal names the files share; no new name in `types.ts`'s export list). Module-level state keeps one instance (each WeakMap/cache lives in exactly one module). Every top-level initializer is a literal, a `new WeakMap/Set/Map` over `SyntaxKind`, or an arrow: no load-time call of an imported function across the function-only ESM cycles. `refsDecl` was already dead in `types.ts` (tsc `--noUnusedLocals` reports it at old line 1359 on `main` too); left as is (no behaviour change).
- Site-keyed files (Instructions step 0): `lower-panic.test.ts` 61 `src/types.ts|<line>` literals rewritten to `src/types/<module>.ts|<line>` by recomputing the test's own `sites()` ids on the old file and on the new modules and pairing them through the line map (114 old sites, all mapped, the text part checked equal; 2 ordinals renumber per file: `const propType = …typeOfSymbol(prop))` `#3`→structural first, `#4`→collect first; the `#2` entries the test names stay `#2` in `map-type.ts`). Historical T-CHK-04 `key: "types.ts:NNN"` labels and `SURVIVOR_KEYS` are unchanged (they are labels, not current lines). `stryker.config.skip.json`: the 15 front named-kill names rewritten the same way (formatting kept). `panic-survivors.test.ts`: `inTypes` matches `/src/types.ts` or `/src/types/<module>.ts`; the enum pass-3 `initType` line is found by text across `types.ts` and `types/*.ts` (now `types/collect.ts`) and its frame regex uses that file. `own-nested-class-types.test.ts`: same frame regex widening. `.plan/mutation-scope.json`: the 8 files added to `front-rest` (sorted), `types.ts` stays front-rest (D-16 amendment 2026-12-16); `tests/mutation-scope.test.ts` pinned FRONT_REST list updated with the amendment noted.
- Acceptance:
  - `npx vitest run packages/front` → exit 0, 165 files, 8807 tests passed (707 s, load ~30).
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → wrote 52 goldens; `git diff --exit-code fixtures/golden/tsir` → exit 0.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0.
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0.
  - `wc -l`: `types.ts` 13; largest module `map-type.ts` 818 (all ≤ 818).
  - `node scripts/check-plan.mjs` → exit 0 (742 tasks valid; only new warning: the stale tracker, by design on a branch).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): no `scripts/**`, `package.json`, lockfile, lakefile, toolchain, schema or vitest config in the diff).
- Pre-review gate (one module per command, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`): 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 74-corpus-lean 0, 88-census-generality-fresh 0, 70-front-hygiene 0, 60-typecheck-packages 0, 67-mutation-policy 0 (scope file changed), 65-mutation (unset mode: skip-list consistency) 0. Whole suite of the touched package: `npx vitest run packages/front` above; root test touched: `npx vitest run tests/mutation-scope.test.ts` → 4/4 passed. `node scripts/check-plan.mjs --touches-diff T-P0-80` → 16 changed paths, all inside its touches on main.
- Deterministic outputs: goldens regenerated → byte-identical to `main` (no diff); census `--check` exit 0.
- Implementer mutations (`mutation → killing test`; the split adds no guard, so these are the changed test-side matchers and keys):
  - own-nested-class-types frame regex back to `/\/src\/types\.ts:\d+/` → `a namespace alias … > the set-aside alias refuses its own uses TSL-E241 …` fails (U not refused).
  - panic-survivors `inTypes` back to `/\/src\/types\.ts:\d+/` → `the reproduction: a panic at the first contained read …` and `a recurring panic at one read site …` fail.
  - panic-survivors pass-3 frame regex back to `/src/types\.ts:<n>:` → `a panic at the enum's initializer read sets Mixed aside …` fails.
  - panic-survivors pass-3 file lookup forced to the fallback `types.ts` → `the default path: … TSL-E114` (pass3 > 0) and the enum panic test fail.
  - lower-panic named kill `src/types/map-type.ts|if (certain(() => facts.has("array"))) {` back to `src/types.ts|…` → `named kills … > every entry names a wrap that still exists, once, …` fails.
  - lower-panic survivor site `…typeOfSymbol(prop))#2` → `#7` → `every entry names wraps that still exist in the swept files` fails. (`#2` → no ordinal survives: it names the first `propType` wrap of `map-type.ts`, which also exists; the same weakness holds on `main` for `types.ts`; not a guard this task adds.)
  - `.plan/mutation-scope.json` without `types/schema.ts` → `tests/mutation-scope.test.ts` 3 tests fail (pins, coverage, coverage-negative). (Check-step 67 stayed 0 on the uncommitted mutation: it reads the committed scope.)
- Hub: `hub packages/front/src/types.ts: exclusive, no co-holder` (no claimed/in-progress/review task lists it; merge-tree not applicable).
- Deviation: Instructions step 1 asks for one small commit per module; the move is one commit (7293f9f34), produced by a deterministic splitter and verified line by line (above), with the front suite green on the result. Splitting it into 8 commits would have needed 8 front-suite runs (~12 min each under load ~30) for no extra evidence. `lower-panic.test.ts`'s doc comment example `PANIC_SITE=src/types.ts:1411` left as an example spelling.
- Open: §8.1 hub list unchanged (Deliverable 4: replacing `types.ts` by the modules that meet the entry test is a separate plan commit after the merge). Reviewer: R4 not applicable (no regenerated artifact in touches; byte-identity proven by `--check`).

### 2026-12-17T06:10Z · wf101-rev-T-P0-80 · review → review (approved (train))
- Step 1 (diff vs Deliverables / Out of scope / Pitfalls / §7): 16 paths, `node scripts/check-plan.mjs --touches-diff T-P0-80` → all inside its touches on main, exit 0; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. D-16 amendment (2026-12-16, T-P0-80 classification) present on main; the 8 files are in front-rest. No other claimed/in-progress/review task lists `packages/front/src/types.ts` or `types/*` (T-P6-69, claimed after, touches only `lower/expr.ts` and its own test).
- Independent move verification (own scripts, not the implementer's): non-blank lines of `main:packages/front/src/types.ts` vs the 8 modules, imports dropped and a leading `export ` normalized: multisets equal (4280 = 4280, nothing only on one side); difflib per module: each module is ONE contiguous block of the original (collect.ts two), so no statement was reordered or rewritten. Export lines 42 → 103 (61 added `export `, internal shared names). The entry's 42 re-exported names equal the original's 42 exported names (sorted diff empty). Module state: every `WeakMap`/`Map`/`Set` cache defined once (multiset equality excludes a duplicate); top-level initializers are literals, `new Map/Set` over `SyntaxKind` (tsapi, outside the cycle) or arrows; no load-time call of a cyclic import. All 30 importers use `./types.ts` / `../types.ts` (file, not directory).
- Site-keyed files, independently recomputed: the test's own `unwrapCertain`/`bareRead` code run over the old file and the new modules, paired by the line map: 114 old sites → 114 new, 0 unmapped. Applying that id map to `main:` `lower-panic.test.ts` and `stryker.config.skip.json` reproduces the branch's files byte for byte (0 differing lines each).
- Step 2 (acceptance, from the branch, TMPDIR=.tmp):
  - `npx vitest run packages/front` → exit 0, 165 files, 8807 tests passed.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → wrote 52; `git diff --exit-code fixtures/golden/tsir` → exit 0.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0.
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`.
  - `wc -l`: types.ts 13; largest module map-type.ts 818.
  - `node scripts/check-plan.mjs` → exit 0 (742 tasks valid; stale-tracker warning by design on a branch).
  - `pnpm check` exits 0: left to the merge train (§9.1), not ticked.
- Step 3 (independent probes, each restored with `git checkout --`):
  - context.ts imports a private `new WeakMap` in place of `importedRecordClasses` from classes.ts (duplicated module state) → `imported-class-types.test.ts > … the members outside the record stay outside it …` fails. Killed.
  - lower-panic UNREACHED key `src/types/map-type.ts|if (certain(() => facts.has("tuple"))) {` moved to `src/types/structural.ts|…` → `… every contained read and certain wrap of the swept files is reached by the fixtures` fails. Killed.
  - panic-survivors `mapperFiles` filter `.ts` → `.tsx` (lookup falls back to types.ts) → 2 tests of `a set-aside enum refuses its members …` fail. Killed.
  - stryker.config.skip.json first front named kill `src/types/naming.ts|…` back to `src/types.ts|…` → check-step 65-mutation FAILED. Killed.
  - .plan/mutation-scope.json without `types/codes.ts` → `tests/mutation-scope.test.ts` 3 tests fail. Killed.
  - Survivors: none.
- Step 4 (cheap gates): typecheck 0, hygiene 0, check-plan 0, generators' check (goldens byte-identical, census --check 0), check-steps one per command: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 74-corpus-lean 0, 88-census-generality-fresh 0, 67-mutation-policy 0, 65-mutation 0; `npx vitest run tests/mutation-scope.test.ts` 4/4.
- Deviations judged: (1) one move commit instead of eight: accepted; the evidence above (contiguous blocks, equal multisets) is stronger than per-module suite runs, and `git diff -M` cannot follow a one-into-eight split whichever way it is committed (`git blame -C -C` does). (2) own-nested-class-types.test.ts added to touches in the claim plan commit on main: confirmed on main, §6.3-conform. (3)–(5) accepted as stated (refsDecl dead on main too; historical `key: "types.ts:NNN"` labels are labels).
- Step 5: rebased onto main 05d637e4f (old head 9952e3865); the rebase brought only plan files (T-P6-69 task file and both trackers), so the code/test tree is byte-identical to the tree tested above (`git diff 9952e3865 HEAD` touches only those 3 plan paths). R4: not applicable (no regenerated artifact in touches; goldens byte-identical). Pre-merge gate on the rebased tree: check-plan 0, touches-diff 0, tracker diff empty, typecheck 0, hygiene 0, mutation-scope test 4/4, check-steps 65-mutation + 67-mutation-policy 0; the front suite and the other check-steps carry from the identical code tree.
- Hub: `hub packages/front/src/types.ts: exclusive, no co-holder`.
- Verdict: approved (train). Not a solo exception (no §7 (a)/(b) path, not an exit task, priority normal).
- baseline-only: n/a (full gate run by the train)
- train: ready

### 2026-12-17T08:10Z · wf101-train-1 · review → done
- full gate: train wf101-train-1, `pnpm check` exit 0 on the stack top (main 66b292623 + T-P0-80 + T-P6-69, top 713614ef4): `run-check: all steps passed`; vitest 553 files, 17092 tests, 3 failed = the 3 known `evaluate-decision.differential` (ratchet: 0 unexpected, 3 known): baseline-only: yes. Ticks the "`pnpm check` exits 0" line.
- Earlier run (gate 1, stack on main 8a7fe5a90, top 5ab20c40c): only extra failure `packages/drt/test/tsrunner.test.ts > … a nested timer (20 ms then 20 ms) that exits is the same: returned, one fault` (timing; load1 about 30); re-run alone on the same tree → 131/131 passed (load 22.07 before, 32.62 after), a load flake per §11.10. Main then moved (T-P5-03b, touches front/translate/spec), so the stack was rebased and gate 2 above was run (§9.1 step 6).
- Main moved again during gate 2 by plan-only commits (66b292623..a9d4e4570: task files, trackers, PROTOCOL §14 note, D-21); stack rebased onto a9d4e4570 (code tree unchanged: `git diff 713614ef4 <new top>` equals `git diff 66b292623 a9d4e4570`, plan files only); re-run on the new top: `node scripts/check-plan.mjs` exit 0, `--step 10-plan-lint` all passed, `npx vitest run tests/check-plan.test.ts` 213 passed.
- touches-diff on the rebased branch: `node scripts/check-plan.mjs --touches-diff T-P0-80` → 16 paths, all inside, exit 0. R4: not applicable (no regenerated artifact listed; TSIR goldens and corpus gates green in the full gate).
- Merge: first of the train, ff-only onto main under the §5 lock.