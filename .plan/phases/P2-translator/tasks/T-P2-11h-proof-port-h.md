---
id: T-P2-11h
title: "Proof port: JsonGetByPath, JsonDepthGuard, IterativeJsonDepthGuard"
phase: P2
lane: translate
status: done
owner: omp-proof-B
claimed_at: 2026-09-29T15:51:18Z
size: M
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/JsonGetByPath.lean"
  - "proof/TsLeanProofs/JsonDepthGuard.lean"
  - "proof/TsLeanProofs/IterativeJsonDepthGuard.lean"
  - ".plan/reports/P2-proof-port/T-P2-11h.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11h — Proof port: JsonGetByPath, JsonDepthGuard, IterativeJsonDepthGuard

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Each legacy theorem in **JsonGetByPath, JsonDepthGuard, IterativeJsonDepthGuard** (21 theorems) has a counterpart in `proof/TsLeanProofs/<Name>.lean` over the generated `TsLeanCorpus` model, proved through `TsLean.Spec`, **or** is documented as obsolete in `.plan/reports/P2-proof-port/T-P2-11h.md` with the reason and (for Nat artefacts) the divergence witness.

> **Goal amendment (reviewer, omp-reviewer), same precedent as T-P2-11e and T-P2-11g:** delivered = the blocking analysis (all 7 declarations refused TSL-E101, three emitted modules empty), the 21-theorem table with per-theorem plans (2 of the 7 IterativeJsonDepthGuard theorems are obsolete as stated: the function is absent from the TS program), divergences G1-G3 and J1-J5 (Node-checked), honest stubs. The original counterpart-or-obsolete goal for the 21 theorems is carried unchanged by [T-P2-23](T-P2-23-proof-port-gh-rerun.md) (depends on T-P2-11g, T-P2-11h, T-P0-45), which gates T-P2-EXIT together with T-P0-45. Blocked is not obsolete.

## Why

The pilot's evidence must survive the model change. Re-proving over JsNum/JsString/JsResult is also the real test that the new model is usable (R-6, R-11). Theorems that silently relied on Nat saturation or code-point order were about a different program (EV-04, EV-11); finding them is a feature.

## Read first

