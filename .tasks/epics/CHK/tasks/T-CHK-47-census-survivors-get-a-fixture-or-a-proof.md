---
id: T-CHK-47
title: "The 64 census survivors of call-flows.ts, expr.ts, module.ts and types.ts that no table covers: a fixture or a proof for each"
phase: CHK
lane: front
status: done
owner: wf13-impl-T-CHK-47
claimed_at: 2026-11-30T09:26:14Z
size: L
priority: normal
depends_on: [T-CHK-40, T-FLOW-29, T-P5-05]
human_gate: null
touches:
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/fixtures/panic-survivors/**"
  - "packages/front/test/fixtures/panic-packages/**"
  - "packages/front/src/types.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.50]
fulfils: []
relates: [T-CHK-40, T-CHK-13, T-CHK-04]
---

# T-CHK-47 — The census survivors that no table covers get a fixture or a proof

> **Filed 2026-11-29 under PROTOCOL §6.5** (`[wf3-impl-T-CHK-40]`) from the T-CHK-40 census, at the T-CHK-40 reviewer's request (finding F1).

## Goal
Every `certain` wrap of `packages/front/src/lower/call-flows.ts`, `lower/expr.ts`, `lower/module.ts` and `src/types.ts` that survives the all-reads panic sweep with the wrap removed has a fixture that makes its faulted lowering differ (with a `NAMED_KILLS` entry when the sampled picks miss the killing read), or a written proof of equivalence in a table of `packages/front/test/lower-panic.test.ts` that a test pins to the wrap, as T-CHK-13 did for the 17 survivors of T-CHK-04 and T-CHK-40 did for the relation walk.

## Why
T-CHK-40 ran the mutation census over every wrap of the four files (178 wraps; tree `7208702d`, base `6a266c88`; the four source files are unchanged on `main` at `97db4533`): 89 killed, 81 survived, 8 unreached. Of the 81 survivors, 17 have an entry (`SURVIVORS`, `RETIRED`, `RELATION_WALK` or `NAMED_KILLS`). The 64 below have none: today only the source scan pins them, so a regression that removes one `certain` is caught, but no behavioural evidence says the wrap matters or that its loss is harmless. Two were reproduced by the T-CHK-40 reviewer (`call-flows.ts:221` and `:363`, every read faulted over `panic`, `panic-packages` and `effect-adapter`: both survive).

Census command, per row (unwrap the n-th `certain(() => X)` of the line to `(X)`, then): `PANIC_SITE=src/<file>:<line> PANIC_STATIC=0 PANIC_FIXTURES=<the fixtures that reach the line in the unfaulted trace> pnpm vitest run packages/front/test/lower-panic.test.ts`, with mode **A** = `PANIC_SITE_ALL=1 PANIC_SAMPLES=100000` (every read, one-shot and recurring) and mode **C** = `PANIC_BY_CALLER=1` (first recurring, last, three spread one-shots per asking line and caller; used for lines read more than 100 times). Row format `<line>[#wrap] <mode> S/<positions faulted>`; the query is the wrapped expression. Line numbers are those of the tree above: match a row by its code, not its number, after a rebase.

- `packages/front/src/lower/call-flows.ts` (12):
  - `168 A S/14`: `walk.adapter.typeText(type, walk.at)`
  - `221 A S/44`: `walk.adapter.unionParts(param)`
  - `308 A S/52`: `walk.adapter.referenceName(source)`
  - `339 A S/18`: `walk.adapter.tupleElements(source)`
  - `363 A S/8`: `walk.adapter.properties(source)`
  - `364 A S/8`: `walk.adapter.typeOfSymbol(member)`
  - `375 A S/4`: `walk.adapter.tupleElements(param)`
  - `406 A S/24`: `walk.adapter.tupleElements(source)`
  - `469 A S/48`: `walk.adapter.callSignatures(source)`
  - `471 A S/48`: `walk.adapter.signatureShape(only).returnType`
  - `612 A S/78`: `adapter.baseConstraint(declaredParam)`
  - `613 A S/38`: `adapter.typeText(declaredParam)`
- `packages/front/src/lower/expr.ts` (23):
  - `264 A S/16`: `ctx.adapter.symbolAt(node)`
  - `264#2 A S/16` (wrap 2): `ctx.adapter.shorthandValueSymbol(shorthand)`
  - `265 A S/6`: `ctx.adapter.canonicalSymbol(at)`
  - `270 A S/12`: `ctx.adapter.primaryDeclaration(symbol)`
  - `272 A S/12`: `ctx.adapter.sourceFileOf(declaration)`
  - `405 A S/12`: `ctx.adapter.canonicalSymbol(symbol)`
  - `667 A S/2`: `ctx.adapter.typeOfSymbol(rest.symbol)`
  - `1181 A S/48`: `ctx.adapter.typeAt(node)`
  - `1202 A S/34`: `ctx.adapter.declarationsOf(property)`
  - `1237 A S/16`: `ctx.adapter.typeAt(node)`
  - `1326 A S/124`: `ctx.adapter.typeAt(expression)`
  - `1328 A S/148`: `ctx.adapter.stringLiteralText(type)`
  - `1328#2 A S/148` (wrap 2): `ctx.adapter.literalValue(type)`
  - `1400 A S/60`: `ctx.adapter.symbolAt(node)`
  - `1406 A S/30`: `ctx.adapter.symbolAt(view.name)`
  - `1440 A S/118`: `ctx.adapter.sourceFileOf(node)`
  - `1447 A S/12`: `ctx.adapter.canonicalSymbol(initial)`
  - `1469 A S/2`: `ctx.adapter.typeAt(ref)`
  - `1470 A S/2`: `ctx.adapter.literalValue(type)`
  - `1485 A S/16`: `ctx.adapter.symbolAt(node)`
  - `1490 A S/2`: `ctx.adapter.symbolAt((node as unknown as { readonly name: Node }).name)`
  - `1530 A S/2`: `ctx.adapter.shorthandValueSymbol(property)`
  - `1840 A S/2`: `ctx.adapter.typeAt(node)`
- `packages/front/src/lower/module.ts` (8):
  - `823 A S/14`: `ctx.adapter.typeParameterDefault(parameter as unknown as Node)`
  - `824 A S/6`: `ctx.adapter.nodeText(defaultNode)`
  - `976 A S/110`: `ctx.adapter.symbolAt(parameter.name)`
  - `1503 A S/62`: `ctx.adapter.signatureShape(signature).returnType`
  - `1642 A S/18`: `ctx.adapter.intersectionParts(type)`
  - `1665 A S/16`: `ctx.adapter.unionParts(restType)`
  - `1668 A S/32`: `ctx.adapter.typeFacts(member).has("array")`
  - `1669 A S/16`: `ctx.adapter.typeText(restType, at)`
- `packages/front/src/types.ts` (21):
  - `554 C S/19`: `adapter.parentOf(node)`
  - `605 A S/12`: `adapter.typesAt(nodes)`
  - `610 A S/102`: `adapter.stringLiteralText(type)`
  - `611 A S/102`: `adapter.literalTypeIds(type)`
  - `652 A S/4`: `adapter.typeAt(expression)`
  - `691 C S/56`: `ctx.adapter.stringLiteralText(type)`
  - `798 C S/101`: `adapter.nodeText(name)`
  - `882 A S/2`: `ctx.adapter.typeAt(signature.type)`
  - `923 A S/12`: `ctx.adapter.symbolAt(typeName)`
  - `1037 A S/10`: `adapter.nodeText(at)`
  - `1098 C S/322`: `adapter.aliasSymbol(type)`
  - `1208 C S/109`: `ctx.adapter.typeSymbol(part)`
  - `1210 A S/10`: `ctx.adapter.parentSymbol(partSymbol)`
  - `1334 A S/54`: `ctx.adapter.nodeText(memberNode)`
  - `1412 A S/96`: `ctx.adapter.typeText(propType)`
  - `1602 C S/97`: `ctx.adapter.referenceName(type)`
  - `1672 A S/38`: `ctx.adapter.nonNullable(type)`
  - `1863 C S/89`: `ctx.adapter.indexInfos(type)`
  - `1870 C S/93`: `ctx.adapter.typeSymbol(type)`
  - `2138 A S/54`: `ctx.adapter.typeAt(initializer)`
  - `2436 A S/54`: `ctx.adapter.typeSymbol(member)`

## Findings addressed
- C09.50: closed.

## Decision
- D-09 enforcement (ii) and T-CHK-04's `certain` rule.

## Read first
- T-CHK-40 handoff (the census table, its modes and the runner shape), T-CHK-13 handoff (`PANIC_SITE`, `PANIC_BY_CALLER`, `PANIC_SITE_ALL`; how `panic-packages/rest` reaches a package callee whose parameter the mapper has no type for), `packages/front/test/lower-panic.test.ts` (`SURVIVORS`, `NAMED_KILLS`, `RELATION_WALK`, `UNREACHED`, `BARE`).

## Deliverables
- For each row above: a fixture declaration whose faulted lowering differs once the wrap is removed (a `NAMED_KILLS` entry when the sampled picks miss it, and a mutation proof: the named kill fails BY NAME with the wrap removed), or a proof entry in a table pinned to the wrap's site id (the shape of `RELATION_WALK`: one entry per wrap, a test that the site exists and that the declaration named as reaching it still lowers as stated). `SURVIVORS` is pinned to the 17 T-CHK-04 keys: use a new table, or amend that pin with a reason.
- The mode-C rows re-run in mode A (all reads) where the run time allows, the result recorded.

## Instructions
1. Rebase the census onto the tree you start from (T-FLOW-29 changes `call-flows.ts`); record which rows still survive.
2. For each, try inputs that reach the read with a shape whose answer matters (for the relation: a package callee whose parameter the mapper refuses, a union, tuple or callable parameter, a constrained type parameter), and fault every read.
3. Fixture or proof; mutation proof for every fixture.

## Tests replaced (deleted / moved)
- **New at the interface:** table entries, `NAMED_KILLS` entries, fixture declarations.
- **Deleted (waste):** none.
- **Kept unchanged (regression guards):** the source scan, `SURVIVORS`, `RELATION_WALK`, `MONO_EQUIVALENT`.

## Acceptance criteria
- [x] Each row above (or its rebased successor) is killed by name in the default sweep or has a proof entry pinned to its site; the re-run census table is in the handoff. (`CENSUS_SURVIVORS`: 9 kills, 55 proofs; `pnpm vitest run packages/front/test/lower-panic.test.ts`: the 66 census tests and the 9 new named kills pass)
- [x] `pnpm vitest run packages/front/test/lower-panic.test.ts` exits 0; added default-suite time under 10 s. (exit 0, 266 passed, after the `src/types.ts` fix of the 2026-11-30T12:40Z entry; new tests sum about 2.6 s)
- [x] `node scripts/check-plan.mjs` exits 0 (exit 0, 547 tasks valid, tracker-stale warnings only)

## Pitfalls
- A wrap whose loss is harmless only on the fixtures run is not proven: argue it from the adapter's fallback answer (`tsapi.ts`) for every input, as `RELATION_WALK` does, and try at least two counter-inputs.
- Lines with two wraps need an entry per wrap.

## Out of scope
- The 89 killed wraps whose killing read the default sweep's samples are not shown to pick (pinned by the source scan, as before T-CHK-40).
- Any change to the four source files beyond what a found violation needs (then the fix is this task's, by a §6.3 amendment).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T10:45Z · wf13-impl-T-CHK-47 · in-progress → blocked
- Did: `packages/front/test/lower-panic.test.ts`: new table `CENSUS_SURVIVORS` (64 entries pinned to `CENSUS_KEYS`, one per wrap, each with its site id, the wrap's position on the line and its query, `kill` or `proof`, a reached declaration with its unfaulted outcome, and the argument) and a describe block (keys equal; STATIC: each wrap exists at that position with that query, no wrap twice or in another table, each kill has a named kill; per entry: the reached declaration lowers as stated). `SURVIVORS` stays pinned at 17. Nine `NAMED_KILLS` entries. Fixtures: `panic-packages/rest` (`tupleOrArrayRest`, `brandedTupleOrArrayRest`, `tupleAndArrayRest`, `takesLenAnyPair`, `takesLenRest`, `takesOptLen`, `idOf`, `maybeTwice`, `overNum`, `literalOf`, `NumFn`, `CallIdx`, `import Set = globalThis.Map`), `panic-survivors` (enum `Mixed` + `idMixed`, `idMixedA`, `idMixedOr`, and the counter-inputs `RefMembers`, `RefMembers2`, `sizeOfMap`, `sizeOfSet`, `recAB`, `Color`, `passColor`, `pickColor`, `Deep`, `Deep2`, `pickBoth`, `firstBoth`).
- Kills (site today, target, killing read): call-flows.ts:401 `tupleElements(param)` rest read 0 (`callTakesLenAnyPair` E305 → extracted); expr.ts:416 `canonicalSymbol` rest read 0 (`mkSetNamed` item differs, `mkMapAlias` extracted → E205); module.ts:1736 tupleish `intersectionParts` rest read 10 (`brandedTupleOrArrayRest` external differs); module.ts:1759 `unionParts(restType)` rest read 6 (`tupleOrArrayRest` external differs); module.ts:1762 `has("array")` rest read 15 (`callTupleAndArrayRest` E214 → extracted); types.ts:1423 `typeSymbol(part)` and 1425 `parentSymbol` panic-survivors read 0 recurring (`idMixed` E114 → extracted); types.ts:2094 `indexInfos` rest read 34 (`applyCallIdx` E230 → extracted); types.ts:2101 `typeSymbol` of `declaredInterfaceName` rest read 91 (`applyNumFn` E230 → extracted).
- Census re-run (today's tree, wrap removed, `PANIC_SITE=<file:line> PANIC_STATIC=0`, mode A `PANIC_SITE_ALL=1 PANIC_SAMPLES=100000` or mode C `PANIC_BY_CALLER=1` as in T-CHK-40; load 7 to 66): all 64 still survived the census on the OLD fixtures; the "now" column is this task's disposition. The mode-C rows (types.ts 769, 906, 1013, 1313, 1423, 1817, 2094, 2101) were not re-run in mode A (load 40 to 120): 1423, 2094 and 2101 are kills now; the others are argued with probes.

| T-CHK-40 key | today | mode | positions | survived (exit, failed) | now |
|---|---|---|---|---|---|
| call-flows.ts:168 | call-flows.ts:185#1 | A | 24 | 0, 0 | proof |
| call-flows.ts:221 | call-flows.ts:247#1 | A | 48 | 0, 0 | proof |
| call-flows.ts:308 | call-flows.ts:334#1 | A | 64 | 0, 0 | proof |
| call-flows.ts:339 | call-flows.ts:365#1 | A | 18 | 0, 0 | proof |
| call-flows.ts:363 | call-flows.ts:389#1 | A | 12 | 0, 0 | proof |
| call-flows.ts:364 | call-flows.ts:390#1 | A | 12 | 0, 0 | proof |
| call-flows.ts:375 | call-flows.ts:401#1 | A | 16 | 0, 0 | kill |
| call-flows.ts:406 | call-flows.ts:432#1 | A | 24 | 0, 0 | proof |
| call-flows.ts:469 | call-flows.ts:495#1 | A | 56 | 0, 0 | proof |
| call-flows.ts:471 | call-flows.ts:497#1 | A | 56 | 0, 0 | proof |
| call-flows.ts:612 | call-flows.ts:709#1 | A | 82 | 0, 0 | proof |
| call-flows.ts:613 | call-flows.ts:710#1 | A | 40 | 0, 0 | proof |
| expr.ts:264 | expr.ts:275#1 | A | 16 | 0, 0 | proof |
| expr.ts:264#2 | expr.ts:275#2 | A | 16 | 0, 0 | proof |
| expr.ts:265 | expr.ts:276#1 | A | 6 | 0, 0 | proof |
| expr.ts:270 | expr.ts:281#1 | A | 12 | 0, 0 | proof |
| expr.ts:272 | expr.ts:283#1 | A | 12 | 0, 0 | proof |
| expr.ts:405 | expr.ts:416#1 | A | 12 | 0, 0 | kill |
| expr.ts:667 | expr.ts:763#1 | A | 2 | 0, 0 | proof |
| expr.ts:1181 | expr.ts:1281#1 | A | 48 | 0, 0 | proof |
| expr.ts:1202 | expr.ts:1302#1 | A | 34 | 0, 0 | proof |
| expr.ts:1237 | expr.ts:1337#1 | A | 16 | 0, 0 | proof |
| expr.ts:1326 | expr.ts:1432#1 | A | 124 | 0, 0 | proof |
| expr.ts:1328 | expr.ts:1434#1 | A | 148 | 0, 0 | proof |
| expr.ts:1328#2 | expr.ts:1434#2 | A | 148 | 0, 0 | proof |
| expr.ts:1400 | expr.ts:1506#1 | A | 60 | 0, 0 | proof |
| expr.ts:1406 | expr.ts:1512#1 | A | 30 | 0, 0 | proof |
| expr.ts:1440 | expr.ts:1546#1 | A | 118 | 0, 0 | proof |
| expr.ts:1447 | expr.ts:1553#1 | A | 12 | 0, 0 | proof |
| expr.ts:1469 | expr.ts:1575#1 | A | 2 | 0, 0 | proof |
| expr.ts:1470 | expr.ts:1576#1 | A | 2 | 0, 0 | proof |
| expr.ts:1485 | expr.ts:1591#1 | A | 16 | 0, 0 | proof |
| expr.ts:1490 | expr.ts:1596#1 | A | 2 | 0, 0 | proof |
| expr.ts:1530 | expr.ts:1636#1 | A | 2 | 0, 0 | proof |
| expr.ts:1840 | expr.ts:1946#1 | A | 2 | 0, 0 | proof |
| module.ts:823 | module.ts:895#1 | A | 14 | 0, 0 | proof |
| module.ts:824 | module.ts:896#1 | A | 6 | 0, 0 | proof |
| module.ts:976 | module.ts:1048#1 | A | 110 | 0, 0 | proof |
| module.ts:1503 | module.ts:1597#1 | A | 76 | 0, 0 | proof |
| module.ts:1642 | module.ts:1736#1 | A | 18 | 0, 0 | kill |
| module.ts:1665 | module.ts:1759#1 | A | 16 | 0, 0 | kill |
| module.ts:1668 | module.ts:1762#1 | A | 32 | 0, 0 | kill |
| module.ts:1669 | module.ts:1763#1 | A | 16 | 0, 0 | proof |
| types.ts:554 | types.ts:769#1 | C | 19 | 0, 0 | proof |
| types.ts:605 | types.ts:820#1 | A | 12 | 0, 0 | proof |
| types.ts:610 | types.ts:825#1 | A | 102 | 0, 0 | proof |
| types.ts:611 | types.ts:826#1 | A | 102 | 0, 0 | proof |
| types.ts:652 | types.ts:867#1 | A | 4 | 0, 0 | proof |
| types.ts:691 | types.ts:906#1 | C | 59 | 0, 0 | proof |
| types.ts:798 | types.ts:1013#1 | C | 107 | 0, 0 | proof |
| types.ts:882 | types.ts:1097#1 | A | 2 | 0, 0 | proof |
| types.ts:923 | types.ts:1138#1 | A | 12 | 0, 0 | proof |
| types.ts:1037 | types.ts:1252#1 | A | 10 | 0, 0 | proof |
| types.ts:1098 | types.ts:1313#1 | C | 340 | 0, 0 | proof |
| types.ts:1208 | types.ts:1423#1 | C | 115 | 0, 0 | kill |
| types.ts:1210 | types.ts:1425#1 | A | 10 | 0, 0 | kill |
| types.ts:1334 | types.ts:1549#1 | A | 54 | 0, 0 | proof |
| types.ts:1412 | types.ts:1627#1 | A | 96 | 0, 0 | proof |
| types.ts:1602 | types.ts:1817#1 | C | 102 | 0, 0 | proof |
| types.ts:1672 | types.ts:1887#1 | A | 38 | 0, 0 | proof |
| types.ts:1863 | types.ts:2094#1 | C | 95 | 0, 0 | kill |
| types.ts:1870 | types.ts:2101#1 | C | 97 | 0, 0 | kill |
| types.ts:2138 | types.ts:2375#1 | A | 54 | 0, 0 | proof |
| types.ts:2436 | types.ts:2673#1 | A | 54 | 0, 0 | proof |

- Acceptance:
  - `pnpm vitest run packages/front/test/lower-panic.test.ts --reporter=verbose` exit 1: 265 passed, 1 failed (`panic-survivors: typeAt (6 panic positions)`, the violation below); 257 s at load 26. Baseline (main's test and fixtures, same worktree): exit 0, 191 tests, 277 s at load 22. The new tests: 66 census tests 7 ms in all, 9 named kills 2.5 s in all.
  - `pnpm vitest run packages/front/test/panic-survivors.test.ts` exit 0, 32 passed.
  - `pnpm typecheck:packages` exit 0. `node scripts/check-front-hygiene.mjs` exit 0. `node scripts/check-plan.mjs` exit 0 (547 tasks valid).
  - `git diff --stat main...HEAD`: the task file and the paths in touches only; no tracker edit.
- Tree: see the last branch commit; base `8588c7c3` (main when the entry was written).
- Baseline-only: no (a found violation fails the default suite).
- Probes: mutation of each kill (wrap removed in a git-archive copy of `packages/front/src`, every read of the line faulted one-shot and recurring, outcomes compared to the unfaulted run): 9 of 9 killed. The proofs with counter-inputs were probed the same way (types.ts 1138, 1252, 1313, 1549, 1627, 1817, 1887, 2375): no violation, refusals only where the argument says so. The kills were NOT re-proven "BY NAME" in the worktree (removing the wrap in `src/` and running the named-kill test), see Deviations.
- Found violation (C09.50 sweep, T-CHK-04 contract): with every wrap in place, `PANIC` faulting the `typeAt(initializer)` read of the enum collection (types.ts:2375, pass 3) in `panic-survivors` (read 0 recurring, and read 5) turns `idMixed` (`(m: Mixed.A | Mixed.B)`, enum `Mixed { A = "a", B = "b", C = 1 }`) from refused TSL-E114 into extracted. Cause: the collection sets the enum aside (`refuseUnreadableDeclaration`: `aliases` and `unreadable` get the name) but never adds it to `refusedEnums`, so the refused-enum check of `mapUnion` does not see the union of its member literals, which then maps as a string literal union. `idMixedA` and `idMixedOr` are refused unfaulted; whether they leak too is not known. Proposed fix (src/types.ts, `mapUnion`, after the `refusedEnums.has(qualified)` check):
  ```ts
  const ownerName = ctx.adapter.symbolName(ownerSymbol)
  // (qualified built from ownerName)
  const setAside = caches(ctx).unreadable.has(ownerName) ? caches(ctx).aliases.get(ownerName) : undefined
  if (setAside !== undefined && isDiagnostic(setAside)) return setAside
  ```
  Not applied: `packages/front/src/types.ts` is outside `touches` (Out of scope makes the fix this task's by a §6.3 amendment; no claimed/in-progress/review task touches that file), but this session's permission system refused the source edit, so the amendment is left to the next agent or a human.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: commits on `tsl/T-CHK-47-census-survivors`; logs in the worktree's `.tmp/` (`lp-v.log`, `lp-b.log`).
- Deviations: 1. The new table `CENSUS_SURVIVORS` instead of `SURVIVORS` (the task asks for this). 2. No "BY NAME" mutation run in the worktree for the nine kills (it means editing `src/`, the action that was refused); the snapshot probes above stand in. 3. types.ts:1549 (key 1334) and types.ts:1313 (key 1098) are argued with caveats: no input built reaches the differing case (a schema-wrapped union with two tag candidates is refused E103 unfaulted; a collected union alias reached by its alias symbol only). 4. Mode-A re-runs of the mode-C rows not done (load). 5. Status blocked, not review: acceptance 2 fails until the fix above lands.
- Open: the violation above; the fix needs `packages/front/src/types.ts` in touches.
- Next: add `packages/front/src/types.ts` to touches (§6.3), apply the fix, re-run `pnpm vitest run packages/front/test/lower-panic.test.ts` (expected exit 0), consider a `NAMED_KILLS` entry for the 2375 fault on `idMixed` (read 0 recurring in `panic-survivors`) so the fix is pinned, then set review.

### 2026-11-30T12:40Z · wf13-impl-T-CHK-47 (continued by session wf15-impl-T-CHK-47) · blocked → review
- Scope (PROTOCOL §6.3): `packages/front/src/types.ts` added to `touches`, reason: the `idMixed` counter-fixture exposed a refused-enum union violation at types.ts:2375; Out of scope makes the fix this task's. Plan commit on `main` `c00361c7` (`plan(amend): …`, under the lock; before it: no claimed/in-progress/review task in either root lists `packages/front/src/types.ts`, T-P5-09 still `todo`; V8 and V10 need no edge, the other open tasks touching the file are `.plan` `todo` tasks; `check-plan --write` 548 tasks valid, `--check-trackers` exit 0). The branch task file mirrors it.
- Did: `packages/front/src/types.ts` `refuseUnreadableDeclaration`: a set-aside enum's keys are recorded in `refusedEnums` as pass 3 records a refused enum's (the name, each bare member name, each `Enum.Member`), read from the syntax (`member.name.text`, no checker read; only for a non-infinite-literal panic, the branch that already sets `aliases` and `unreadable`). This is the "minimal equivalent" of the proposed `mapUnion` fix: it also covers the two shapes that do not go through `mapUnion`'s check, which the red run showed leak too (`idMixedA`: `Mixed.A`, `idMixedOr`: `Mixed.A | "z"`), and the pass-2 read (`typeAt(nameNode)`, types.ts:2287). The references refuse `TSL-E114` (the default path's code); the enum itself is refused `TSL-E241` at its statement, as before. `packages/front/test/panic-survivors.test.ts`: `extract` takes the fixture (default unchanged); new describe "a set-aside enum refuses its members as a refused enum does (T-CHK-47, C09.50)": (1) default path: `idMixed`, `idMixedA`, `idMixedOr` are `refused:TSL-E114`; (2) every read of the pass-3 initializer line (found by text) panics: `Mixed` is set aside (`TSL-E241` naming it), the three stay `refused:TSL-E114`, and no declaration the default path refuses is extracted.
- Red first (fix absent, branch head `518218d4` sources): `PANIC_FIXTURES=panic-survivors pnpm vitest run packages/front/test/lower-panic.test.ts -t "panic-survivors: typeAt"` → exit 1, `panic-survivors: typeAt (23 panic positions)` fails with 9 entries: types.ts:2287 read 0 recurring and types.ts:2375 read 0 recurring and read 5, each turning `idMixed`, `idMixedA` and `idMixedOr` from `refused:TSL-E114` into `extracted:` (load 29.6). After the fix: same command → exit 0, 1 passed (load 33.2).
- Mutation (fix undone: `if (false && statement.kind === …)`): `pnpm vitest run packages/front/test/panic-survivors.test.ts -t "set-aside enum"` → exit 1 (the faulted case fails, the default case passes); the `panic-survivors: typeAt` sweep entry → exit 1. Killed twice; source restored (`cmp` with the saved fixed copy).
- Named kills BY NAME (closes deviation 2 of the 10:45Z entry): for each of the nine `NAMED_KILLS` entries of this task, the wrap was removed in `src/` (first `certain(() => X)` of the line → `(X)`), `PANIC_FIXTURES=<panic-packages|panic-survivors> pnpm vitest run packages/front/test/lower-panic.test.ts -t "named kills"` run, the source restored: 9 of 9 exit 1, each failing BY NAME (`<site>: read <n>[ recurring] in <target>`) plus the pin test "every entry names a wrap that still exists". Sites: call-flows.ts:401, expr.ts:416, module.ts:1736, 1759, 1762, types.ts:1423, 1425, 2094, 2101.
- Acceptance:
  - `pnpm vitest run packages/front/test/lower-panic.test.ts` → exit 0, 266 passed, 355.9 s (load 29 to 45).
  - `pnpm vitest run packages/front/test/panic-survivors.test.ts` → exit 0, 34 passed.
  - `node scripts/check-plan.mjs` → exit 0, 547 tasks valid (2 warnings: both trackers stale on the branch, by design).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (`front hygiene: ok`); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (51 goldens byte-identical); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0 (138 corpus files byte-identical); `pnpm vitest run packages/front/test/numeric-literal-range.test.ts packages/front/test/panic-survivors.test.ts packages/front/test/types.test.ts packages/front/test/types-detached.test.ts packages/front/test/type-map-checkpoint.test.ts` exit 0, 5 files, 106 passed.
- Regenerated artifacts: unchanged (byte-identical, so no R1 amendment).
- Baseline-only: not run (full `pnpm check` is the reviewer's; the diff touches none of the paths §7 names for a mandatory implementer full run).
- Flakes: none.
- Deviations: 1, 3 and 4 of the 10:45Z entry stand; 2 is closed above; 5 is closed (status review). The references of a set-aside STRING enum now refuse `TSL-E114` ("enum member …") under a contained panic, where the cause is the panic, not a numeric member: a refusal either way, and only reached after a contained panic (the declaration itself carries `TSL-E241`).
- Open: none. / Next: review.


### 2026-11-30T11:30Z · wf15-rev-T-CHK-47 · review → done
- Reviewer (a different agent from the implementer wf13-impl-T-CHK-47). Verdict: **approved**.
- Diff (PROTOCOL §9 step 1): only the paths in `touches` (the five globs incl. `packages/front/src/types.ts`, amended on `main` by `c00361c7`) and the task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. The `src/types.ts` change is the found-violation fix Out of scope allows: `refuseUnreadableDeclaration` records a set-aside enum's keys in `refusedEnums` (name, bare members, `Enum.Member`), mirroring pass 3, read from syntax only.
- Acceptance re-run (worktree, pre-rebase head `ad05d245`):
  - `pnpm vitest run packages/front/test/lower-panic.test.ts` → exit 0, 266 passed, 284 s (load about 40).
  - `pnpm vitest run packages/front/test/panic-survivors.test.ts` → exit 0, 34 passed.
  - `node scripts/check-plan.mjs` → exit 0 (547 tasks valid; tracker-stale warnings only, by design on a branch).
- Red first reproduced: fix disabled (`… && Math.random() > 2`), `PANIC_FIXTURES=panic-survivors pnpm vitest run packages/front/test/lower-panic.test.ts -t "panic-survivors: typeAt"` → exit 1 with the 9 entries `refused:TSL-E114 -> extracted:` (types.ts:2299 read 0 recurring; types.ts:2387 read 0 recurring and read 5; each for `idMixed`, `idMixedA`, `idMixedOr`). Source restored.
- Mutations (reviewer's own; source restored by `git checkout` after each, `git diff --quiet` confirmed):
  - M1 drop the qualified key `${name}.${memberName}` from the fix → `panic-survivors.test.ts -t set-aside` exit 1 (faulted case). Killed.
  - M2 drop the bare member key → exit 1 (faulted case). Killed.
  - M3 drop `refusedEnums.add(name)` → exit 0. Survivor, equivalent: the set-aside name already resolves to its `TSL-E241` through `aliases` before `refusedEnums` is consulted (types.ts `mapType`), and at a type-reference node it refuses either way (E114 vs E241). Not a finding.
  - T1 (test) fault predicate disabled in the new faulted test → exit 1 (`expected 0 to be greater than 0`, the `faults.length` guard). Killed.
  - Named kills BY NAME, sampled 3 of 9 (wrap removed in `src/`, `-t "named kills"`): types.ts `indexInfos(type)).length === 0 &&` (`PANIC_FIXTURES=panic-packages`) → exit 1, fails by name `read 34 in panic-packages/rest`; expr.ts `canonicalSymbol(symbol)` → exit 1, `read 0 in panic-packages/rest`; types.ts `typeSymbol(part)` (`PANIC_FIXTURES=panic-survivors`) → exit 1, `read 0 recurring in panic-survivors`. 3 of 3 killed.
  - Proof probe types.ts:2387 (`typeAt(initializer)`, key 2138) wrap removed, `PANIC_SITE=src/types.ts:2387 PANIC_STATIC=0 PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_FIXTURES=panic-survivors,types,expr` → exit 0 (12 + 6 + 28 positions): the argument holds.
- Deviations judged: (a) fix shape in `refuseUnreadableDeclaration` instead of `mapUnion`: accepted, the red run shows `Mixed.A` and `Mixed.A | "z"` (and the pass-2 read) leak too, which `mapUnion` alone would not cover. (b) `TSL-E114` instead of `TSL-E241` for references to a set-aside enum's members under a contained panic: accepted, still a refusal, the declaration keeps `TSL-E241`; it can over-refuse a same-named member of another enum through the bare key, only after a contained panic (conservative, as pass 3 already does). (c) Earlier deviations 1 (new table), 3 (types.ts 1313 and 1549 argued with stated caveats and attempts) and 4 (mode-C rows not re-run in mode A; the deliverable says "where the run time allows"): accepted as recorded.
- Cheap gates (§7): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `gen-tsir-goldens.mjs --check` exit 0 (51 byte-identical); `gen-corpus-lean.mjs --check` exit 0 (138 byte-identical); `pnpm vitest run packages/front/test/numeric-literal-range.test.ts packages/front/test/types.test.ts packages/front/test/types-detached.test.ts packages/front/test/type-map-checkpoint.test.ts` exit 0, 72 passed.
- Rebase onto `main` `552cbf5b` (clean). R4: the task lists no regenerated artifact (byte-identical by `--check`); nothing to regenerate.
- Full run (once, rebased tree `5b2bdf93`): `pnpm check` → exit 0, `run-check: all steps passed`; vitest 3 failed | 12170 passed, the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests. No other failure, no flake. Load at end 9.7.
- Baseline-only: yes.
- Main moved before the merge (`--ff-only` refused): `main` went to `bc9229c3` (T-P2-42 `packages/translate/src/stmt.ts`, `lean/TsLean/Examples/EmittedLoops.lean`; T-P3-16 `packages/front/src/ownership/local.ts`, the same package as this task). Rebased cleanly onto `bc9229c3` and, per §9 (same package), re-ran the full gate once more on that tree: `pnpm check` → exit 0, `run-check: all steps passed`; vitest 3 failed | 12176 passed, the 3 failures the KNOWN-FAILURE `evaluate-decision.differential` tests only. Baseline-only: yes.
