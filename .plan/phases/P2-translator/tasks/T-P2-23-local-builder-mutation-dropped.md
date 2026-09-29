---
id: T-P2-23
title: "Emitted local Map/Array builders drop receiver mutation (group-by-head returns the empty map): thread it or refuse, then re-port the grouping theorems"
phase: P2
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P2-11k, T-P0-23]
human_gate: null
touches:
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "packages/front/src/lower/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/GroupByHead.lean"
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - ".plan/reports/P2-proof-port/T-P2-23.md"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P2-23 — Receiver-mutating `Map#set` / `Array#push` on a local builder are dropped by the emission

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11k](T-P2-11k-proof-port-k.md) (the witness), [T-P0-23](../../P0-front-end/tasks/T-P0-23-extcall-receiver.md) (receiver passed to externals)

## Goal

`lean/TsLeanCorpus/Apps/GroupByHead.lean#groupByHead` is silently wrong: `const groups = new Map(); for (...) groups.set(head, [rest])` is emitted as `let groups := JsMap.empty` and `let _ ← ext_es_Map_prototype_set groups head [rest]`, the result bound to `_` and dropped, and the loop state is `Unit`. Every normal completion returns `JsMap.empty`; the TypeScript program returns `Map {a => [[x],[z]], b => [[y]]}` (T-P2-11k: `groupByHead_ok_empty`, `groupByHead_witness_diverges`, `legacy_groupByHead_mem_false`, all proved). The same holds for `existing.push(rest)` (the `else` branch: the pushed array is never observed). Make the emission mean what the TypeScript means, or refuse it.

## Second instance

`lean/TsLeanCorpus/Apps/FieldPathProject.lean#groupByHead` is the same code and has the same defect (T-P2-11m proved `TsLeanProofs.FieldPathProject.groupByHead_ok_empty`, `groupByHead_eq_empty`, `groupByHead_mem_false`); the fix and the re-port cover both, and `proof/TsLeanProofs/FieldPathProject.lean` is in this task's `touches`. T-P2-28 (`project`) must not claim a projection result before this task.

## Why

T-P0-23 (open item 2) and T-P3-02 record that receiver-mutating calls are not modelled as deep mutation of the receiver's root local. T-P3-08 will refuse the loop form (E306); until it lands, the golden and the corpus contain a function whose proofs would be about a different program (TSL-S2 class, the exact failure the proof port exists to find).

## Deliverables

- either (a) the translator threads a receiver-mutating `Map#set` / `Array#push` on a LOCAL builder as a rebinding (`groups := groups.set k v` through `JsMap.setM`, `existing := existing ++ [x]` written back into the map), with `mut` loop state, or (b) the module's declaration is refused with a registered code (decision per ADR-EL-012 and T-P3-08; record which);
- regenerated goldens/corpus, negative or positive translator test that would fail on the current emission;
- if (a): re-port the six legacy grouping theorems of `proof/Proof/GroupByHead.lean` (`mem_mapUpsertAppend_self/mono`, `groupByFirstGo_mono/mem`, `groupByFirst_mem`, `groupByHead_mem`, `groupByHead_witness`) over the new emission in `proof/TsLeanProofs/GroupByHead.lean`, replacing the divergence witnesses; if (b): remove the T-P2-11k witnesses and list the declaration as refused in the report.

## Acceptance criteria

- [ ] the golden emission of `group-by-head#groupByHead` no longer returns `JsMap.empty` for a non-empty input (a Lean `#guard` or theorem, Node-derived expected value), or is refused
- [ ] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0

## Pitfalls

- Do not special-case `group-by-head`; the same drop happens for every receiver-mutating call on a local (`out.push(x)` in a builder loop).
- A builder that ESCAPES or is aliased stays refused (T-P3 ownership rules).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
