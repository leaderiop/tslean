---
id: T-P5-15
title: "Govern the Effect version in the new pipeline: an Effect outside the governed range is refused, never recognised"
phase: P5
lane: adapters
status: done
owner: wf109-impl-T-P5-15
claimed_at: 2026-12-18T01:42:51Z
size: M
priority: normal
depends_on: [T-P5-08]
human_gate: null
touches:
  - "packages/front/src/registry/index.ts"
  - "packages/front/src/registry/effect.ts"
  - "packages/front/src/origin.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/t-p5-15*.test.ts"
  - "packages/front/test/mutation-registry.test.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/front/test/fixtures/t-p5-15*/**"
  - "spec/components/001-effect-adapter-matrix.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/README.md"
  - "spec/invariants.md"
  - "fixtures/README.md"
kpis: []
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-336
---

# T-P5-15 — Govern the Effect version in the new pipeline: an Effect outside the governed range is refused, never recognised

> **Status:** `review` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-08](T-P5-08-p508-normative.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

The Effect adapter recognises a declaration only when it comes from an `effect` package whose version is inside the governed range of EL-COMP-001 (major 4, including the `4.0.0-rc.*` line); a declaration of any other `effect` version gets a located, registered refusal of the adapter block and is never lowered as an adapter row. Or, if the panel judges that wrong, ADR-EL-016 and EL-COMP-001 are amended (same CCR) to say what the new pipeline does.

## Why

ADR-EL-016: "Adapter matching uses declaration origin and a governed package-version policy." EL-COMP-011 §1 and the EL-COMP-001 pin policy say an un-governed major is a hard refusal (E050). In the new pipeline nothing enforces it (found by T-P5-08, 2026-12-17): `packages/front/src/origin.ts#readPackage` reads the package `version` into the origin's metadata, and `LibraryModelEntry.packageRange` exists in `packages/front/src/registry/index.ts`, but no registry entry sets a range and no code compares one, so an `effect@3` or `effect@5` declaration with the same module and export name is lowered by the v4 rows. E050 lives only in the legacy `src/effect-adapter.ts`. BEH-EL-026 (EL-BEH-007) states the gap and names this task; ADR-EL-016 cannot be Accepted (PROTOCOL §13) while it stands.

## Read first

- `spec/decisions/016-effect-library-adapter.md`
- `spec/components/001-effect-adapter-matrix.md` (pin policy, E050)
- `spec/components/011-effect-adapter.md` §1, §9
- `spec/behaviors/007-p5-library-adapters.md` BEH-EL-026
- `packages/front/src/origin.ts` (`readPackage`, `PackageMetadata.version`), `packages/front/src/registry/index.ts` (`packageRange`), `packages/front/src/registry/effect.ts`

## Deliverables

- the governed range on the Effect registry entries, checked where an origin is matched to an adapter entry;
- the refusal: a located diagnostic of the adapter block (the next free `TSL-E4xx`, registered in EL-COMP-008), naming the found version and the governed range;
- tests in `packages/front/test/t-p5-15*.test.ts` over a fixture package `effect` at an un-governed version (a 3.x and a 5.x `package.json` beside a declaration file with the same module and export names): refused, located, and the pinned version still recognised;
- EL-COMP-001, EL-COMP-011 §1/§9 and BEH-EL-026 updated (the gap paragraph replaced by the enforced statement, INV-EL-022 gains the test as a gate), with a CCR row.

## Instructions

1. Compare the version where the origin is matched to a registry entry, not by import text; a missing version (no `package.json`) is not governed and refuses the same way.
2. Keep the range in one place (the registry entries); EL-COMP-001's matrix row is its specification.

## Acceptance criteria

- [x] an `effect` declaration outside the governed range is refused with the new located code, and nothing of it lowers as an adapter row — `npx vitest run packages/front/test/t-p5-15*.test.ts` → exit 0
- [x] the corpus is unchanged — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [x] spec gates exit 0 (`node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The corpus and the test fixtures resolve the repository's own `effect@4.0.0-rc.117`; a fixture at another version needs its own `node_modules/effect` directory with a `package.json` and the `.d.ts` files the rows are declared in.

## Out of scope

- A second governed major (that is the matrix's controlled change, EL-COMP-001 pin policy 3).
- The ADR flip (T-P5-EXIT).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-18T04:10Z · wf109-impl-T-P5-15 · claimed → in-progress → review
- Claimed fresh (no branch or worktree existed; the prompt's "reviewer requested changes" had no findings in this file): claim 3da00cdc9 (CCR-EL-336 reserved), §6.3 amendments on main 113aa2c22 (+`packages/front/src/diagnostics.ts`, the front's code table; +`spec/invariants.md`, INV-EL-022), 092552519 (+`fixtures/README.md`, append-only, the fixture's provenance row) and b67586212 (+`packages/front/test/mutation-registry.test.ts`, +`packages/front/test/origin.test.ts`: their exact-entry expectations gain the range). No estimate miss (one package).
- Did: the governed range lives on the registry entries: `EFFECT_PACKAGE_RANGE = "4.x"` (`registry/effect.ts`) is the `packageRange` of every `pkg:effect/…` entry; `admitsPackageVersion(range, version)` (`registry/index.ts`) is the one comparison (major of a semantic version, prereleases included; a missing or non-semantic version is outside); the `LibraryRegistry` constructor refuses a malformed range and a range on a non-`pkg:` entry. `origin.ts#packageAt(adapter, dir)` reads a package directory's OWN `package.json` (no parent walk: an enclosing project's manifest is not the `effect` package's), cached per checker session. The adapter (`adapters/effect.ts#effectDeclarationAt`) matches a `…/node_modules/effect/dist/<Module>.d.ts` declaration only when that directory's `package.json` names `effect` and records a governed version; otherwise the symbol is no Effect name (no row, type, port or data class matches it) and each reference is refused with the new located `TSL-E408` (`diagnostics.ts`): a call (before the port and row rules, so the block owner `Effect.gen` is refused before `lowerCall` reaches the registry), a value read (`refuseEffectMember`), a type (`mapEffectType`, via `TypeFacts.ungoverned`). The message names the version found (or "no version", "no package.json", another package's name) and the range. Instruction 1 kept: no import text is read. Spec (CCR-EL-336): EL-COMP-001 rev 1.2 (pin policy 1 and the matrix row name `TSL-E408`), EL-COMP-011 rev 1.11 (§1 the enforced statement, §9 the code), EL-COMP-008 rev 1.90 (the `TSL-E408` row; `TSL-E409`–`E499` reserved), EL-BEH-007 rev 1.2 (BEH-EL-026's gap paragraph replaced), invariants rev 1.17 (INV-EL-022 source and gate), README rev 1.339.
- Tests: `packages/front/test/t-p5-15-effect-version-policy.test.ts` (14) over the fixture `packages/front/test/fixtures/t-p5-15-effect-versions/` (a hand-written `effect` declaration surface with the pinned module and export names; no `tsconfig.json`/`node_modules` committed, the test installs it under the OS temp dir with the version under test): `3.10.0`, `5.0.0`, `5.0.0-rc.1`, `4`, no version, no `package.json`, another package's name → `TSL-E408`, located in `src/index.ts`, every Effect-using declaration refused, no `pkg:effect/…` model and no `x:effect…` external anywhere, no other adapter code; each site (call, named-import call, parameter type, `Effect.gen`, value read) refused at its own line; `4.0.0-rc.117`, `4.0.0`, `4.1.0` → no `TSL-E408`, `succeed`/`map`/`gen`/`Effect` models present; plus registry-range units.
- Acceptance:
  - `npx vitest run packages/front/test/t-p5-15*.test.ts` → exit 0, 14 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception (a)/(b): no scripts/, package.json, lockfile, lakefile, schema.ts or vitest.config change)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (755 tasks valid, warnings only, none about T-P5-15); `node scripts/check-plan.mjs --touches-diff T-P5-15` → exit 0 (all inside touches on main).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 175 files, 8912 tests passed (the first run, before the review-stage fixes, failed 4: `lower-panic` flagged a new unswept `certain(typeText)` in the type refusal, now the declared type's symbol name instead; `mutation-registry` ×2 and `origin` ×1 expected the entries without `packageRange`, updated under the amendment); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness 71-tsir-determinism 72-tsir-goldens 73-assumptions` → all steps passed (census fresh, 53 goldens byte-identical, 0 undeclared assumptions). No translator, Lean or DRT input changed (74/75/76 not affected).
- Implementer mutations (each hand-applied, `npx vitest run packages/front/test/t-p5-15-effect-version-policy.test.ts`, reverted): all 19 killed —
  - M1 `effectNameOfSymbol` recognises an un-governed declaration → killed by "each refusal is at its own site" (the type is mapped, the refusal moves);
  - M2 no call refusal in `lowerEffectCall` → killed by "no package.json …" (+2 more);
  - M3 no value-read refusal in `refuseEffectMember` → killed by "a 3.x effect …" (8 tests);
  - M4 no type refusal in `mapEffectType` → killed by "a 3.x effect …" (8);
  - M5 `factsOf` consults the alias symbol only → killed by "a 3.x effect …" (8);
  - M19 `ungovernedTypeSymbol` never answers → killed by "a 3.x effect …" (8);
  - M6 package name not checked → killed by "a package.json naming another package";
  - M7 any major admitted → killed by "a 3.x effect" (5); M8 inverted major → killed (8); M9 unparsed version admitted → killed by "a version that is no semantic version" (5);
  - M10 semver regex unanchored at the end → killed by "admitsPackageVersion: …"; M11 malformed range returns false instead of throwing → killed by the same;
  - M12/M13/M14 `assertGovernable` checks or its call removed → killed by "the registry refuses a malformed range …";
  - M15 `gen` entry without range → killed by "every pkg:effect entry carries the one range";
  - M16 `packageAt` walks to a parent `package.json` → killed by "no package.json …" (the enclosing manifest names another package: wrong message);
  - M17 `packageAt` drops the version → killed (7); M18 range `5.x` → killed (6).
- Not in scope / notes: a renamed named import (`import { succeed as pure } from "effect/Effect"`) of the GOVERNED package is refused `TSL-E401` ("Effect.pure is not a row") today, because `effectNameAt` takes the local alias's name; pre-existing (BEH-EL-026 names only `succeed` unrenamed), not changed here, so the fixture uses an unrenamed named import. E050 stays the legacy pipeline's. The ADR flip is T-P5-EXIT's.
- Hubs: none held (no §8.1 hub in the diff).
- Open: none. / Next: reviewer (§9); `pnpm check` from §9 step 5 or the train.


### 2026-12-18T03:30Z · wf109-rev-T-P5-15 · review → in-progress (changes requested)
- Reviewed d8947c708 (merge-base b67586212; main 6f951c62b). Step 1: tracker diff empty; `node scripts/check-plan.mjs --touches-diff T-P5-15` → exit 0 (21 paths inside touches on main); no hub held.
- Step 2 (re-run, clean branch): `npx vitest run packages/front/test/t-p5-15*.test.ts` → exit 0, 14 passed; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- Step 3 mutations (independent, each killed by `t-p5-15-effect-version-policy.test.ts`): R8 `ungovernedEffectAt` without `canonicalSymbol` → killed; R9 `effectDeclarationAt` ignores the package name → killed; R10 type refusal only at depth > 0 → killed. Throwaway probe at the public interface (`extractProgram` over a scratch project, kept outside the repo) found F1 below.
- Step 4/5 not run (bounce).
- Findings:
  - [ ] **F1 (blocking): the range is not checked where an origin is matched to a registry entry (Instruction 1, Deliverable 1), and the new spec statements are false for real layouts.** "Is this the `effect` package" is still decided by the major-4 path regex `/node_modules/effect/dist/<Module>.d.ts` (`EFFECT_DIST`), and `LibraryRegistry.lookup(origin)` never reads `packageRange`. Reproduced with the fixture's `src/index.ts`-style calls (`Effect.gen(function* () { return 3 })`, `Effect.succeed(1)` as statements in functions returning `number`):
    - (a) `effect@3.10.0` with the layout effect 3.x ships (`node_modules/effect/dist/dts/Effect.d.ts`, `package.json` `types`/`exports` → `./dist/dts/…`): **no `TSL-E408` at all**; `Effect.succeed(1)` lowers to the opaque external `x:effect/dts/Effect#succeed` and its function extracts; `Effect.gen` is refused `TSL-E251`.
    - (b) `effect@5.0.0` with declarations outside `dist/` (`node_modules/effect/Effect.d.ts`): `Effect.gen` resolves to origin `pkg:effect/Effect#gen`, `registry.lookup` matches the block-owner entry (range `4.x` unchecked) and `lowerGeneratorFunction` runs the major-4 block path (refused `TSL-E401` "the block owner's result is not an Effect", not `TSL-E408`); `Effect.succeed(1)` → opaque external `x:effect/Effect#succeed`.
    - This contradicts BEH-EL-026's replacement paragraph, EL-COMP-011 §1 ("each reference … is refused `TSL-E408`"), EL-COMP-001's row "`5.x`, and every other version → `TSL-E408`", and INV-EL-022 ("matched to no row … nothing Effect-originated becomes an opaque external").
    - Fix: decide membership of the `effect` package from the declaration's package root (the `package.json` that names `effect`, as `resolveOrigin` finds it), for every file under it, not from the `dist/<Module>.d.ts` shape; and compare the entry's `packageRange` with that version at the registry match (e.g. `lookup` takes the origin's package version, or `lowerCall` refuses before the block-owner branch), so no un-governed version reaches a `pkg:effect/…` entry or an `x:effect…` external. Add tests for (a) and (b) in `t-p5-15*.test.ts` (a `dist/dts/` 3.x layout and a non-`dist` 5.x layout). If the case of a GOVERNED package with a non-`dist` layout (it too becomes `x:effect/Effect#succeed` today, pre-existing) is left out, state it in the spec rather than claiming "every reference".
  - [ ] **F2 (follows F1): the entries' `packageRange` is read by no matching code** (only `assertGovernable` validates it); the adapter imports the `EFFECT_PACKAGE_RANGE` constant. Instruction 2 keeps the range "in one place (the registry entries)": the comparison should read the matched entry's `packageRange`, so the spec's "the range is enforced where a declaration is matched to the adapter" is literally true.
- Deviations judged: 1 (fresh claim) accepted, reproduced (no prior branch/review entry). 2 (amendments 113aa2c22, 092552519, b67586212) accepted, all on main before the edits. 3 (no committed tsconfig/node_modules in the fixture) accepted. 4 (renamed named import of the governed package refused `TSL-E401`) accepted as pre-existing; recommend filing it.
- baseline-only: n/a (no full gate; bounce).

### 2026-12-18T05:10Z · wf109-impl-T-P5-15 · in-progress → review (fixes F1, F2)
- **F1 fixed: membership of the `effect` package is decided by its package root, and an un-governed version never reaches a `pkg:effect/…` entry or an `x:effect…` external.** `origin.ts#declarationPackage(adapter, path)` (replaces `packageAt`) gives a declaration file's installed package: the innermost `node_modules/<name>` (or `@scope/<name>`) directory and the nearest `package.json` that names a package, searched from the file up to that directory and no further (the root `resolveOrigin` attributes the file to; an enclosing project's manifest is never the package's; a nameless `{"type":"commonjs"}` is skipped). `adapters/effect.ts#effectDeclarationAt` takes every file under a package whose `package.json` names `effect` (an npm alias included) or under a `node_modules/effect` directory as the `effect` package's, whatever the layout (`dist/`, `dist/dts/`, the root): an un-governed one is refused `TSL-E408` at each reference (call, block owner `Effect.gen`, value read, type) in `lowerEffectCall`, which `lowerCall` runs before `registry.lookup` and the block-owner branch, so the major-4 path regex `EFFECT_DIST` is gone. Within the governed range a row's module is `dist/<Module>.d.ts` or `<Module>.d.ts` under the package root. That covers the pre-existing limit the reviewer named: a governed package with root-level declarations is now recognised (`pkg:effect/Effect#succeed`, not `x:effect/Effect#succeed`). A governed package's nested directories (`dist/internal/`, `dist/unstable/`, `dist/testing/`, or a `dist/dts/` layout at 4.x) are not an Effect module's and keep the generic rules, unchanged (EL-COMP-011 §1 states this limit).
- **F2 fixed: the range is read from the registry entries.** `registry/index.ts#packageRangeOf(entries, pkg)` returns the one `packageRange` every `pkg:<pkg>/…` entry carries. Entries of one package that disagree (two ranges, or a range on some and none on others) throw, and the `LibraryRegistry` constructor checks every package this way. The adapter's `EFFECT_RANGE` is `packageRangeOf(areaEntries, "effect")`, so the adapter no longer imports `EFFECT_PACKAGE_RANGE`: that constant only builds the entries. No change to `lower/expr.ts` (a §8.1 hub held by T-P6-52): the comparison sits at the adapter's match, inside `lowerCall`, before the registry is consulted, which is the reviewer's second option.
- Spec (same CCR-EL-336, no new revision bump: the text of this branch's revisions is corrected): EL-COMP-011 §1 (membership by package root, the range read from the entries, the nested-directory limit) and §10 (recognition sentence), BEH-EL-026 (enforced statement and gate list), EL-COMP-001 pin policy 1, EL-COMP-008 (`TSL-E408` row and source note), INV-EL-022 (Source: `declarationPackage`, `packageRangeOf`), and the Change History cells of README/011/008/BEH-007/invariants that named `packageAt`, `EFFECT_PACKAGE_RANGE` or the directory's own `package.json`.
- Tests (`packages/front/test/t-p5-15-effect-version-policy.test.ts`, 14 → 24). The installer gains a layout (`dist`, `dist/dts`, `root`), an install directory (npm alias) and an extra module. New un-governed cases, each `TSL-E408` with every Effect-using declaration refused, no `pkg:effect/…` model and no `x:effect…` external: (a) `3.10.0` in the `dist/dts/` layout 3.x ships; (b) `5.0.0` with its declarations at the package root; `3.10.0` under an npm alias (`node_modules/effect3`); no `package.json` with root declarations. New governed cases, recognised and lowered to the rows: `4.0.0-rc.117` at the package root, under an npm alias, and with its package root below its install directory (`node_modules/vendor/effect`). Also: a governed `dist/dts/` declaration gets no adapter or version code and no `TSL-E241`; unit tests for `packageRangeOf` (one range, scoped package, disagreement refused by it and by the constructor); and `declarationPackage` (scoped, nested `node_modules`, nameless `package.json`, no walk past the installed directory). Run against the pre-fix `adapters/effect.ts` + `origin.ts`, 6 of the new cases fail (both reviewer cases included).
- Acceptance:
  - `npx vitest run packages/front/test/t-p5-15*.test.ts` → exit 0, 24 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception (a)/(b))
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (755 tasks valid, 27 warnings, none about T-P5-15; trackers stale on the branch by design); `node scripts/check-plan.mjs --touches-diff T-P5-15` → exit 0 (21 paths, all inside touches on main; no amendment needed).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 175 files, 8921 tests passed (run before the last case, the vendor-directory one, was added to the task's own file; that file re-run alone: 24 passed); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness 71-tsir-determinism 72-tsir-goldens 73-assumptions` → all steps passed (census fresh, 53 goldens byte-identical, 0 undeclared assumptions). No translator, Lean or DRT input changed.
- Implementer mutations, each applied by a script, then `npx vitest run packages/front/test/t-p5-15-effect-version-policy.test.ts`, then reverted. All 15 were killed:
  - M20 `declarationPackage` walks past the installed directory → killed by "no package.json …" ×3 (the enclosing manifest's name);
  - M21 a scoped package taken as one segment, M22 no guard for a file directly in `node_modules`, M23 no guard for a path with no `node_modules` → each killed by "declarationPackage: …";
  - M24 membership only by the `node_modules/effect` directory → killed by both npm-alias cases;
  - M25 membership only by the manifest name → killed by "no package.json", "naming another package" and "no package.json, declarations at the package root";
  - M26 `dist/` required in the module file → killed by "effect@4.0.0-rc.117 with its declarations at the package root";
  - M28 the version taken from a manifest that names another package → killed by "a package.json naming another package";
  - M30 `packageRangeOf` tolerates two ranges, M31 no per-package check in the constructor, M32 a scoped package id read as `@s` → each killed by "packageRangeOf …";
  - M33 the entries' range set to `3.x` → killed by 10 tests (the adapter follows the entries; F2);
  - M34 a non-module file of a governed package taken as an Effect name → killed by the "nested directory" case (`TSL-E241`, the lowering crashed).
  - M29 the module path taken relative to the install directory instead of the package root → killed by "effect@4.0.0-rc.117 whose package root lies below its install directory".
- Hubs: none held (no §8.1 hub in the diff).
- Open: none. / Next: reviewer (§9); `pnpm check` from §9 step 5 or the train.

### 2026-12-18T04:15Z · wf109-rev-T-P5-15 · review (approved (train))
- Re-review of the F1/F2 fixes (3f6ea47dc), then rebased onto main 43de18d15 (clean, no conflict; HEAD bd8f707d9 before this entry). Train task: no §7 exception (a)/(b) path, not an exit task, priority normal.
- Step 1: the diff against Deliverables/Instructions/Out of scope: F1 closed (membership by the package root via `origin.ts#declarationPackage`; the `EFFECT_DIST` regex gone; refusal in `lowerEffectCall` before `registry.lookup` and the block-owner branch); F2 closed (`packageRangeOf(areaEntries, "effect")`, the constructor checks one range per package). Spec text (EL-COMP-011 §1/§10, BEH-EL-026, EL-COMP-001, EL-COMP-008, INV-EL-022) matches the code, the nested-directory limit stated. Tracker diff empty; `node scripts/check-plan.mjs --touches-diff T-P5-15` → exit 0 (21 paths inside touches on main); no §8.1 hub held (`lower/expr.ts` not in the diff). Deviations judged: no `lower/expr.ts` edit (comparison at the adapter match inside `lowerCall`, the second option of F1) accepted, reproduced by probe below; same CCR-EL-336 without a second revision bump accepted (branch-local revisions, `check-ccr` green); nested-directory limit accepted as pre-existing and stated.
- Step 2 (branch, then rebased tree): `npx vitest run packages/front/test/t-p5-15*.test.ts` → exit 0, 24 passed; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (329 registered, 329 cited).
- Step 3 probes (throwaway test at `extractProgram`, deleted, never committed): pnpm store layout `node_modules/.pnpm/effect@3.10.0/node_modules/effect/dist/dts/` behind a `node_modules/effect` symlink → 5 `TSL-E408` at each site, no `pkg:effect/` model, no `x:effect` external, only `plain` extracted; same at `4.0.0-rc.117`/`dist` → recognised (models present, no E408); a third-party package `lib` whose `.d.ts` returns the 3.x `Effect` type, used by an un-annotated local function → `TSL-E408` "the type Effect", no model; at 4.x → `pkg:effect/Effect#Effect`, extracted. Independent mutations (each applied by script, `npx vitest run packages/front/test/t-p5-15-effect-version-policy.test.ts`, reverted, restore verified by `git diff --quiet`): R12 un-governed refusal only for module files (`ungovernedEffectOfSymbol` skips `module === undefined`) → killed by "a 3.x effect in the layout 3.x ships (dist/dts/)"; R13 `declarationPackage` takes the outermost `node_modules` (`indexOf`) → killed by "declarationPackage: …"; R18 membership re-gated on a `/dist/<M>.d.ts` path → killed by 4 (dist/dts 3.x, root 5.x, root no-package.json, …); R21 `EFFECT_MODULE_FILE` admits `dist/dts/` → killed by the nested-directory case; R23 `packageRangeOf` tolerates 2 ranges → killed by "packageRangeOf …". Test mutation T1 (installer ignores the layout) → killed by the nested-directory case. Survivors: 0/6.
- Step 4/5 cheap + pre-merge gate on the rebased tree: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (756 tasks valid, 27 warnings); `npx vitest run packages/front` → exit 0, 175 files, 8922 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness 71-tsir-determinism 72-tsir-goldens 73-assumptions` → all steps passed. No translator/Lean/DRT input changed (74/75/76 not affected). R4: no regenerated artifact listed; none regenerated.
- Full gate: not run (merge train §9.1); "`pnpm check` exits 0" stays for the train. baseline-only: n/a (train).
- Verdict: approved (train).
- train: ready

### 2026-12-18T03:48Z · wf109-train-2 · review → done
- full gate: train wf109-train-2, pnpm check exit 0 on the stack top 7a6d1ff23 (detached, run-check: all steps passed); vitest 3 failed | 17305 passed, the 3 failures are the known-baseline KNOWN-FAILURE evaluate-decision.differential tests (baseline-only); no R4 (no carried task lists a regenerated artifact); main did not move during the gate (3de431481)
- Stack position 2 of 3 (T-P2-163 → T-P5-15 → T-P5-20), cherry-picked onto main 3de431481 without conflicts.
- Ticked "`pnpm check` exits 0" from this run. Merged by the train (--ff-only, PROTOCOL §9.1 step 4).
