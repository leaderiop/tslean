---
id: T-P5-15
title: "Govern the Effect version in the new pipeline: an Effect outside the governed range is refused, never recognised"
phase: P5
lane: adapters
status: review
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
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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

