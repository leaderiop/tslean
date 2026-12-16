---
id: T-P6-66
title: "A class type of the module's own namespace or function maps by its declaration, never to the top-level class record of the same name"
phase: P6
lane: front
status: done
owner: wf93-impl-T-P6-66
claimed_at: "2026-12-16T12:57:23Z"
size: S
priority: normal
depends_on: [T-P6-47]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/own-nested-class-types.test.ts"
  - "packages/front/test/fixtures/own-nested-class-types/**"
  - "fixtures/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-012]
evidence: []
---

# T-P6-66 — A nested class of the module's own scope maps by its declaration, never by its name

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-47](T-P6-47-imported-class-types.md) (same function: `mapType`'s class lookup in `packages/front/src/types.ts`, §8.1 rule 3)
> **Filed by:** T-P6-47 (wf88-impl-T-P6-47, 2026-12-16), from its reviewer's finding (wf88-rev-T-P6-47), PROTOCOL §6 step 5. Pre-existing on `main`, not T-P6-47's change.

## Goal

A type that names a class declared inside a namespace or a function of the SAME module maps to that class's own verdict
(a refusal: such a class has no record), never to the record of the module's top-level class that shares its name.

## Why

`mapType` resolves a named type through the name-keyed caches of the module's collection (`caches(ctx).ids` by the symbol
name). The collection registers only top-level declarations, so a nested class `NS.Point` (or a function-local `Point`)
finds the top-level `Point`'s id. Reviewer probe (wf88-rev-T-P6-47, 2026-12-16): `owner.ts` declares a top-level
`class Point { readonly x!: number; readonly y!: number }` and `namespace NS { export class Point { readonly q!: boolean } }`;
`export function ownNs(p: NS.Point): NS.Point` in `owner.ts` maps to `{ k: "ref", decl: "t:owner.ts#Point" }` (the record
`{ x, y }` of an unrelated class) on `main` and on T-P6-47's branch: a silent wrong translation. T-P6-47 fixed the same
collision for a class of ANOTHER module (it refuses a class that is not a top-level statement of its module, TSL-E107);
this task fixes the module's own path.

## Read first

- `packages/front/src/types.ts`: the name-keyed lookup at the top of `mapType`, `importedClassType` (T-P6-47's
  top-level-declaration check), pass 4 of `collectTypeDeclsOnce`
- T-P6-47's handoff (the reviewer's probe)

## Deliverables

- the own-module name-keyed path admits a class's record only when the type's symbol's declaration is the top-level
  declaration the record was made from; a nested class of the module is refused TSL-E107 naming why (the same wording as
  T-P6-47's cross-module refusal where it applies), never mapped to another declaration's record
- the same check for any other name-keyed declared type that can be shadowed by a nested declaration of the same name
  (an interface or an enum in a namespace), or a note in the handoff showing why it cannot collide
- tests in `packages/front/test/own-nested-class-types.test.ts`: a namespace class and a function-local class sharing a
  top-level record class's name, at a parameter, a field and a return type

## Instructions

1. Test first: the reviewer's probe as a fixture.
2. Compare the type symbol's primary declaration with the top-level declaration behind the cached id before returning
   the `ref`; refuse otherwise.
3. Re-run the census.

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/own-nested-class-types.test.ts` → exit 0
- [x] `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88); the handoff lists every group that moved
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Key by declaration, not name (T-P6-05, T-P6-47).
- A top-level class merged with an interface is already refused; do not re-admit it.

## Out of scope

- Admitting nested classes as records (a namespace or a function-local class has no record in v0).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 · wf88-impl-T-P6-47 · created (filed, PROTOCOL §6 step 5)
- Filed from T-P6-47's review (wf88-rev-T-P6-47, finding 3): the own-module name-keyed path maps a nested class to the top-level record of the same name, pre-existing on `main`.