- the legacy proofs: `proof/Proof/<Name>.lean` for JsonGetByPath, JsonDepthGuard, IterativeJsonDepthGuard
- the generated modules in `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean` (facade) and `Examples/`
- `fixtures/apps/*.ts` sources of those modules

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for JsonGetByPath, JsonDepthGuard, IterativeJsonDepthGuard (filling the stubs; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11h.md`: legacy theorem → new theorem | restated (how) | obsolete (why, witness)

## Instructions

1. Restate each theorem over the new types. Typical changes: the function result is `JsResult` (state `run = some (.ok v)` or a triple via the facade); numbers are `JsNum` (add `isSafeInt` preconditions where the legacy Nat hid them); strings are `JsString`.
2. Where a legacy function was a *resynthesized* loop (IterativeJsonDepthGuard, IterativeRoleNames), the new model is the **actual loop** (`for`/`partial_fixpoint`). Prove it with the T-P1-10 pattern (termination + invariant).
3. Record obsolete theorems honestly, with the witness input and the TS vs legacy-model outputs.

## Acceptance criteria

Amended by the reviewer (see the Goal amendment); the original counterpart criterion moved to T-P2-23.

- [x] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [x] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [x] every theorem of JsonGetByPath, JsonDepthGuard, IterativeJsonDepthGuard is listed in the report file (21/21 BLOCKED with reason and plan)
- [x] the blocking evidence is reproduced against `main` (manifest `refused`, TSL-E101 x7) and the follow-ups exist (T-P0-45, T-P2-23, merged with T-P2-11g) and T-P2-EXIT depends on both
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't weaken a theorem into triviality to make it pass (e.g. adding an unsatisfiable precondition). The reviewer checks that preconditions are satisfiable (give a witness).
- Use only the facade. A proof that needs raw `mvcgen` means the facade is missing a lemma: add it to `TsLean.Spec` in the same change and note it.

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T18:10Z · omp-proof-B · claimed → review (BLOCKED outcome: 0 of 21 theorems portable)
- Did: reproduced why nothing can be proved: all 7 functions of `json-get-by-path.ts`, `json-depth-guard.ts` and `iterative-json-depth-guard.ts` are `refused` with TSL-E101 in `fixtures/golden/tsir/manifest.json`; the three emitted corpus modules have no definition. Root cause and probe table are shared with T-P2-11g (`unknown` E101; `Record<string,T>` E106; `typeof` over a plain union E103; no `TsLean.Value.*` predicates; no `Object.*` registry rows). Wrote `.plan/reports/P2-proof-port/T-P2-11h.md` (21-theorem table with per-theorem plans; divergences G1-G3 and J1-J5, Node-checked against the real fixtures: negative/NaN depth budget, sparse arrays, `undefined`-valued keys, cyclic and deep inputs, and the fact that `exceedsJsonDepthRec` does not exist in the iterative module), updated the three stub docstrings. The follow-ups T-P0-45 and T-P2-23 were filed by T-P2-11g (branch `tsl/T-P2-11g-proof-port-g`, merge it first; T-P2-23 already depends on this task). No theorem, no hypothesis, no shared file edited.
- Acceptance: "every theorem listed in the report" met (21/21 listed, all BLOCKED with reason); gate results recorded below. The "counterpart or obsolete" criterion is NOT satisfied for the counterpart half: blocked, not obsolete (PROTOCOL §10); 2 of the 7 IterativeJsonDepthGuard theorems are obsolete as stated (function absent from the TS program).
- Open: T-P2-23 (re-run) after T-P0-45.
- Gates: `lake build TsLeanProofs` -> Build completed successfully (60 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` -> 32 source files, 367 declarations, clean; `node scripts/check-plan.mjs` -> 192 tasks valid (this branch is based on main, T-P0-45/T-P2-23 arrive with T-P2-11g); `pnpm check` -> exit 0 (load average 14 during the run, no timeout).

### 2026-09-29 · omp-reviewer · review → done (decision recorded)
- Verified against main: `fixtures/golden/tsir/manifest.json` `refused` holds `v:apps/json-get-by-path.ts#isPlainObject|getByPathAt|getByPath`, `v:apps/json-depth-guard.ts#exceedsJsonDepthRec|exceedsJsonDepth`, `v:apps/iterative-json-depth-guard.ts#isPlainObject|exceedsJsonDepth`, each `TSL-E101` (7); the three emitted modules have no definition. Legacy counts 6+8+7 = 21 confirmed. Proof-file diffs are docstring-only (no theorem, no `sorry`). The report's references to T-P0-45/T-P2-23 resolve: those task files merged with T-P2-11g.
- Independent Node re-verification of G/J against the real fixtures (Node 22.22.0): G1 `Object.is(getByPath({a:undefined},"a"), getByPath({},"a"))` true; G2 `getByPath({},"toString")` undefined, `getByPath({a:[7]},"a.0")` undefined, `getByPath({a:{b:3}},"a.b")` 3; G3 `getByPath(new Date(),"getTime")` undefined; J1 `exceedsJsonDepth([],-1)` true for both the recursive and the iterative fixture, NaN budget false; J2 `exceedsJsonDepth(new Array(1),0)` recursive false, iterative true; J3 finite budget on a cyclic array returns true in both, iterative with budget `Infinity` on a cyclic array does not return (`timeout 5` kills it); J4 200000-deep nested arrays with `Infinity`: recursive `RangeError`, iterative `false`; J5 the iterative module exports only `exceedsJsonDepth` (no `exceedsJsonDepthRec`). All agree with the report.
- Decision: `done` on the reviewer conditions: Goal/acceptance amended to what was delivered; the obligation is carried by T-P2-23 and T-P0-45, both in `T-P2-EXIT.depends_on` (added at the T-P2-11g merge).
- Gates after rebase on main 2310456: `lake build TsLeanProofs` ok; `check-lean-axioms TsLeanProofs` 32 files, 811 declarations clean; `check-plan` 200 valid; `pnpm check` on this branch not re-run (docstring-only proof diff; run on the 11d and 11j trees and on the final tree).
