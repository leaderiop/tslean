---
id: T-P2-110
title: "A module-level constant named like a type alias (`export type T = { … }` beside `export const T = 3`) is refused TSL-E305: its value flows into the alias's record"
phase: P2
lane: front
status: done
owner: wf53-impl-T-P2-110
claimed_at: 2026-12-12T11:52:28Z
size: S
priority: normal
depends_on: [T-P2-78]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/constant-alias-name.test.ts"
  - "packages/front/test/fixtures/constant-alias-name/**"
  - "packages/translate/test/constant-alias-name.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P2-110 — A module constant named like a type alias takes the alias's type

## Goal

The TSIR type of a module-level constant never depends on a type alias that shares its name: `export const T = 3` beside `export type T = { readonly q: number }` is a `num` constant, extracted, and the functions that read it are extracted.

## Why

Found by T-P2-78 (wf37-impl-T-P2-78, 2026-12-03) while probing the value side of the alias-name lookup, reproduced on the T-P2-78 branch:

```ts
export type T = { readonly q: number }
export const T = 3
export const useT = (n: number): number => n + T
```

`T` (the constant) is refused TSL-E305 (`structural flow of a lit expression into RecordQ-…: the value there is a number, not an object record`), and `useT` TSL-E217 (it reads the refused constant). TypeScript accepts the program (a type and a value may share a name). T-P2-78 made `mapType`'s reference-site text lookup apply only at a type reference or at the name of a type alias or interface declaration, which fixed the same collision for parameters and locals (`const T = n * 2` inside a function), but the module constant is refused the same way with or without that change: its declared type reaches the alias by another path (cause not located; candidates: the constant's declared type taken from a node or symbol that resolves in the type meaning of `T`, or the merged symbol `T`'s type symbol keying `caches(ctx).ids`/`aliases`).

## Read first

