---
id: T-P0-28
title: "A record whose field fails to map is refused, not emitted without the field (type-collection diagnostics surface)"
phase: P0
lane: front
status: done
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

### 2026-09-29T09:18Z · omp-front-28 · claimed → review
- Did: (1) Pass 5 of `collectTypeDecls` refuses a record whose field fails to map (also the undefined-type and Map/Set-recursion cases), transitively to a fixpoint over records, synthesized decls and aliases, with the root cause's existing code (no new code, no spec change, no CCR); refused names re-refuse at reference sites via `ctx.aliases`. (2) `lowerModule` merges `ctx.types.diagnostics` into the module diagnostics and flips the `t:` outcome of the statement to `refused`. (3) Found and fixed a T-P0-05 brace bug: Pass 4 (classes) and Pass 5 (interfaces) sat inside the alias loop, so interfaces were only collected in modules with a type alias: 33 interfaces never reached a golden. (4) Generic interfaces are neither registered nor emitted as one default-constraint record. (5) Index-signature refusal (E104) is now a diagnostic.
- Acceptance: `pnpm vitest run packages/front/test/record-field-accounting.test.ts` -> 6 passed (3 of the new tests fail on the old source); `pnpm vitest run packages/front` -> 27 files / 230 tests passed (before the new tests); `pnpm check` -> exit 0 (log check-t-p0-28-b.log); `gen-tsir-goldens --check` and `gen-corpus-lean --check` twice -> byte-identical; `lake build TsLeanCorpus` -> ok; `check-lean-axioms TsLeanCorpus` -> 50 files, 1320 declarations, clean; per-module `lake build TsLeanCorpus.Apps.<M>` 47/47 before and after; `check-plan` -> 171 valid.
- Evidence: .plan/reports/P2-proof-port/T-P0-28-frontier.md (before/after, every newly refused declaration with its code).
- Open: T-P0-29 (recursive named types: `Policy`, `Rule`, `Matcher` refuse E103). Merge notes: this file was added to main by the claim commit (same id) while tsl/T-P2-11e-proof-port-e also adds it: resolve the add/add by keeping the version of this branch. Goldens/corpus conflict mechanically with T-P2-18 (regenerate with the two generators). `packages/translate/test/sourcemap.test.ts` totals were updated (124 types, 50 spanned, 127 front refusals).

### 2026-09-29T12:05Z · omp-reviewer · review → done
- Verified: failing-first (src of types.ts/lower/module.ts reverted to main, `record-field-accounting.test.ts` -> 3 failed / 3 passed: the whole-corpus accounting test and the two refusal tests); the accounting test compares the checker's own property table (independent of the implementation's output) with each golden record by name and optionality and requires emitted + refused == interfaces (> 20) and emitted > 15, so it cannot pass vacuously; transitive fixpoint reviewed (records, synthesized union/enum decls, aliases; refusal published through `ctx.aliases` so references re-refuse; generic interfaces no longer registered). No function changed status: all 68 function bodies byte-identical in the goldens before/after, the 91 refused `v:` declarations identical with identical codes; type refusals 12 -> 36 (the 12 old ones all still present). Method-only interfaces `DatabaseService`, `AuditService` are now refused E101 (they were emitted as zero-field records). Independent text-level comparison of every record in the goldens vs its TS interface (50 records): all equal, optionality included (the two differences are `extends FieldOptions` inheritance, correctly flattened). 33 newly emitted declarations = 32 records + 1 synthesized enum (`payment-service#EnumChargedStored`); the "33 records" wording was corrected in both reports.
- `matcher-union.ts` header comment ("`Matcher` extracts") describes the LEGACY extractor (still live until P7), for which it is true; the new pipeline refuses `Matcher` E103 (T-P0-29). Fixture left untouched (input, source of truth); recorded here.
- Re-run after rebase on main f8845ec (load 28-45): `pnpm check` -> exit 0 (attempt 1, ~4 min); `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` -> 112 jobs OK; check-lean-axioms TsLean 1061 / TsLeanCorpus 1320 / TsLeanProofs 186 clean; gen-tsir-goldens --check x2 (48), gen-corpus-lean --check x2 (97); spec gates OK; check-plan valid.
