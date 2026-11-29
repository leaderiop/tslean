---
id: T-CHK-40
title: "The relation walk's own contained reads (call-flows.ts holdsNoRecord, the argument split) survive the all-reads panic sweep: a fixture or a proof for each"
phase: CHK
lane: front
status: done
owner: wf3-impl-T-CHK-40
claimed_at: 2026-11-29T14:41:07Z
size: S
priority: normal
depends_on: [T-CHK-13, T-CHK-14, T-FLOW-22, T-CHK-43]
human_gate: null
touches:
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/fixtures/panic-survivors/**"
  - "packages/front/test/fixtures/panic-packages/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.43]
fulfils: []
relates: [T-CHK-13, T-CHK-04]
---

# T-CHK-40 — The relation walk's contained reads are pinned by the sweep, not only by the source scan

> **Filed 2026-10-10 under PROTOCOL §6.5** (`[claude-impl-chk13]`) from the T-CHK-13 census.

## Goal
Every `certain` wrap of the call-flow relation that the all-reads panic sweep does not kill gets a fixture that makes its faulted lowering differ, or a written proof of equivalence next to its pin, as T-CHK-13 did for the 17 survivors of T-CHK-04.

## Why
T-CHK-13 re-ran the mutation census over the wraps of `packages/front/src/lower/call-flows.ts` on main after T-FLOW-17. Removing `certain` at each of these survives `PANIC_SITE=<line> PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0 PANIC_FIXTURES=panic` (every read of the line, one-shot and recurring, over the one fixture family that reaches them); the lines are those of `call-flows.ts` at the commit the census ran on (T-CHK-13's branch, `de712c1f`): 101 (`certain(() => [...walk.adapter.typeFacts(type)])`), 143 (`unionParts`), 146 (`properties` and `typeOfSymbol`, two wraps), 147 (`indexInfos`) and 148 (`callSignatures` and `signatureShape(...).returnType`, two wraps), all in the walk that decides whether a type holds a declared record. The intersection wrap at 144 is already listed unreached. They are new since T-CHK-04's 54 round-4 wraps (the T-FLOW tasks added the relation), so they were never in a census. Today only the source scan pins them: a regression that removes one is caught, but not by behavioural evidence.

## Findings addressed
- C09.43: closed.

## Decision
- D-09 enforcement (ii) and T-CHK-04's `certain` rule.

## Read first
- T-CHK-13 handoff (the census tools: `PANIC_SITE`, `PANIC_BY_CALLER`, `PANIC_SITE_ALL`; how `panic-packages/rest` reaches `signatureRule` with an `any` parameter), `packages/front/test/lower-panic.test.ts` (`SURVIVORS`, `NAMED_KILLS`).

## Deliverables
- For each wrap above: a fixture declaration (`panic-packages/rest/index.d.ts` is the place for a package callee whose parameter the mapper has no type for) whose faulted lowering differs once the wrap is removed, or a proof in `SURVIVORS`; `NAMED_KILLS` entries for those whose killing read the sampled picks miss.
- The census over the remaining wraps of `call-flows.ts`, `expr.ts`, `module.ts` and `types.ts` that T-CHK-13 did not run (it ran the 28 named in the T-CHK-04 handoff, not all 180), recorded with the kill counts.

- **Challenge the remaining `SURVIVORS` proofs (added by the T-CHK-13 reviewer).** T-CHK-13's reviewer challenged four of the ten written proofs with a counter-fixture and one was WRONG: `expr.ts:1431` ("a host constant has no initializer in a declaration file") fell to `export const KEYLIT2 = "n"` in a package `.d.ts` (valid without `declare`; with the source-file read lost the key lowered with the host's value). It is now a fixture (`hostKey2`) and a named kill. The proofs challenged and held: `call-flows.ts:185` (generic and overloaded package callees), `types.ts:998` and `types.ts:1004` (enum, literal union, optional, branded and nested intersection shapes), all faulted at every read. Not challenged: `expr.ts:282/:280`, `expr.ts:849`, `expr.ts:1262`, `types.ts:1288`, `:1291`, `:1319`. Try at least two inputs each (an ambient namespace member or class qualifier for 849; a conditional, spread and nested array literal for 1262; an intersection with an index signature for 1319) and turn any that falls into a fixture and a named kill.

## Instructions
1. Re-run the census for the wraps above; record which still survive.
2. For each, try inputs (a callable parameter with an `any` member, a union-typed callee parameter the mapper refuses, an intersection parameter, a record argument nested in a map) and fault every read.
3. Fixture or proof; mutation proof for every fixture.

## Tests replaced (deleted / moved)
- **New at the interface:** entries in `SURVIVORS` / `NAMED_KILLS`, fixture declarations.
- **Deleted (waste):** none.

## Acceptance criteria
- [x] Each wrap listed in Why is killed by name in the default sweep, or has a proof entry; the census table is in the handoff.
- [x] Each of the six unchallenged proofs above has a recorded counter-fixture attempt (fixture and named kill, or the attempt stays next to the proof).
- [x] `pnpm vitest run packages/front/test/lower-panic.test.ts` exits 0; added default-suite time under 10 s.
- [x] `node scripts/check-plan.mjs` exits 0

## Out of scope
- Any change to `call-flows.ts` beyond what a found violation needs (then the fix is this task's).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-CHK-40-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.

### 2026-11-29T12:17Z · wf2-impl-T-CHK-43 · todo → todo
- Did: plan ordering only (D-01 V8): `depends_on` gains T-CHK-43. T-CHK-43 must amend `packages/front/test/lower-panic.test.ts` (PROTOCOL §6.3): the sweep's source scan requires every new adapter read of `src/mono.ts` to be listed there (its resolved-signature reads), so T-CHK-43 and this task (and T-FLOW-29, which already depends on this task) share that file and need an order. T-CHK-43 is in progress; this task builds on its `NAMED_KILLS`/`MONO_EQUIVALENT` entries.

### 2026-11-29T16:59Z · wf3-impl-T-CHK-40 · in-progress → review
- Did: (1) Census of the Why wraps on today's tree (line numbers moved by 2: de712c1f 101/143/146/147/148 are 103/145/148/149/150): each removed in turn, `PANIC_SITE=src/lower/call-flows.ts:<line> PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0 PANIC_FIXTURES=panic,effect-adapter`: all seven still survive (no input of those fixtures reaches the walk with a record-bearing member: ES callees only). (2) Fixtures (`panic-packages/rest`): four package callees whose object parameter the mapper rejects and which hold a declared record at one place the walk reads (`takesHolder` property, `takesUnionHolder` union part, `takesIndexHolder` index value, `takesCallHolder` call-signature result), called with a record argument (`callTakes*Holder`, refused TSL-E305). With the fixtures, the properties (148 #1), indexInfos (149) and callSignatures (150 #1) wraps die; `NAMED_KILLS` entries for each (the `panic` sweep sweeps those lines first, so the sampled picks never fault them in `rest`); each named kill fails BY NAME with its wrap removed and passes with it. (3) The other four are equivalent for every input and argued in a new `RELATION_WALK` table (one entry per wrap of `isInert`/`holdsNoRecord`, with a test that every `certain` line of the two functions is in it or UNREACHED, each line has one entry per wrap, each kill has a named kill, each entry's declaration lowers as stated): 103 (`typeFacts` enumeration: a miss can only drop `tuple`/`array`, added only beside the non-inert `object`), 145 (`unionParts`' miss is `[type]`, not `[]`: the same question one level deeper, or the depth bound's false; forcing `[]` by hand at that line extracts `callTakesUnionHolder`, so the input does discriminate), 148 #2 and 150 #2 (an `undefined` member reads as "not shown"). (4) The argument split of R2 (call-flows.ts:239, in the title; UNREACHED until now): `takesLenOrTag` (`Len | { tag?: any } | undefined`, a union the mapper refuses) given `Len1 | undefined` and `number[] | undefined` reaches it; census with the wrap removed: no violation; the UNREACHED entry is removed and the wrap has a `RELATION_WALK` proof entry (argued; see Deviations 2). (5) The six unchallenged SURVIVORS proofs, each challenged with at least two new inputs and the census (wrap removed, `PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0`, `PANIC_FIXTURES=panic-survivors,panic-packages`), every one HELD (positions faulted in brackets): expr.ts:282/:280 (285 [4], 287 [4]: `usePickOr`, `useFirstSet`, instances whose narrowed `T & {}` has no TSIR shape; `narrowedNull`/`narrowedOpt`/`narrowedLet`); expr.ts:849 (403 [4]: `mkMap`, `mkSet`; 876 [48]: `nsCall` ambient namespace member, `nsInnerCall` nested namespace, `classCall` class qualifier); expr.ts:1262 (1280 [10]: `condUndef`, `condPair`, `spreadSpread`, `spreadB`, `nestedArr`, `nestedEmpty`); types.ts:1288 (1467 [70]) and :1291 (1470 [46]): `NoTag`, `WideTag`, `SurrogateTag`; types.ts:1319 (1503 [128]): `InterIdx` (index signature), `InterNested`, `InterTwice`. The attempts are appended to each proof's text (no proof fell, so no new named kill). (6) The census over EVERY wrap of call-flows.ts, expr.ts, module.ts and types.ts (178 wraps, the 28 T-CHK-13 ran included), each `certain` removed in turn, judged by fault injection alone (`PANIC_SITE=<file:line> PANIC_STATIC=0`, `PANIC_FIXTURES` = the fixtures that reach the line in the unfaulted trace): mode A = all reads (`PANIC_SITE_ALL=1 PANIC_SAMPLES=100000`, one-shot and recurring) for a line read at most 100 times over all fixtures, C = `PANIC_BY_CALLER=1` (first recurring, last, 3 spread one-shots per asking line and caller) for a hotter line (an all-reads run of all 50 would take an estimated 4+ hours); 170 run (120 A, 50 C), 89 killed, 81 survived, 8 unreached; 74 min wall, load 3.2 to 16.3; final tree minus the task file (call-flows.ts rows re-run after the R2 fixture). Table, `<line>[#wrap] <mode> K<killing positions>/<positions faulted>` or `S/<positions faulted>` (survived) or `U` (no fixture reads the line):
  - `src/lower/call-flows.ts` (38 wraps: 18 killed, 17 survived, 3 unreached): 103 C S/16, 145 A S/8, 146 U, 148 C K5/31, 148#2 C S/27, 149 A K5/84, 150 A K7/126, 150#2 A S/126, 168 A S/14, 221 A S/44, 239 A S/4, 246 A K31/112, 262 U, 298 A K26/170, 300 A K26/92, 308 A S/52, 320 U, 339 A S/18, 363 A S/8, 364 A S/8, 375 A S/4, 406 A S/24, 422 A K2/42, 433 A K2/44, 441 A K2/36, 458 A K8/42, 469 A S/48, 471 A S/48, 478 C K1/52, 607 C K2/34, 608 C K2/34, 611 C K2/34, 612 A S/78, 613 A S/38, 614 A K5/40, 623 C K3/34, 627 C K10/35, 628 C K10/35
  - `src/lower/expr.ts` (44 wraps: 15 killed, 29 survived, 0 unreached): 49 C K7/586, 264 A S/16, 264#2 A S/16, 265 A S/6, 270 A S/12, 272 A S/12, 285 A S/20, 287 A S/20, 347 A K4/36, 403 A S/34, 405 A S/12, 435 A K13/20, 437 A K13/20, 443 A K11/40, 651 A K2/184, 654 A K2/184, 655 A K2/2, 667 A S/2, 876 A S/82, 1181 A S/48, 1183 A K8/48, 1202 A S/34, 1237 A S/16, 1241 A K3/8, 1280 A S/86, 1326 A S/124, 1328 A S/148, 1328#2 A S/148, 1400 A S/60, 1406 A S/30, 1440 A S/118, 1447 A S/12, 1448 A S/182, 1449 A K3/182, 1469 A S/2, 1470 A S/2, 1485 A S/16, 1490 A S/2, 1530 A S/2, 1647 A K3/58, 1731 A K25/40, 1733 A K2/40, 1812 A K3/30, 1840 A S/2
  - `src/lower/module.ts` (22 wraps: 14 killed, 8 survived, 0 unreached): 48 C K3/378, 55 A K2/110, 57 A K1/110, 59 A K1/110, 823 A S/14, 824 A S/6, 976 A S/110, 1497 A K56/62, 1503 A S/62, 1625 A K56/62, 1627 A K23/62, 1635 A K27/72, 1636 A K23/68, 1637 A K13/32, 1642 A S/18, 1662 A K10/16, 1665 A S/16, 1666 A K7/16, 1668 A S/32, 1669 A S/16, 1692 A K4/6, 1695 A K44/60
  - `src/types.ts` (74 wraps: 42 killed, 27 survived, 5 unreached): 504 A K21/144, 507 A K54/142, 554 C S/19, 605 A S/12, 610 A S/102, 611 A S/102, 623 C K3/101, 639 A K2/96, 646 A K2/96, 652 A S/4, 691 C S/56, 695 C K5/369, 696 C K5/307, 712 C K8/144, 793 C K2/66, 798 C S/101, 818 C K21/45, 842 A K2/28, 882 A S/2, 912 A K4/6, 913 A K4/6, 923 A S/12, 971 A K28/52, 1005 C K53/979, 1022 U, 1037 A S/10, 1098 C S/322, 1104 A S/66, 1107 C K15/300, 1110 A S/54, 1124 C K16/596, 1131 C K63/261, 1134 U, 1208 C S/109, 1210 A S/10, 1322 C K2/53, 1326 C K1/29, 1334 A S/54, 1372 C K1/28, 1375 C K1/28, 1381 U, 1407 C K2/29, 1412 A S/96, 1467 C S/35, 1470 A S/82, 1500 A K34/180, 1503 A S/188, 1553 C K2/33, 1584 A K10/38, 1602 C S/97, 1643 A K10/26, 1656 C K4/85, 1657 C K46/85, 1672 A S/38, 1674 U, 1675 U, 1721 C K20/91, 1855 C K16/158, 1856 C K3/158, 1862 C K1/88, 1863 C S/89, 1870 C S/93, 1901 C K2/89, 1903 C K4/89, 1905 C S/88, 1934 C K1/85, 2047 C K47/68, 2050 C K47/68, 2096 A K22/152, 2138 A S/54, 2212 A K154/166, 2225 C K3/58, 2436 A S/54, 2612 A K6/12
- Acceptance:
  - Why wraps: 148 #1, 149, 150 #1 killed by name (`PANIC_STATIC=0 pnpm vitest run packages/front/test/lower-panic.test.ts -t "named kills|relation"` with each wrap removed: exit 1, exactly the wrap's named kill fails; with the wrap: exit 0); 103, 145, 148 #2, 150 #2 proof entries in `RELATION_WALK` (same command with each removed: exit 0, as argued). Census table above.
  - Six proofs: counter-fixture attempts recorded next to each proof (`rg "T-CHK-40 counter-fixtures" packages/front/test/lower-panic.test.ts` → 6), census numbers in (5).
  - `pnpm vitest run packages/front/test/lower-panic.test.ts` → exit 0, 171 passed. Added time: main's versions of the four touched test files vs the branch, one after the other in this worktree (json reporter, load 8 to 9): main 159 tests, 148.6 s; branch 171 tests, 145.7 s. The new tests sum 9.9 s and the groups the sampled sweep no longer makes (their sites are now swept first in `panic-survivors`/`rest`) 12.3 s: added time under 10 s (net -2.9 s, within noise).
  - `node scripts/check-plan.mjs` → exit 0, 521 tasks valid (the stale-tracker warnings of a branch).
- Gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` exit 0; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples` `--check` all exit 0 (no generator reads these fixtures); `pnpm vitest run packages/front/test/panic-survivors.test.ts` exit 0 (32). Full `pnpm check` not run (§7: the diff touches no scripts/, config, lockfile or schema).
- Tree: 7208702dff7f05964523401a3931551a09359db3; base 6a266c883ef952e40d8c03ef442207eb2c3482cf (main after the claim commit).
- Baseline-only: n/a (no full run by the implementer).
- Probes: the census in (1), (5), (6); test mutation: dropping one `RELATION_WALK` entry fails the table test (expected 1 to be 2).
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: this entry (the census is recorded here; the runner was a throwaway script outside the repo).
- Deviations: (1) the proofs are a new `RELATION_WALK` table, not `SURVIVORS` entries: `SURVIVORS` is pinned to exactly the 17 T-CHK-04 keys (its first test), and the walk's two-wrap lines need an entry per wrap, which the mono-style table checks. (2) The R2 split wrap (239) is argued, not proven for every mapped shape: the case where no parameter member accepts the whole union is the stricter all-members rule; the case where one does keeps the whole only where every constituent is assignable too, but that the whole's mapped type relates wherever each constituent's did is argued from the rules, not exhaustively; the census on two inputs found no violation and the wrap stays `certain` (pinned by the source scan). (3) `git diff --stat main...HEAD`: only the four `touches` paths and this task file; `panic-survivors.test.ts` needed no change.
- Open: the broad census killed 89 wraps by fault injection alone; the default sweep's samples are not shown to kill each of them (only the source scan pins them), which is the same standing as before this task; no task filed (the task asked for the census to be recorded).
- Next: the reviewer can re-run any row with the census command in (6) (unwrap the n-th `certain(() => X)` of the line to `(X)`).

### 2026-11-29T18:40Z · wf3-rev-T-CHK-40 · review → in-progress (changes requested)
- Reviewed 12649603 (base 6a266c88) from the task worktree. Diff: only the four `touches` paths and the task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty.
- Acceptance re-run: `pnpm vitest run packages/front/test/lower-panic.test.ts` → exit 0, 171 passed (144.4 s); `node scripts/check-plan.mjs` → exit 0. Cheap gates: `pnpm typecheck:packages` 0, `node scripts/check-front-hygiene.mjs` 0 (ok), `pnpm vitest run packages/front/test/panic-survivors.test.ts` 0 (32).
- Mutations (implementation; `PANIC_STATIC=0 PANIC_FIXTURES=panic-packages`): unwrapping call-flows.ts:148 #1, :149, :150 #1 each fails exactly its own named kill (`-t "named kills"`: 1 failed, 5 passed). Unwrapping :145, :148 #2, :150 #2, :239 with `PANIC_SITE=<line> PANIC_SITE_ALL=1 PANIC_SAMPLES=100000`: all pass, as argued. Forcing `[]` at :145 makes `callTakesUnionHolder` `extracted:` (expected `refused:TSL-E305`), so the input discriminates, as claimed. Proofs of 103, 145, 148 #2, 150 #2 re-derived from `tsapi.ts` (`decodeTypeFacts` adds `tuple`/`array` only under `object`; `unionParts` falls back to `[type]`; `typeOfSymbol` and `returnType` fall back to `undefined`): sound. Deviations 1, 2 and 4 accepted.
- Mutations (tests): dropping the indexInfos `NAMED_KILLS` entry fails the `RELATION_WALK` pin ("no named kill"); weakening `takesIndexHolder`'s index value to `number` fails "147 indexInfos: ... lowers as stated" (extracted). 0 survivors.
- Spot check of the census: call-flows.ts:221 and :363 unwrapped, every read faulted over `panic,panic-packages,effect-adapter`: both survive, as the table says. Load 2.9 to 4.6.
- Findings:
  - [ ] F1 (Goal and PROTOCOL §6.5). The Goal covers "every `certain` wrap of the call-flow relation that the all-reads panic sweep does not kill", and this branch's own census found 12 more surviving relation wraps in `call-flows.ts` that have no fixture, no proof entry and no filed task: 168 (`residualOf` typeText), 221 (`unionRule` parts), 308, 339, 363, 364, 375, 406, 469, 471, 612, 613. The handoff says "no task filed". The census also leaves survivors in expr.ts, module.ts and types.ts that no `SURVIVORS`/`RELATION_WALK`/mono/`UNREACHED`/`BARE` entry covers. Either give the 12 call-flows.ts wraps a fixture or a proof entry here, or file a follow-up task under §6.5 (a plan commit on main) that lists every census survivor without an entry, with its census row. Then cite the task id in the handoff and drop "no task filed".
  - [ ] F2 (nit, evidence). The per-wrap census counts in the `RELATION_WALK` texts ("30 violations at 9 of its 12 faulted positions") do not match the handoff table rows for the same wraps ("148 C K5/31", "149 A K5/84", "150 A K7/126"). They are different runs (mode and fixture set). Name the run that each number comes from, so a reviewer can reproduce it.
- Baseline-only: n/a (no full run: changes requested before §9 step 5).

### 2026-11-29T19:30Z · wf3-impl-T-CHK-40 · in-progress → review
- Did (F1): filed **T-CHK-47** under PROTOCOL §6.5, plan commit `2a586af4` on `main` (under the lock, both trackers regenerated, `node scripts/check-plan.mjs --check-trackers` exit 0, 524 tasks valid): finding C09.50, CHK README rows, T-CHK-EXIT `depends_on`; `depends_on: [T-CHK-40, T-FLOW-29]` (both touch `lower-panic.test.ts`, V8). It lists, with its census row and its wrapped query, every census survivor of (6) above that no `SURVIVORS`, `RETIRED`, `RELATION_WALK`, `MONO_EQUIVALENT`, `NAMED_KILLS`, `UNREACHED` or `BARE` entry covers: 64 of the 81 survivors, matched by site id (code text and `#n` ordinal) against the test file: the 12 `call-flows.ts` wraps 168, 221, 308, 339, 363, 364, 375, 406, 469, 471, 612, 613; 23 in `expr.ts`; 8 in `module.ts`; 21 in `types.ts` (including `types.ts:1334`, the FIRST of the two `memberName` lines: `UNREACHED` covers only the second, 1381). The 17 covered: call-flows 103, 145, 148#2, 150#2, 239 (`RELATION_WALK`); expr 285, 287, 403, 876, 1280 and types 1104, 1110, 1467, 1470, 1503 (`SURVIVORS`); expr 1448 (`RETIRED`); types 1905 (`NAMED_KILLS`, a mode-C survivor killed by name). The earlier "no task filed" is withdrawn.
- Did (F2): the three kill texts of `RELATION_WALK` (148 `properties`, 149 `indexInfos`, 150 `callSignatures`) now name the run their numbers come from: `PANIC_SITE=src/lower/call-flows.ts:<148|149|150> PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0 PANIC_FIXTURES=panic,effect-adapter,panic-packages`, wrap removed (mode A). Re-run now (load 5.6 to 23): 148 30 violations at 9 of 12 positions in `rest`, 0 of 4 in `panic`, 0 of 68 in `effect-adapter` (9/84); 149 10 at 5 of 12, 0/4, 0/68 (5/84); 150 14 at 7 of 12, 0/4, 0/68, plus `returnType` 2 and 40 positions without a violation (7/126). The texts give both the per-fixture and the total count. 149 and 150 equal the table rows `149 A K5/84` and `150 A K7/126` (same run, the table counts every fixture's positions); 148's table row `148 C K5/31` is the broad census's by-caller run (`PANIC_BY_CALLER=1`, mode C), not the mode-A one, and the text says so.
- Acceptance:
  - `pnpm vitest run packages/front/test/lower-panic.test.ts` → exit 0, 171 passed (169.9 s, load 13 to 14).
  - `node scripts/check-plan.mjs` → exit 0, 521 tasks valid (the branch predates T-CHK-47's filing; stale-tracker warnings of a branch).
- Gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` exit 0. The diff since the review changes only text strings in `lower-panic.test.ts` and this file: no generator reads them, `panic-survivors.test.ts` not affected (not re-run).
- Tree: see the commit; base unchanged (6a266c88); `git diff --stat main...HEAD`: the four `touches` paths and this file.
- Baseline-only: n/a (no full run by the implementer).
- Open: T-CHK-47 (the 64 uncovered census survivors). Next: none.

### 2026-11-29T20:30Z · wf3-rev-T-CHK-40 · review → done (approved)
- Reviewed 2608b419 (F1/F2 fix round), then rebased onto `main` 2a586af4 (tree 889fb874, HEAD 16ebbe81 before this entry). Diff vs `main`: the four `touches` paths and this file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. Since the last review only text strings in `RELATION_WALK` and this file changed. The four source files of the census are unchanged on `main`, so the census line numbers still hold.
- F1 verified: T-CHK-47 is on `main` (2a586af4). It adds C09.50 to FINDINGS, the CHK README rows and the T-CHK-EXIT edge, and depends on T-CHK-40 and T-FLOW-29 (V8 on `lower-panic.test.ts`). I re-derived the 64 independently from the census table: 81 survivors (call-flows 17, expr 29, module 8, types 27), less the 17 covered (call-flows 103/145/148#2/150#2/239 in `RELATION_WALK`; expr 285/287/403/876/1280 and types 1104/1110/1467/1470/1503 in `SURVIVORS`; expr 1448 in `RETIRED`; types 1905 in `NAMED_KILLS`), leaves 12+23+8+21 = 64, the same as the filed rows. I grepped the wrapped queries of the filed rows against `BARE`/`UNREACHED` (for example `aliasSymbol(type)` at types.ts:1098, where `UNREACHED` names only `setAsideAlias` at :1022, and `nodeText(memberNode)`, where `UNREACHED` names only `#2` at :1381): none is covered. Deviation (filing over fixtures) accepted: F1 allowed it. The L size and the normal priority are reasonable for 64 wraps, structural evidence only.
- F2 verified by reproduction: unwrapping call-flows.ts:149 and running `PANIC_SITE=src/lower/call-flows.ts:149 PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0 PANIC_FIXTURES=panic,effect-adapter,panic-packages` gives exit 1, `panic-packages/rest: indexInfos (12 panic positions)` with 10 violations at 5 distinct positions (2123s, 2236s, 2356s, 2372, 2372s), the `panic` and `effect-adapter` groups pass, and the indexInfos named kill fails. This matches the text. Restored afterwards (`git status` clean).
- Acceptance re-run (pre-rebase branch): `pnpm vitest run packages/front/test/lower-panic.test.ts` → exit 0, 171 passed (155.2 s); `node scripts/check-plan.mjs` → exit 0, 521 tasks valid (branch stale-tracker warnings).
- Gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0 (ok); `node scripts/check-plan.mjs` 0.
- Mutations: the implementation and test mutations of the previous round still apply, because the code did not change: 148 #1, 149 and 150 #1 each fail exactly their named kill; 145, 148 #2, 150 #2 and 239 pass as argued; dropping the indexInfos named kill or weakening `takesIndexHolder` fails the pins; 0 survivors. This round adds the 149 reproduction above. The new texts are prose that no test reads, so no mutation applies to them.
- R4: the task lists no regenerated artifact; nothing to regenerate.
- Full `pnpm check` on the rebased tree (once, detached): exit 0, `run-check: all steps passed`. Tests 3 failed | 10577 passed (309 files). The only failures are the 3 KNOWN-FAILURE `evaluate-decision.differential` tests. The oracle timing test did not fail. Load 10 to 12.
- Baseline-only: yes.