- `packages/front/src/types.ts` `mapType`: the `typeName` (type symbol name) lookups at the top, and `namesAType` (T-P2-78).
- The constant lowering in `packages/front/src/lower/module.ts` (where a module constant's type is mapped).

## Deliverables

- The path that types the constant through the alias, fixed so that a value's type comes from the checker's value-meaning type.
- A test: the probe above is extracted (`T` a `num` constant, `useT` extracted) and agrees with Node in real Lean.

## Instructions

1. Test first (red): the probe above.
2. Locate the path (instrument `mapType` at the constant's site); fix it without changing what a type reference to `T` maps to.
3. `gen-tsir-goldens --check` and `gen-corpus-lean --check` stay byte-identical, or justify every change.

## Acceptance criteria

- [x] the probe is extracted and agrees with Node in real Lean — `pnpm vitest run packages/front/test/constant-alias-name.test.ts packages/translate/test/constant-alias-name.test.ts` (the Lean half lives in translate, as T-P2-78's did)
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `scripts/gen-corpus-lean.mjs --check` → 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A Schema constant `X` beside `type X = typeof X.Type` (T-P1-17) is the legitimate same-name pair; its tests (`checker-string-fidelity`, `synthesized-names`, `union-capability` schema fixtures) must not change.

## Out of scope

- Literals, parameters and locals named like an alias (T-P2-78).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03 · wf37-impl-T-P2-78 · created
- Probe: `.tmp/probe2/input.ts` in the T-P2-78 worktree (scratch); same refusal with and without the T-P2-78 change.

### 2026-12-12T12:07Z · wf53-impl-T-P2-110 · in-progress → review
- Cause located: the constant's declared type is mapped at its declaration's name (an `Identifier` under the `VariableDeclaration`), and `mapType`'s alias lookup used that node's text `T` as a key, so the number `3` took the alias's record `RecordQ-…` (TSL-E305 in `ownership/exact.ts`, readers TSL-E217). Evidence: (1) at the filing commit `0d6d5fb2` (main before T-P2-78 merged) the probe is refused `T` TSL-E305 / `useT` TSL-E212; (2) at T-P2-78's final branch commit `7c0628532` and on today's `main` it is extracted (`T` typed `lit 3`, `useT` extracted); (3) putting `SyntaxKind.VariableDeclaration` back into `ALIAS_NAMING_DECLARATIONS` (the intermediate T-P2-78 variant, its handoff line "keeping it types a local `const T = n * 2` … as the record") reproduces the filed refusals exactly (`T` TSL-E305, `useT` TSL-E217). So the "with or without this change" note was taken against that intermediate variant. T-P2-78's merged `namesAType` gate (a type reference, or the name of an alias or interface declaration, never a variable's name) already fixes this path.
- Deviation (for the reviewer): **no change to `packages/front/src/types.ts`**. The Deliverable "fix the path" was delivered by T-P2-78 before this claim. This task adds the regression tests that pin it, which the plan did not yet have (T-P2-78's fixture has parameters and locals named `T` but no module constant). The Goal holds. One more note: the Goal says "a `num` constant", but the checker's value-meaning type of `const T = 3` is the literal type `3`, so the TSIR type is `{k:"lit",value:3}`. That is the same as any other module constant (`const K = 3` without an alias maps identically), and it matches the Deliverable "a value's type comes from the checker's value-meaning type". The test asserts `lit 3`.
- Scope (§6.3): `packages/translate/test/constant-alias-name.test.ts` added to touches, plus one membership-only `SPAWNING_TESTS` line in `vitest.config.ts` (§8). Reason: T-P2-78's train wf37-train-5 finding, under which front keeps no Lean-probe file (`tests/stryker-lean-skip.test.ts`), so the Lean agreement half goes to translate. Overlap note: check-plan reports an active-touch overlap with T-P0-79 (claimed, `packages/front/src/**`, `packages/front/test/**`, `packages/translate/test/**` globs). This branch changes no source file, and its 4 new paths are new files no other task creates. The only shared file is the `SPAWNING_TESTS` array (append-only, §8).
- Did: fixture `packages/front/test/fixtures/constant-alias-name/` (the probe `type T`/`const T = 3`/`useT`; constant-before-alias `U`; interface `I` beside `const I = "i"`; `mkT`/`readT`/`roundT` that use the alias `T` beside the constant). Front test (3 tests, no process): every value extracted with no diagnostic; constants typed `lit 3`/`lit 2`/`lit "i"`; type references to `T` still map to the record `RecordQ-8e0b4fc0473a` (the same id `type T` gets without the constant), and interface `I` keeps `t:…#I`. Translate test (1 test, `spawning` project, not skipped): 18 Node-vs-Lean `#guard` rows in the real Lean compiler (`T`, `U`, `I` directly; `useT`/`useU`/`roundT` on −2, 0, 1, 5; `useI` on "", "a", "i").
- Acceptance:
  - `npx vitest run packages/front/test/constant-alias-name.test.ts packages/translate/test/constant-alias-name.test.ts tests/vitest-projects.test.ts tests/stryker-lean-skip.test.ts` → 4 files, 28 passed (verbose: the Lean test ran in `|spawning|`)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 0 (52 goldens byte-identical); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 0 (146 corpus files byte-identical)
  - `pnpm check` exits 0 → deferred to §9 step 5 / merge train (§7: no exception (a)/(b); the `vitest.config.ts` hunk is membership-only)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (675 valid; warnings: the stale trackers, by design on a branch, and the active overlaps listed above).
- Pre-review gate (load 13 to 20): `npx vitest run packages/front` → 129 files, 7967 passed; `npx vitest run packages/translate tests/vitest-projects.test.ts tests/stryker-lean-skip.test.ts` → 172 files, 3186 passed. Check-steps, one module at a time: 12-fixture-types, 13-idiom-freeze, 72-tsir-goldens, 74-corpus-lean, 84-translate-imports, 85-extract-callers → each 0. Not run: 71-census-freshness, 71-tsir-determinism, 73-assumptions, 75, 76, 88, because no source, refusal code, census, TSIR or Lean input changes (test files and one fixture only).
- Implementer mutations (no guard was added; these mutate the guard this task pins):
  - `VariableDeclaration` added back to `ALIAS_NAMING_DECLARATIONS` (`types.ts`) → killed: all 3 front tests and the translate Lean test (4 failed)
  - `namesAType` gate removed (`if (referenceName !== "")`) → killed: all 3 front tests
  - test sanity: each numeric `#guard`'s expected value +1 → the Lean test fails (Lean judges the rows)
- Diff: `git diff --stat main...HEAD` → the task file, the two tests, the fixture (input.ts, tsconfig.json), and one `vitest.config.ts` line (membership-only); no tracker change.
- Open: none.

### 2026-12-12T13:40Z · wf53-rev-T-P2-110 · review (approved (train))
- §9.1 diff: 4 new paths (front test, fixture input.ts + tsconfig.json, translate test), the task file, and one membership-only `SPAWNING_TESTS` line in `vitest.config.ts` (§8: inside touches, no §7 exception (b)). No source change, so no §7 exception (a)/(b): the merge train applies. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No regenerated artifact listed or changed, so R4 is a no-op.
- Deviations, judged against reproduced evidence:
  - (1) no `types.ts` change: accepted. Reviewer probe A (`namesAType` accepts every identifier, i.e. a variable's name keys the alias lookup again) → all 3 front tests and the Lean test fail, so the T-P2-78 gate is exactly what closes the filed path and the new tests pin it. T-P2-78's history matches the implementer's account (`c3ee3c72a` dropped `VariableDeclaration` after the filing commit `0d6d5fb2a`).
  - (2) `lit 3` and not `num`: accepted. Throwaway probe `export const K = 3` with no alias → `K` typed `{k:"lit",value:3}`, so the constant is typed by its value as any other module constant.
  - (3) the touches amendment for the translate test: accepted (T-P2-78 precedent, `tests/stryker-lean-skip.test.ts` passes).
  - (4) process note for the orchestrator: T-P2-110 was claimed (11:52Z) while T-P0-79 (claimed 11:45Z) held overlapping globs (`packages/front/src/**`, `packages/front/test/**`, `packages/translate/test/**`), against §3 rule 4. The branch adds only new files plus the append-only `SPAWNING_TESTS` line and leaves `types.ts` untouched, so there is no merge conflict; if T-P0-79 changes the alias lookup, these tests run in its whole-package gate. Not a bounce.
- Acceptance re-run (reviewer, clean branch tree): `pnpm vitest run packages/front/test/constant-alias-name.test.ts packages/translate/test/constant-alias-name.test.ts` → 2 files, 4 passed (the Lean test ran in `|spawning|`, not skipped); `gen-tsir-goldens --check` → 52 byte-identical; `gen-corpus-lean --check` → 146 byte-identical. `pnpm check exits 0` → left to the merge train (§9.1).
- Reviewer mutations (independent of the implementer's list):
  - A: `namesAType`, identifier case `return parent !== undefined` (any identifier names a type) → killed: 3 front tests + the translate Lean test (4 failed)
  - B: `namesAType` TypeReference case returns false → survives the new tests (the alias reaches type references by another path), killed by `packages/front/test/lower-panic.test.ts` (checker-string-fidelity nodeText) in the whole front suite: a T-P2-78/T-P1-17 guard, not this task's
  - C: `InterfaceDeclaration` removed from `ALIAS_NAMING_DECLARATIONS` → survives the new tests (interface `I` keeps `t:…#I` either way); T-P2-78 recorded the name-position check as equivalent for alias and interface declarations, not this task's guard
  - T1 (test): the Lean string `#guard` expectations changed to `value + "x"` → the Lean test fails
  - T2 (test): the constant row for `I` compared with `"j"` → the Lean test fails
- Rebased onto `main` e7c8506df (clean). Pre-merge gate on the rebased tree (load 9 to 16): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (675 valid, warnings: stale trackers by design, active overlaps); `npx vitest run tests/vitest-projects.test.ts tests/stryker-lean-skip.test.ts <both new tests>` → 28 passed; `npx vitest run packages/front` → 129 files, 7967 passed; `npx vitest run packages/translate` → 3162 passed; check-steps one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step`: 12-fixture-types, 13-idiom-freeze, 72-tsir-goldens, 74-corpus-lean, 84-translate-imports, 85-extract-callers → each ok.
- baseline-only: n/a (no full gate run by the reviewer; the train runs it).
- Verdict: approved (train)
- train: ready

### 2026-12-12T13:55Z · wf53-train-1 · review → done
- Train wf53-train-1 (§9.1): carried T-P2-110 alone, at branch head d1452beb3 on `main` e7c8506df (already based on it; the stack applied cleanly). No regenerated artifact listed, so R4 was a no-op.
- full gate: train wf53-train-1, `pnpm check` on the stack top d1452beb3 (detached worktree, load 8 to 17) → exit 0, `run-check: all steps passed`; vitest 3 failed | 15764 passed, the 3 failures being the known `evaluate-decision.differential` KNOWN-FAILURE baseline. baseline-only: yes.
- `main` did not move during the gate. Ticked the `pnpm check exits 0` line; status done.
