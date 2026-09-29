---
id: T-P0-28
title: "A record whose field fails to map is refused, not emitted without the field (type-collection diagnostics surface)"
phase: P0
lane: front
status: review
owner: omp-front-28
claimed_at: 2026-09-29T08:55:09Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/record-field-accounting.test.ts"
  - ".plan/reports/P2-proof-port/T-P0-28-frontier.md"
  - ".plan/reports/P2-corpus-frontier.md"
  - "packages/front/test/fixtures/record-refusal/**"
  - "packages/front/test/types.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: null
---

# T-P0-28 — A record whose field fails to map is refused, not silently emitted without the field

> **Status:** `review` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P2-11e](T-P2-11e-proof-port-e.md) (finding)
> **Unblocks:** honest proofs over any module that mentions `Rule`, `PolicyRule` (T-P2-19)

## Goal

`collectTypeDecls` (`packages/front/src/types.ts`, "Pass 5 — interfaces") maps each interface field; when a field's type is refused it pushes the diagnostic and `continue`s, then registers the record WITHOUT that field. Two consequences, both visible on `main`:

1. an emitted record type has fewer fields than the TypeScript interface: `fixtures/golden/tsir/apps__rule-policy-mutual.tsir.json` declares `Rule` with `["effect"]`, the TS `Rule` has `["condition", "effect"]`; `apps__simplify-policy.tsir.json` declares `PolicyRule` with `["effect"]`, TS has `["condition", "effect"]`. The Lean `Record_Rule` is `Shape_effect_4fe13642` (one field).
2. the diagnostic never reaches `program.diagnostics`: `lowerModule` (`lower/module.ts`) builds `typeContext(...)` with its own `diagnostics: []` and `typeDeclarations(ctx, file)` returns only the decls, so `ctx.types.diagnostics` is dropped. `manifest.json` `errorDiagnostics` has no entry at the `Rule` / `PolicyRule` interface lines.

A translation that silently drops a field is an unsound translation (a proof about `Record_Rule` is a proof about a different type), and nothing reports it.

## Instructions

1. Surface `ctx.types.diagnostics` in the module's diagnostics (and in the manifest `errorDiagnostics`).
2. Decide, in the CCR-free variant of the fix, that a record with a refused field is itself refused (not registered, with the field's code on the interface), so a reference to it refuses too; or keep the record and mark it incomplete. The first is the sound default.
3. Add a unit test: an interface with a field of an unmappable type yields a diagnostic and no partial record.
4. Regenerate goldens and the corpus. Expect `Rule`, `PolicyRule` (and every function whose signature mentions them) to move from "emitted with a missing field" to "refused"; list every golden/corpus diff in the handoff.

## Acceptance criteria

- [x] no golden record has fewer fields than its TS interface (script: compare `types[].fields` with the interface property lists; the report of T-P2-11e has the comparison)
- [x] `errorDiagnostics` lists the refusal for the interface
- [x] `pnpm check` exits 0

## Pitfalls

- Do not change the mapper's depth bound or add fields with a placeholder type: dropping or faking is the bug.
- Other agents may edit `packages/front` concurrently (T-P2-18): check PROTOCOL §3.4 before claiming.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29T08:55:09Z · omp-front-28 · todo → claimed
- Claimed on main. The task file was filed on branch tsl/T-P2-11e-proof-port-e (not yet on main); this claim commit adds it to main (same id, same path). The reviewer resolves the add/add duplicate when merging T-P2-11e (keep the main version, which has status/owner).
- depends_on set to [] (T-P2-11e is the finding source, not a code dependency). touches extended with the new accounting test and the frontier report.
