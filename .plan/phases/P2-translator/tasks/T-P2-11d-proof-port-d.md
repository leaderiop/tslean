---
id: T-P2-11d
title: "Proof port: PolicyFieldOptions, PolicyHistoryOptions, PolicyRelationshipSignature, PermissionKey"
phase: P2
lane: translate
status: done
owner: omp-proof-A
claimed_at: 2026-09-29T15:42Z
size: M
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/PolicyFieldOptions.lean"
  - "proof/TsLeanProofs/PolicyHistoryOptions.lean"
  - "proof/TsLeanProofs/PolicyRelationshipSignature.lean"
  - "proof/TsLeanProofs/PermissionKey.lean"
  - ".plan/reports/P2-proof-port/T-P2-11d.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-46-unknown-passthrough-params.md"
  - ".plan/phases/P2-translator/tasks/T-P2-EXIT-p2-exit.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11d — Proof port: PolicyFieldOptions, PolicyHistoryOptions, PolicyRelationshipSignature, PermissionKey

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Each legacy theorem in **PolicyFieldOptions, PolicyHistoryOptions, PolicyRelationshipSignature, PermissionKey** (21 theorems) has a counterpart in `proof/TsLeanProofs/<Name>.lean` over the generated `TsLeanCorpus` model, proved through `TsLean.Spec`, **or** is documented as obsolete in `.plan/reports/P2-proof-port/T-P2-11d.md` with the reason and (for Nat artefacts) the divergence witness.

> **Goal amendment (reviewer, omp-reviewer):** delivered = 18 of the 21 legacy theorems restated and proved over the emitted corpus, plus 27 new ones. The 3 `hasCustom_*` theorems are BLOCKED, not obsolete (`hasCustom` is refused, TSL-E101, no definition exists); their counterpart-or-obsolete obligation is carried unchanged by [T-P0-46](../../P0-front-end/tasks/T-P0-46-unknown-passthrough-params.md), which gates T-P2-EXIT.

## Why

The pilot's evidence must survive the model change. Re-proving over JsNum/JsString/JsResult is also the real test that the new model is usable (R-6, R-11). Theorems that silently relied on Nat saturation or code-point order were about a different program (EV-04, EV-11); finding them is a feature.

## Read first

- the legacy proofs: `proof/Proof/<Name>.lean` for PolicyFieldOptions, PolicyHistoryOptions, PolicyRelationshipSignature, PermissionKey
- the generated modules in `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean` (facade) and `Examples/`
- `fixtures/apps/*.ts` sources of those modules

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for PolicyFieldOptions, PolicyHistoryOptions, PolicyRelationshipSignature, PermissionKey (filling the stubs; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11d.md`: legacy theorem → new theorem | restated (how) | obsolete (why, witness)

## Instructions

1. Restate each theorem over the new types. Typical changes: the function result is `JsResult` (state `run = some (.ok v)` or a triple via the facade); numbers are `JsNum` (add `isSafeInt` preconditions where the legacy Nat hid them); strings are `JsString`.
2. Record obsolete theorems honestly, with the witness input and the TS vs legacy-model outputs.

## Acceptance criteria

Amended by the reviewer (see the Goal amendment): the counterpart-or-obsolete criterion holds for 18 of 21; the other 3 moved to T-P0-46.

- [x] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [x] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [x] every theorem of PolicyFieldOptions, PolicyHistoryOptions, PolicyRelationshipSignature, PermissionKey is listed in the report file (21/21: 18 restated, 3 blocked with reason)
- [x] the blocked theorems' follow-up exists (T-P0-46) and T-P2-EXIT depends on it
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't weaken a theorem into triviality to make it pass (e.g. adding an unsatisfiable precondition). The reviewer checks that preconditions are satisfiable (give a witness).
- Use only the facade. A proof that needs raw `mvcgen` means the facade is missing a lemma: add it to `TsLean.Spec` in the same change and note it.

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29 · omp-proof-A · in-progress → review
- Did: `proof/TsLeanProofs/{PolicyFieldOptions,PolicyHistoryOptions,PolicyRelationshipSignature,PermissionKey}.lean` over the emitted corpus (no external, no `partial_fixpoint`, no facade change): 18 of 21 legacy theorems restated and proved (each function proved total and fault-free by a `*_eq` computation lemma; legacy equations become `= pure v`, D1), 27 new theorems (tag/role/meaning facts, NaN/frac depth passthrough, explicit-scope and collision witnesses, `grantOf_injective`). Legacy `key_list_injective` premise on the second segments is unnecessary (strengthening `key_units_injective'`/`permission_key_injective'`; the legacy shapes are kept). The 3 `hasCustom_*` theorems are NOT ported: `hasCustom` is refused (TSL-E101, `unknown` param) so no definition exists; follow-up T-P0-46 filed.
- Acceptance: `lake build TsLeanProofs` exit 0; `node scripts/check-lean-axioms.mjs TsLeanProofs` -> 32 files, 416 declarations, clean; `#print axioms` on every theorem of the four files: only propext/Classical.choice/Quot.sound; `pnpm check` exit 0 (4m38s wall, load average about 6 from unrelated processes, no timeout failures); `node scripts/check-plan.mjs` -> 193 tasks valid.
- Evidence: `.plan/reports/P2-proof-port/T-P2-11d.md`.
- Status changes: none in the manifest (no corpus change). New task T-P0-46 (todo; TRACKER row to be generated on main).
- Open: T-P0-46 (`unknown` passthrough).

### 2026-09-29 · omp-reviewer · review → done (decision recorded)
- Statement-level review against the emitted `lean/TsLeanCorpus/Apps/{PolicyFieldOptions,PolicyHistoryOptions,PolicyRelationshipSignature,PermissionKey}.lean`: every theorem is over the emitted `fieldsKey`/`hasRole`/`hasActed`/`depthKey`/`hasRelationship`/`hasSignature`/`permissionKey`/`grantOf` (no proof-local model); equations are `= pure v` (stronger than the legacy total-function form); no external hypothesis exists in these modules; `colonFree` premise of `permission_key_injective` is satisfiable (`permission_key_distinct_witness`) and necessary (`permission_key_collision_witness`). No `sorry/admit/native_decide/axiom/opaque/implemented_by/set_option` in the diff. Legacy counts 3+5+11+2 = 21 confirmed; 18 restated, 3 blocked.
- Independent Node re-verification (fixtures/apps, Node 22.22.0): `permissionKey({a:b,c})` and `({a,b:c})` both `a:b:c`; `hasRelationship("r",{depth:NaN})` keeps `depth: NaN`; `hasActed("e",{scope:"Any"})` scope `Any` vs default `Resource`; `hasSignature("m",{signerRole:"x",scope:"Any"})` keeps both. `manifest.json` `refused`: `v:apps/policy-relationship-signature.ts#hasCustom` TSL-E101 (only entry for the four modules).
- Decision: `done` on the reviewer conditions: (1) Goal/acceptance amended to what was delivered (18/21, 3 blocked not obsolete); (2) the counterpart obligation is carried by T-P0-46, whose acceptance was extended to include the proof port of the three theorems; (3) T-P0-46 added to `T-P2-EXIT.depends_on`, so the theorems cannot silently drop out of the P2 exit.
- Gates after rebase on main 12f0da3 (load average 15-45, unrelated processes): `lake build TsLeanProofs` ok; `check-lean-axioms TsLeanProofs` 32 files, 416 declarations clean; `pnpm check` exit 0 (3m35s wall); `check-plan` 194 valid.
