---
id: T-P5-15
title: "Govern the Effect version in the new pipeline: an Effect outside the governed range is refused, never recognised"
phase: P5
lane: adapters
status: claimed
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

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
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

- [ ] an `effect` declaration outside the governed range is refused with the new located code, and nothing of it lowers as an adapter row — `npx vitest run packages/front/test/t-p5-15*.test.ts` → exit 0
- [ ] the corpus is unchanged — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] spec gates exit 0 (`node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The corpus and the test fixtures resolve the repository's own `effect@4.0.0-rc.117`; a fixture at another version needs its own `node_modules/effect` directory with a `package.json` and the `.d.ts` files the rows are declared in.

## Out of scope

- A second governed major (that is the matrix's controlled change, EL-COMP-001 pin policy 3).
- The ADR flip (T-P5-EXIT).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
