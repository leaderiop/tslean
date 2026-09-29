---
id: T-P2-11f
title: "Proof port: SimplifyPolicy, VisibleFields, VoidAndReturnRecord, InlineObjectParam"
phase: P2
lane: translate
status: done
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

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** normal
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

- [x] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [x] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [x] every theorem of SimplifyPolicy, VisibleFields, VoidAndReturnRecord, InlineObjectParam is listed in the report file
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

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

### 2026-09-29 · omp-reviewer · review → done (decision recorded)
- Statement-level review against the emitted `lean/TsLeanCorpus/Apps/{SimplifyPolicy,VisibleFields,VoidAndReturnRecord,InlineObjectParam}.lean`: theorems are over the emitted `simplify`/`flatten*`/`unionFields`/`fieldsKey`/`makeStamp`/`stampLabel` (the proof-local `flattenOneAllOfSpec`/`collapse`/`Pw` are only intermediate specs, each tied to the emitted function by an equation theorem; the legacy-named theorems mention only emitted definitions). Legacy counts 5+6+4+4 = 19 confirmed; theorem declarations 31+25+7+7 = 70 as reported. No `sorry/admit/native_decide/axiom/implemented_by/set_option` in the diff.
- `SortSpec` examined: `∀ xs, ∃ ys, ext_es_Array_prototype_sort xs = pure ys ∧ ys.Perm xs ∧ ys.Pairwise (·.le ·)` at fault type `TslValue`. It is consistent for every list including duplicates (Perm of the INPUT, and the emitted call only feeds it the Nodup dedup; `JsString.le` is a total preorder, transitivity proved as `le_trans'`), and an interpretation exists for the polymorphic-in-ε opaque (`fun xs => pure (mergeSort xs)`; `sortSpec_model` proves Perm and Pairwise for every list). `JsString.le` is the UTF-16 code-unit order, the order of JS `sort()` on strings. Not contradictory, not vacuous.
- Independent Node re-verification (fixtures/apps, Node 22.22.0): `unionFields(["b","a"],["c","a"])` = `[a,b,c]`; `unionFields(["～"],["😀"])` and swapped both `[😀,～]` (UTF-16 order, EV-11); `unionFields(undefined,["a"])` = `undefined`; `simplify` singleton `AllOf` collapses, same-strategy nested `AllOf` flattens, different-strategy nested `AllOf` kept, a two-child `AnyOf` under `AllOf` kept (a SINGLETON `AnyOf` collapses first, as `simplify_anyof_singleton` says), empty `AllOf` stays; `stampLabel({label:""})` = `""` (`??`, not `||`), `stampLabel()` = `unlabeled`, `makeStamp({id:"i",count:NaN})` = `i`. `manifest.json` has no `refused` entry for the four modules.
- Decision: `done`. `SortSpec` stays a named, satisfiable hypothesis (listed in the report) until T-P2-29 interprets `Array#sort`; it is not a blocked theorem, so T-P2-29 does not gate T-P2-EXIT (recorded: the P2 exit report must list `SortSpec` among assumptions).
- Gates after rebase on main 1d2c64d: `lake build TsLeanProofs` ok; `check-lean-axioms TsLeanProofs` 32 files, 561 declarations clean (includes the 11d additions); `check-plan` 195 valid; `pnpm check` on this branch: not re-run (proof-only diff over a Lean tree identical to the 11d-verified main; run on the 11d, 11j and final trees).