### 2026-12-16 · wf93-impl-T-P6-66 · in-progress → review
- Claim: `24bae587e` on `main` (`hub packages/front/src/types.ts shared 1/2`; T-P6-48, the other wave holder, was already `done` at claim time). No touches amendment; no glob in a §5.1 directory to narrow.
- Did (`packages/front/src/types.ts`, local edits only: three new functions, guards added to four existing conditions, no signature/rename):
  - `isOwnTopLevel(ctx, symbol)`: whether a declaration of the symbol (an enum member: of its enum) is a top-level statement of `ctx.sourceFile`, the only declarations the module's name caches (`ids`, `aliases`, `refusedEnums`, `namedAliases`, `unreadable`) are filled from (every `collectTypeDecls` caller passes `[ctx.sourceFile]`). Statement identity, as T-P6-47's top-level test; a per-file `WeakMap` set of the statements.
  - `ownsNameKey(ctx, name, symbol)`: asks the checker only when some cache holds the name, then `isOwnTopLevel`.
  - `ownNestedClassType`: a class of THIS module that is not a top-level statement is refused TSL-E107 "class Point of this module is declared inside a function or a namespace: a class record is a top-level class of its module, which this class is not" (T-P6-47's cross-module wording, adapted). Excluded as in `importedClassType`: `typeof C` (construct signatures) and a tagged data class (mapped as the record of its data fields). The service exclusion was not copied: the service table holds top-level declarations only, so it cannot hold a nested class.
  - guards: the name-keyed block at the top of `mapType` (`ownsNameKey`), the union alias-name path (`ownsNameKey` on the alias symbol), the set-aside (`unreadable`) alias path, and the alias-target `TypeReference` path of `mapAliasTargetNode` (`isOwnTopLevel`).
- Second deliverable (other name-keyed declared types): all collided on `main` and are fixed, each tested: `Inner.Shape` (interface) mapped to the top-level `Shape` record, `Inner.Color` (two-member enum) to the top-level enum `Color`, `Inner.Msg` (tagged union alias) to the top-level union `Msg`, and `Tones.Tone.Low` was refused TSL-E114 because a refused top-level enum `Level` has a member `Low` (an over-refusal, now its literal). `Inner.Pair` (object alias) and `Inner.Mode` (literal union alias) did not collide (they map structurally); tested at a field anyway. A namespace alias named like a set-aside top-level alias (`unreadable`) was refused with it; tested by an injected checker panic (`probeNativeReads`, as `panic-survivors.test.ts`).
- Tests: `packages/front/test/own-nested-class-types.test.ts` (14 tests), fixtures `packages/front/test/fixtures/own-nested-class-types/` (`owner.ts`: the reviewer's probe `ownNs`, the function-local class `ownLocal`, fields `HolderNs`/`HolderLocal`, alias target `AliasNs`/`viaAlias`, `typeof NS.Point`; `shadows.ts`; programs `unreadable/` and `data/`); provenance row in `fixtures/README.md`. Before the fix (probe on the claim commit): `ownNs`, `ownLocal`, `viaAlias` params/results and `HolderNs.p`/`HolderLocal.p` were `{ k: "ref", decl: "t:…/owner.ts#Point" }`.
- Acceptance:
  - `pnpm vitest run packages/front/test/own-nested-class-types.test.ts` → exit 0, 14 passed
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, no file changed (`git status` clean); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0. Groups moved: none (the corpus has no type whose symbol is a nested namesake of a top-level declaration).
  - `pnpm check` exits 0: deferred to §9 step 5 (§7; the diff touches no `scripts/**`, `package.json`, lockfile, `lakefile.toml`, `lean-toolchain`, `schema.ts` or `vitest.config.*`).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (736 tasks valid, 25 warnings, none on T-P6-66 except the expected V9 census overlap with T-P6-45 on a regenerated artifact); `node scripts/check-plan.mjs --touches-diff T-P6-66` → exit 0 (11 paths, all inside touches on `main`); `npx vitest run tests/vitest-projects.test.ts` → 7 passed (the new test spawns nothing beyond `extract.ts`, like `imported-class-types.test.ts`; unit project).
- Pre-review gate:
  - `npx vitest run packages/front` (only package touched) → on `4b6b9206c`: 162 files, 8760 passed; on `6d6dc8850` + the helper move: 1 failure, `lower-panic.test.ts` "every contained read and certain wrap … is reached", caused by my moving the helpers in `types.ts` while that run was going (the sweep matches stack lines against the file on disk); re-run alone on the final tree → 340 passed (load 26.04). Final tree (`9a71a726b`): `npx vitest run packages/front` → exit 0, 162 files, 8763 passed.
  - check-steps, one module at a time (`node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`): `71-census-freshness` exit 0 (qadi.json fresh, 91/986); `71-tsir-determinism` exit 0; `72-tsir-goldens` exit 0 (52 goldens byte-identical); `73-assumptions` exit 0 (373 assumptions, 0 undeclared); `74-corpus-lean` exit 0 (152 corpus files byte-identical); `88-census-generality-fresh` exit 0. `75-lake-corpus`/`76-lake-proofs` not run: goldens and Lean corpus are byte-identical, so their inputs are unchanged.
- Implementer mutations (each applied alone to `types.ts`, `own-nested-class-types.test.ts` run; script in the agent scratch dir):
  - M1 `ownNestedClassType` result ignored → killed (namespace class, function-local class, alias, no-record tests)
  - M2 top-level exemption in `ownNestedClassType` inverted → killed (top-level class test, and the nested ones)
  - M3 `ownsNameKey` guard removed from the `mapType` name block → killed (`Inner.Shape`, `Inner.Color`)
  - M4 `ownsNameKey` guard removed from the union alias path → killed (`Inner.Color`, `Inner.Msg`)
  - M5 `isOwnTopLevel` guard removed from `mapAliasTargetNode` → killed (alias `AliasNs` test)
  - M6 `isOwnTopLevel` guard removed from the `unreadable` path → killed (set-aside alias test)
  - M7 enum member judged by itself instead of its enum → killed (`Level.Low` stays TSL-E114)
  - M8 `isOwnTopLevel` always true → killed (5 tests)
  - M9 construct-signature exclusion removed → killed (`typeof NS.Point` message)
  - M10 data-class exclusion removed → killed (`NS.Fault` data record test)
  - M11 `ownsNameKey`'s "no cache holds the name" short-circuit removed → survives, equivalent: with no cache entry for the name every guarded block reads only misses (`ids.get`, `aliases.get` undefined, `refusedEnums.has`/`namedAliases.has` false), so the short-circuit only saves a checker read.
  - M12 `program.file !== ctx.sourceFile` dropped → survives, equivalent: a class of another module reaches `ownNestedClassType` only when `importedClassType` returned `undefined`, i.e. a top-level class (returned undefined by the next line), a data class or a `typeof C` (both excluded here too).
- Hub: `hub packages/front/src/types.ts: clean` (no active co-holder: T-P6-48 merged before the claim, `383f4d0b1`; branch is on `main` HEAD `24bae587e`, so no merge-tree is needed).
- Open: none. Out of scope kept: nested classes get no record.

### 2026-12-16 · wf93-rev-T-P6-66 · review → in-progress (changes requested)
- Re-run on branch head `8dd1f853f` (worktree clean, load 12–26):
  - `pnpm vitest run packages/front/test/own-nested-class-types.test.ts` → exit 0, 14 passed
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, no file changed; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - tracker diff vs `main` empty; `node scripts/check-plan.mjs --touches-diff T-P6-66` → exit 0 (11 paths); `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0
- Probes at the public interface (`extractProgram` on a throwaway fixture in `.tmp/`, branch vs `main`'s `types.ts`): confirmed fixed: `NS.Point`, `Inner.Shape`, `Inner.Color`, `Inner.Msg`, and also an alias `type QShape = Q.Shape` (on `main`: the top-level `Shape` ref; now its own record). Unqualified references inside a namespace (`R.H { p: Pair; s: Shape }`) map to the namespace's own types. Function-local types are unreachable (the function is refused TSL-E230). A generic namespace interface `Tones.Box<number>` beside a top-level `Box<number>` takes the instance name `Box__num` first and the other is refused TSL-E108: loud, unchanged from `main`, not this task's.
- Reviewer mutations (each alone, `own-nested-class-types.test.ts`): R2 drop `refusedEnums` from `ownsNameKey`'s precheck → killed (1); R5 `constructs > 0` → `>= 0` in `ownNestedClassType` → killed (4); R8 a function-local class treated as top-level → killed (2); R3 `isOwnTopLevel` returns true when an enum member has no parent → survives (unreachable: an enum member always has its enum as parent; equivalent).
- Findings (changes requested):
  - [ ] **A namespace enum named like a refused top-level enum is still refused through the name** (deliverable 2: "the same check for any other name-keyed declared type that can be shadowed … an enum in a namespace"; the handoff says every name-keyed path is fixed). Reproducer, in one module:
    `export enum Level { Low = 1, High = 2 }` · `export namespace Tones { export enum Level { Low = "low", High = "high" } }` ·
    `export function useTone(t: Tones.Level): Tones.Level { return t }` → refused TSL-E114 "enum member Level.Low" (on `main`: "enum Level");
    `export interface ToneHolder { readonly t: Tones.Level }` → refused TSL-E114, same message;
    `export type AliasTone = Tones.Level` → refused TSL-E114 "enum Level".
    `Tones.Level` is a collectable string enum: like `Inner.Color` it must map to its own enum (and the message today names the top-level enum, which is not the type at the site). Two name-keyed sites in `packages/front/src/types.ts` are unguarded: (a) `mapUnion`'s T-CHK-26 loop, `refusedEnums.has(qualified)` with `qualified = <owner>.<member>`: guard it with `isOwnTopLevel(ctx, ownerSymbol)` (or the member symbol, judged by its enum); (b) `mapAliasTargetNode`, the `refusedEnums.has(refName)` check before the `ids` check: guard it with `isOwnTopLevel(ctx, refSymbol!)` as the `ids` check after it already is. Keep the top-level refusal: `lowLevel(l: Level.Low)` and a parameter `Level` stay TSL-E114.
  - [ ] Add the reproducer to `shadows.ts` (or a sibling fixture) with tests at a parameter, a field and an alias target, plus the top-level `Level` still refused; record the two mutations (each guard removed → killing test) in the handoff.

### 2026-12-16 · wf93-impl-T-P6-66 · in-progress → review
- Findings of wf93-rev-T-P6-66, both fixed (commit `61326849a`):
  - [x] **A namespace enum named like a refused top-level enum.** Reproduced first (probe `extractTypeValid` on the fixture): `useTone(t: Tones.Level)` refused TSL-E114 "enum member Level.Low", `ToneHolder.t` refused TSL-E114, `AliasTone = Tones.Level` refused TSL-E114 "enum Level". Fixed in `packages/front/src/types.ts`, two local guards, no signature change: (a) `mapUnion`'s T-CHK-26 loop, `refusedEnums.has(qualified) && isOwnTopLevel(ctx, ownerSymbol)`; (b) `mapAliasTargetNode`, `refusedEnums.has(refName) && isOwnTopLevel(ctx, refSymbol!)` (the cache test first, so a name no cache holds asks the checker nothing). Now `Tones.Level` maps to its own enum `{ k: "enum", members: ["high", "low"] }` (synthesized `EnumHighLow`, as `Inner.Color` → `EnumGreenYellow`) at a parameter, a return type, a field (`ToneHolder` typeOnly, record field `t`) and through the alias (`AliasTone` typeOnly; `viaAliasTone` extracted with the same ref). The top-level refusals stay: `topLevel(l: Level)`, `lowLevel(l: Level.Low)`, `AliasLevel = Level` and `optLevel(l: Level | undefined)` are TSL-E114.
  - [x] **Reproducer and tests.** `shadows.ts` gains `Tones.Level`, `topLevel`, `useTone`, `ToneHolder`, `AliasTone`, `viaAliasTone`, `AliasLevel`, `optLevel`; `own-nested-class-types.test.ts` gains 5 tests (top-level `Level` refused at a parameter; top-level `Level` refused as an alias target and as a union of its member literals; `Tones.Level` at a parameter/return, at a field, as an alias target and through the alias).
- Acceptance:
  - `pnpm vitest run packages/front/test/own-nested-class-types.test.ts` → exit 0, 19 passed
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, no file changed (`git status` shows only the three edited source/test files before the commit); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0. Groups moved: none.
  - `pnpm check` exits 0: deferred to §9 step 5 (§7; no `scripts/**`, `package.json`, lockfile, `lakefile.toml`, `lean-toolchain`, `schema.ts` or `vitest.config.*` in the diff).
- Implementer mutations (script `mut-fix.sh` in the agent scratch dir, each applied alone to `types.ts`, then `own-nested-class-types.test.ts`; file restored after each):
  - M13 guard (b) removed from `mapAliasTargetNode` → killed ("Tones.Level is its own enum as an alias target, and through the alias")
  - M14 guard (a) removed from `mapUnion`'s T-CHK-26 loop → killed (3: "Tones.Level … at a parameter and a return type", "… at a field", "… as an alias target")
  - M15 guard (b) inverted → killed (the alias-target test)
  - M16 guard (a) inverted → killed (4, including "the refused top-level enum Level stays TSL-E114 as an alias target and as a union of its member literals")
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (736 tasks valid, 25 warnings; trackers stale on the branch by design); `node scripts/check-plan.mjs --touches-diff T-P6-66` → exit 0 (11 paths, all inside touches on `main`).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 162 files, 8768 passed. Check-steps, one module at a time (`node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`, load 20–27): `71-census-freshness` exit 0 (qadi.json fresh, 91/986); `71-tsir-determinism` exit 0; `72-tsir-goldens` exit 0 (52 byte-identical); `73-assumptions` exit 0 (373, 0 undeclared); `74-corpus-lean` exit 0 (152 byte-identical); `88-census-generality-fresh` exit 0. 75/76 not run: goldens and Lean corpus byte-identical.
- Hub: `hub packages/front/src/types.ts: clean` against the active co-holder T-P6-62 (`git merge-tree --write-tree --name-only tsl/T-P6-62-record-class-literal-extra-members tsl/T-P6-66-own-nested-class-types` → exit 0, no conflicted path). `main` moved since the branch point (plan commits and T-P6-63/64 merges); the branch is not rebased here, the reviewer rebases at §9 step 5.
- Open: none.

### 2026-12-16 · wf93-rev-T-P6-66 · review (approved (train))
- Second review, of the fix commits (`61326849a`, `4514d143a`; after rebase `09924cdd0`, `6952f0ebe`). Rebased onto `main` `37bf095dd` (clean; `main`'s new commits touch `packages/translate`, `lean/TsLean/Examples`, `vitest.config.ts` and plan files, no `packages/front`).
- §9 step 1: the fix is two local guards in `packages/front/src/types.ts` (`mapAliasTargetNode`'s `refusedEnums` check and `mapUnion`'s T-CHK-26 loop, each `&& isOwnTopLevel(...)`), no signature or rename (§8.1 rule 2 kept). Both previous findings are closed. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P6-66` → exit 0 (11 paths, all inside touches on `main`). Deviations: none claimed, none found.
- §9 step 2 (on the rebased tree):
  - `pnpm vitest run packages/front/test/own-nested-class-types.test.ts` → exit 0, 19 passed
  - `node scripts/tsl-census.mjs --corpus generality` then `--check` → exit 0, no file changed (`git status` clean); check-step `88-census-generality-fresh` → exit 0. Groups moved: none. (R4: the census is the task's only listed regenerated artifact; regenerated, byte-identical.)
- §9 step 3, probes at the public interface (`extractProgram` on a throwaway fixture, `.tmp/probe/p.ts`): top-level `Mode` (literal union), `Wrap` (object alias), refused `enum Level` beside `namespace R { Mode; Wrap; enum Level; interface H { m: Mode; w: Wrap; l: Level } }`: `R.H` fields map to the namespace's own `EnumXY`, `RecordZ`, `EnumHighLow` (unqualified references inside the namespace are not keyed by the top-level names); `R.Mode`, `R.Wrap`, alias `Al = R.Mode`, and `R.Level | undefined` (union path) map to their own types; top-level `Mode` stays `EnumAB`, top-level `Level` stays TSL-E114.
- Reviewer mutations (each alone, `own-nested-class-types.test.ts`; script in the reviewer scratch dir):
  - R3 guard (a) replaced by "the enum has a parent symbol" → killed (3: Tones.Level at a parameter/return, at a field, as an alias target)
  - R4 guard (b) replaced by "not an enum member" → killed (1: Tones.Level as an alias target)
  - R1 `isOwnTopLevel` `.some` → `.every` over the declarations → survives, equivalent on reachable inputs: merged declarations of one symbol share one container, so either all or none of a module symbol's declarations are top-level statements
  - R2 `isOwnTopLevel` returns true for an enum member with no parent → survives, unreachable (an enum member's parent is its enum; same as round 1's R3)
- §9 step 4 / step 5 pre-merge gate (rebased tree, load 17–27): `npx vitest run packages/front` → exit 0, 162 files, 8768 passed; `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (737 tasks valid, 28 warnings: stale trackers on the branch by design, the V9 hub overlap with T-P6-62); check-steps one module at a time: `71-census-freshness` exit 0 (91/986), `71-tsir-determinism` exit 0, `72-tsir-goldens` exit 0 (52 byte-identical), `73-assumptions` exit 0 (373, 0 undeclared), `74-corpus-lean` exit 0 (152 byte-identical), `88-census-generality-fresh` exit 0. 75/76 not run: TSIR goldens and Lean corpus byte-identical, so their inputs are unchanged.
- Hub: `hub packages/front/src/types.ts: clean` against co-holder T-P6-62 (`git merge-tree --write-tree --name-only tsl/T-P6-62-record-class-literal-extra-members HEAD` after the rebase → exit 0, no conflicted path). §8.1 rule 5: a train must not carry T-P6-62 and T-P6-66 together unless rebased onto each other and gated together.
- `pnpm check` exits 0: left to the merge train (§9.1); not a solo exception (no §7 (a)/(b) path, not an exit task). baseline-only: to be recorded by the train.
- Verdict: approved (train)
- train: ready

### 2026-12-16T21:39Z · wf93-train-2 · review → done
- Did: carried the branch alone on merge train wf93-train-2 (§9.1; board in `.git/tsl-train`). Waited for trains wf91-train-2, wf95-train-1 to leave the board. `main` moved during the train (T-P6-45 by wf91-train-3, T-P6-62 and T-P6-63 by wf95-train-2, plus plan commits), so the branch was rebased onto `main` each time (no conflict; §8.1 rule 5: T-P6-62, the `types.ts` co-holder, is now under this branch and was gated with it) and the full gate re-run on the rebased stack (§9.1 step 6: the new commits touch `packages/front`).
- R4 on the stack top: the task's only regenerated artifact is the generality census; `node scripts/tsl-census.mjs --corpus generality` then `--check` → exit 0, byte-identical, no regeneration commit (one earlier census run exited 1 under load ~29 and passed on the immediate re-run, tree clean).
- full gate: train wf93-train-2, `pnpm check` exit 1 on the stack top 7990a8bd5 (= `main` bdb2fb5c8 + this branch) with only baseline failures and two load flakes: 97 steps, 96 ok, vitest 17067 tests, 5 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline) + `tests/mutation-gate.test.ts > … (c) … > exit-scope: …` timed out at 30000 ms + `packages/cli/test/drt-gate.test.ts > the real oracle behind a mutating proxy (T-P4-05) > a request that never answers is div? …` verdict fail (load 1-min 50-90 during the gate). §11 rule 10: exit-scope re-run alone → pass (load 33.3); drt-gate re-run alone → fail once (load 33.6), then pass 3/3 (load ~39) and 8/8 on the stack top (load 44) and 8/8 on `main` 39e394eb7 (load 37): a timing test under load, outside this diff (no `packages/drt`, `packages/cli` or `scripts/` change).
- Earlier full gate on the pre-T-P6-62 stack (e5387e717 = `main` b3ae67868 + this branch): `pnpm check` exit 0, run-check: all steps passed (3 KNOWN-FAILURE baseline tests listed).
- Acceptance: "`pnpm check` exits 0" ticked from the train run above (baseline-only + load flakes).
- `main` moved during the last gate by plan commits only (4c8ff6552..39e394eb7, `.plan`/`.tasks` files); rebased, non-plan tree identical to the gated stack, `node scripts/check-plan.mjs` → exit 0.
