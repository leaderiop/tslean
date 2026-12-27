---
id: T-P6-305
title: "Two unions with different tag fields whose variants are otherwise equal end the extraction: `record slot k not found`"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-27
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/two-tag-fields.test.ts"
  - "packages/translate/test/member-of-an-undeclared-union.test.ts"
  - "packages/translate/test/fixtures/member-of-an-undeclared-union/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-305 — two unions with different tag fields that share their variant records

> **Filed 2026-12-26 by wf191-impl-T-P6-295**, found while writing the fixture of T-P6-295 (that task changes no file of the front end or of `packages/tsir`).

## Goal
A module that has two unions discriminated by different fields, with variants that are equal without the tag, is extracted.

## Why
```ts
export function makeTagged(n: number): { readonly k: "a"; readonly n: number } | { readonly k: "b" } {
  return n > 1 ? { k: "a", n } : { k: "b" }
}
export function byKindOf(v: { readonly t: { readonly kind: "a"; readonly n: number } | { readonly kind: "b" } }): number {
  return v.t.kind === "a" ? v.t.n : -2
}
```

`extractTypeValid` throws `ts-lean internal error: record slot k not found in {"k":"ref","decl":"…#RecordA-c0673b76f27a"}` (`Enumeration.slotOf`, `packages/tsir/src/flows.ts`). A variant record holds no tag field, so both unions have the record `RecordA-c0673b76f27a`. `programFlowContext` keeps ONE tag field per record (`tags.set(variant.record, decl.tagField)`): the last union wins, and the tag of the other one is looked up as a field. The exception takes the whole program with it.

The same cause gives a **false result** (obj-O5, 2026-12-27): the record says no tag, so the tags `"a"` and `"A"` of one union share a record too. After a union of `"a"` and `"A"`, `const g = (v: A): boolean => v.k === "A"` with `type A = { k: "A"; n: number }` is emitted as `"a" == "A"`: `false` in Lean and `true` in Node for every `v`. Hence `critical-path` and the edge of T-P6-316.

## Read first
- `packages/tsir/src/flows.ts`: `variantTag`, `slotOf`, `programFlowContext`
- `packages/front/src/types/context.ts`: `variantTagFields`, which keeps every tag field of a record

## Instructions
1. Red first: the program above, both orders of the declarations, named unions, and the two unions in two modules.
2. Keep the set of the tag fields of a record. A name that is a tag of one union and a field of the record stays a field of it.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/two-tag-fields.test.ts` → exit 0, red before the fix
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The Lean types of the two unions: they are two shapes already (T-P6-295).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T02:50Z · obj-O1-277 · plan amendment (PROTOCOL §6.3)
- `touches` −= `packages/front/src/types/naming.ts` for now, by a decision of the orchestrator: T-P6-277 goes first and this task rebases over it. `obj-O5` goes on in its own worktree and adds the files back as shared after the claim of T-P6-277.

### 2026-12-27T04:10Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- One branch, `tsl/O5-one-type-of-a-union`, and one handoff, in T-P6-279, for T-P6-279, T-P6-305, T-P6-349, T-P6-398 and T-P6-341 (decision of the orchestrator after the review of slice 1).
- `types/naming.ts` is held by T-P6-279 again.

### 2026-12-27T02:05Z · obj-O5 · claimed → review
Slice 1 of O5: the handoff is in T-P6-279. The record holds which tag it says, so `packages/tsir/src/flows.ts` did not have to change.

### 2026-12-27T02:36Z · obj-O5-rev-1 · review → in-progress
Changes requested: the findings are in T-P6-279.

### 2026-12-27T14:09Z · obj-O5 · in-progress → review
The handoff is in T-P6-279: one branch, `tsl/O5-one-type-of-a-union`, and one entry for the five tasks, with the results of this task's commands. The program in *Why* is the one the reviewer asked for: the false result needs a parameter.

### 2026-12-27T17:28Z · obj-O5-rev-1 · review → done (approved)
The review and the gate of the slice are in T-P6-279.
