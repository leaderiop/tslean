---
id: T-P2-31
title: "Accept local builders: emit `push`/`unshift`/`pop`/`shift`/`splice`, `Map#set/delete/clear`, `Set#add/delete/clear` on an owned, non-escaping local as a rebinding, narrowing TSL-E313, and re-port the groupByHead theorems"
phase: P2
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P0-47, T-P3-02]
human_gate: null
touches:
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/GroupByHead.lean"
  - "proof/TsLeanProofs/FieldPathProject.lean"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P2-31 — Thread local builder mutation as a rebinding

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** T-P0-47 (the refusal this task narrows), T-P3-02 (ownership classification of locals)

## Goal

T-P0-47 refuses every declaration that calls a receiver-mutating built-in on anything but a fresh temporary (TSL-E313), because the value semantics has no in-place update. The accumulate-then-return builder (`const groups = new Map(); for (…) groups.set(k, v); return groups`, `const out = []; out.push(x); return out`) is the shape spec 007 §2/§3 admits (owned, non-escaping local moved out at the return). Emit it as a rebinding (`let mut groups := …; groups := JsMap.setM groups k v`, loop state carrying the builder), so the declaration extracts and means what the TypeScript means.

## Deliverables

- the translator threads a receiver-mutating call on an OWNED, NON-ESCAPING local (T-P3-02's classification, wired for this) as `x := f x …` with `mut` loop state and the element-of-a-map case (`existing.push(rest)` where `existing` came from `groups.get`, which aliases the stored array: needs the write-back `groups := groups.set h (existing ++ [rest])`, or stays refused);
- `TSL-E313` narrows accordingly (spec 007 §4a, spec 008 row); every remaining shape stays refused, tests for both directions, a Node-derived `#guard` for `groupByHead [[a,x],[b,y],[a,z]]`;
- the six legacy grouping theorems re-ported (`proof/Proof/GroupByHead.lean`) once `group-by-head#groupByHead` extracts, and `field-path-project#groupByHead` with them (T-P2-28 then continues);
- supersedes option (a) of T-P2-23 (unmerged branch `tsl/T-P2-11k-proof-port-k`).

## Acceptance criteria

- [ ] `groupByHead` extracts and its emitted Lean returns the grouped map (`#guard` against the Node value); a local builder that escapes or is aliased stays TSL-E313
- [ ] `pnpm check`, `lake build TsLeanCorpus TsLeanProofs`, `check-lean-axioms` (three libraries) exit 0

## Pitfalls

- Never special-case `group-by-head`; the same drop happens for every receiver-mutating call on a local.
- `existing.push(rest)` mutates an array stored in the map: the update must reach the map.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
