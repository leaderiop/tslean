---
id: T-P2-11f
title: "Proof port: SimplifyPolicy, VisibleFields, VoidAndReturnRecord, InlineObjectParam"
phase: P2
lane: translate
status: review
owner: omp-proof-A
claimed_at: 2026-09-29T15:54Z
size: M
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/SimplifyPolicy.lean"
  - "proof/TsLeanProofs/VisibleFields.lean"
  - "proof/TsLeanProofs/VoidAndReturnRecord.lean"
  - "proof/TsLeanProofs/InlineObjectParam.lean"
  - ".plan/reports/P2-proof-port/T-P2-11f.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11f — Proof port: SimplifyPolicy, VisibleFields, VoidAndReturnRecord, InlineObjectParam

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Each legacy theorem in **SimplifyPolicy, VisibleFields, VoidAndReturnRecord, InlineObjectParam** (19 theorems) has a counterpart in `proof/TsLeanProofs/<Name>.lean` over the generated `TsLeanCorpus` model, proved through `TsLean.Spec`, **or** is documented as obsolete in `.plan/reports/P2-proof-port/T-P2-11f.md` with the reason and (for Nat artefacts) the divergence witness.

## Why

The pilot's evidence must survive the model change. Re-proving over JsNum/JsString/JsResult is also the real test that the new model is usable (R-6, R-11). Theorems that silently relied on Nat saturation or code-point order were about a different program (EV-04, EV-11); finding them is a feature.

## Read first

- the legacy proofs: `proof/Proof/<Name>.lean` for SimplifyPolicy, VisibleFields, VoidAndReturnRecord, InlineObjectParam
- the generated modules in `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean` (facade) and `Examples/`
- `fixtures/apps/*.ts` sources of those modules

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for SimplifyPolicy, VisibleFields, VoidAndReturnRecord, InlineObjectParam (filling the stubs; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11f.md`: legacy theorem → new theorem | restated (how) | obsolete (why, witness)

## Instructions

1. Restate each theorem over the new types. Typical changes: the function result is `JsResult` (state `run = some (.ok v)` or a triple via the facade); numbers are `JsNum` (add `isSafeInt` preconditions where the legacy Nat hid them); strings are `JsString`.
2. Record obsolete theorems honestly, with the witness input and the TS vs legacy-model outputs.

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [ ] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [ ] every theorem of SimplifyPolicy, VisibleFields, VoidAndReturnRecord, InlineObjectParam is listed in the report file
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't weaken a theorem into triviality to make it pass (e.g. adding an unsatisfiable precondition). The reviewer checks that preconditions are satisfiable (give a witness).
- Use only the facade. A proof that needs raw `mvcgen` means the facade is missing a lemma: add it to `TsLean.Spec` in the same change and note it.

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29 · omp-proof-A · in-progress → review
- Did: `proof/TsLeanProofs/{SimplifyPolicy,VisibleFields,VoidAndReturnRecord,InlineObjectParam}.lean` over the emitted corpus (no facade change): all 19 legacy theorems restated and proved (legacy equations become `= pure v`, D1), 70 theorem declarations in total. SimplifyPolicy: per-tag unfolding equations, flatten laws, `simplify_total` (never faults, terminates on every Lean value), effect/combining preservation, negative witnesses (different strategy and `AnyOf` child are not absorbed), the five legacy statements. VisibleFields: the legacy WITHDRAWN general symmetry `unionFields_comm` is now proved, under one named satisfiable hypothesis `SortSpec` for the remaining opaque `ext_es_Array_prototype_sort_c2bfd8c6` (`sortSpec_model` proves it satisfiable; the order transitivity it needs is proved in the file); EV-11 witness (`"😀" < "～"`). VoidAndReturnRecord, InlineObjectParam: no hypothesis. Follow-up T-P2-29 filed (`Array#sort` to the facade, removes `SortSpec`).
- Acceptance: `lake build TsLeanProofs` exit 0; `node scripts/check-lean-axioms.mjs TsLeanProofs` -> 32 files, 512 declarations, clean; `#print axioms` of all 70 theorems of the four files: propext/Classical.choice/Quot.sound only; `pnpm check` exit 0 (3m42s wall, load average 12-14 from unrelated processes, no timeout failures); `node scripts/check-plan.mjs` -> 193 tasks valid. Node cross-checks: `[...new Set([...a,...b])].sort()` witnesses and the six `simplify` witnesses run against `fixtures/apps/simplify-policy.ts` with `node --experimental-strip-types`.
- Evidence: `.plan/reports/P2-proof-port/T-P2-11f.md`.
- Status changes: none in the manifest (no corpus change). New task T-P2-29 (todo; TRACKER row to be generated on main).
- Open: T-P2-29.
