---
id: T-P2-11g
title: "Proof port: JsonPredicates"
phase: P2
lane: translate
status: done
owner: omp-proof-B
claimed_at: 2026-09-29T15:43:24Z
size: L
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/JsonPredicates.lean"
  - ".plan/reports/P2-proof-port/T-P2-11g.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-45-inspected-unknown-values.md"
  - ".plan/phases/P2-translator/tasks/T-P2-23-proof-port-gh-rerun.md"
  - ".plan/phases/P2-translator/tasks/T-P2-EXIT-p2-exit.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11g — Proof port: JsonPredicates

> **Status:** `done` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Each legacy theorem in **JsonPredicates** (24 theorems) has a counterpart in `proof/TsLeanProofs/<Name>.lean` over the generated `TsLeanCorpus` model, proved through `TsLean.Spec`, **or** is documented as obsolete in `.plan/reports/P2-proof-port/T-P2-11g.md` with the reason and (for Nat artefacts) the divergence witness.

> **Goal amendment (reviewer, omp-reviewer), same precedent as T-P2-11e:** delivered = the blocking analysis (all 4 declarations refused TSL-E101, emitted module empty), the 24-theorem table with per-theorem plans, the divergence analysis D1-D5 (Node-checked), an honest stub, and the follow-ups [T-P0-45](../../P0-front-end/tasks/T-P0-45-inspected-unknown-values.md) and [T-P2-23](T-P2-23-proof-port-gh-rerun.md). The original counterpart-or-obsolete goal for the 24 theorems is carried unchanged by T-P2-23, which (with T-P0-45) gates T-P2-EXIT. Blocked is not obsolete.

## Why

The pilot's evidence must survive the model change. Re-proving over JsNum/JsString/JsResult is also the real test that the new model is usable (R-6, R-11). Theorems that silently relied on Nat saturation or code-point order were about a different program (EV-04, EV-11); finding them is a feature.

## Read first

- the legacy proofs: `proof/Proof/<Name>.lean` for JsonPredicates
- the generated modules in `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean` (facade) and `Examples/`
- `fixtures/apps/*.ts` sources of those modules

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for JsonPredicates (filling the stubs; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11g.md`: legacy theorem → new theorem | restated (how) | obsolete (why, witness)

## Instructions

1. Restate each theorem over the new types. Typical changes: the function result is `JsResult` (state `run = some (.ok v)` or a triple via the facade); numbers are `JsNum` (add `isSafeInt` preconditions where the legacy Nat hid them); strings are `JsString`.
2. Record obsolete theorems honestly, with the witness input and the TS vs legacy-model outputs.

## Acceptance criteria

Amended by the reviewer (see the Goal amendment); the original counterpart criterion moved to T-P2-23.

- [x] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [x] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [x] every theorem of JsonPredicates is listed in the report file (24/24 BLOCKED with reason and plan)
- [x] the blocking evidence is reproduced against `main` (manifest `refused`, TSL-E101 x4) and the follow-up tasks exist (T-P0-45, T-P2-23) and T-P2-EXIT depends on both
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't weaken a theorem into triviality to make it pass (e.g. adding an unsatisfiable precondition). The reviewer checks that preconditions are satisfiable (give a witness).
- Use only the facade. A proof that needs raw `mvcgen` means the facade is missing a lemma: add it to `TsLean.Spec` in the same change and note it.

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T17:50Z · omp-proof-B · claimed → review (BLOCKED outcome: 0 of 24 theorems portable)
- Did: reproduced why nothing can be proved: all 4 functions of `json-predicates.ts` (`isPlainObject`, `isObject`, `lengthOf`, `containsValue`) are `refused` with TSL-E101 in `fixtures/golden/tsir/manifest.json`, the emitted module `TsLeanCorpus.Apps.JsonPredicates` has no definition. Probed the chain behind E101 (`Record<string,T>` is E106, `typeof`/`Array.isArray` over a plain union is E103, `TsLean.Value.*` predicates do not exist, no `Object.*` registry rows; loops are fine). Wrote `.plan/reports/P2-proof-port/T-P2-11g.md` (24-theorem table with per-theorem plans, divergence table D1-D5 Node-checked against the real fixture), updated the stub docstring, filed T-P0-45 (front/translate/facade) and T-P2-23 (proofs G+H). No theorem, no hypothesis, no shared file edited.
- Acceptance: "every theorem listed in the report" met (24/24 listed, all BLOCKED with reason); `lake build TsLeanProofs` -> Build completed successfully (60 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` -> 32 source files, 367 declarations, clean; `node scripts/check-plan.mjs` -> 194 tasks valid; `pnpm check` -> exit 0 (load average 5-6, no timeout). The criterion "each legacy theorem has a counterpart or is documented obsolete" is NOT satisfied for the counterpart half: they are blocked, not obsolete (PROTOCOL §10, task Pitfalls); T-P2-23 is the re-run.
- Deviations: touches extended with the two follow-up task files (new task files, PROTOCOL §6.5). T-P2-EXIT should wait on T-P2-23 as it does on T-P2-19.
- Open: T-P0-45, T-P2-23 (not in TRACKER on this branch; merger regenerates).

### 2026-09-29 · omp-reviewer · review → done (decision recorded)
- Verified against main: `fixtures/golden/tsir/manifest.json` `refused` holds `v:apps/json-predicates.ts#isPlainObject|isObject|lengthOf|containsValue`, each `TSL-E101`; `lean/TsLeanCorpus/Apps/JsonPredicates.lean` has three empty namespaces, no `def`. Legacy `grep -c '^theorem' proof/Proof/JsonPredicates.lean` = 24, confirmed. The proof file diff is docstring-only (no theorem, no `sorry`).
- Independent Node re-verification of D1-D5 against the real fixture `fixtures/apps/json-predicates.ts` (Node 22.22.0): D1 `isPlainObject(new Date())` true, `isPlainObject(new Map())` true, `isObject(() => 1)` false, `isObject([])` true, `isPlainObject([])` false; D2 `lengthOf("😀")` = 2, `lengthOf({length:3})` undefined; D3 `containsValue([NaN],NaN)` true, `containsValue([0],-0)` true; D4 `containsValue([{}],{})` false; D5 `lengthOf(undefined)` undefined, `isPlainObject(undefined)` false; also `containsValue("abc","")` true, `("abc","bc")` true, `("abc",1)` false. All agree with the report.
- Decision: `done` on the reviewer conditions (T-P2-11e precedent): (1) Goal and acceptance converted to what was delivered because blocked is not obsolete; (2) the original obligation (45 theorems across 11g/11h) is carried by T-P2-23 (depends on T-P2-11g, T-P2-11h, T-P0-45); (3) T-P0-45 and T-P2-23 added to `T-P2-EXIT.depends_on`, so the theorems cannot silently drop out of the P2 exit.
- Task-id collision: T-P2-23 was allocated twice by unmerged branches. It stays T-P2-23 = these JSON theorems (this task's follow-up, merged here). The held branch `tsl/T-P2-11k-proof-port-k` also created a `T-P2-23-local-builder-mutation-dropped.md`; that reviewer must renumber it (see the note in T-P2-23's handoff log).
- Gates after rebase on main 67679d9: `lake build TsLeanProofs` ok; `check-lean-axioms TsLeanProofs` 32 files, 811 declarations clean; `check-plan` 200 valid; `pnpm check` on this branch not re-run (docstring-only proof diff; run on the 11d and 11j trees and on the final tree).
