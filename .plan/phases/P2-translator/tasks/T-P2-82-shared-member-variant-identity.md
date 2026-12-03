---
id: T-P2-82
title: "Two unions with a structurally identical member: a narrowed value of the second is typed at the FIRST union's variant record, so its reads are emitted as projections on the union that do not elaborate"
phase: P2
lane: front
status: in-progress
owner: wf37-impl-T-P2-82
claimed_at: 2026-12-03T05:33:52Z
size: S
priority: normal
depends_on: [T-P6-14]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/translate/test/shared-member-variants.test.ts"
  - "packages/translate/test/fixtures/shared-member-variants/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-82 — A narrowed member is the variant record of its own union

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** wf33-impl-T-P6-14 (2026-12-02) while adding the F3 fixture of T-P6-14; reproduced on `main` 5c61a995.

## Goal

A value of a union `N` narrowed to one of its members is typed at `N`'s own variant record, even when another union declared earlier has a member of the same shape, so the translator narrows it (`tsAs_<tag>`) and the module elaborates.

## Why

On `main` 5c61a995:

```ts
export type S = { _tag: "A"; data: number } | { _tag: "B"; error: string }
export function a(u: S): number { return u._tag === "A" ? u.data : -1 }
export type N = { _tag: "A"; data: number } | { _tag: "B"; error: string; note?: string }
export function b(u: N): number { return u._tag === "A" ? u.data : -1 }
```

The TSIR of `b` types the narrowed `u` at `t:…#SA`, the variant record of `S`, not `NA`. The translator's `narrow` then finds no union match (the declared union is `N`), the TSL-E500 guard sees a record, and `u.data` is emitted on `Union_N`: "Invalid field `data`: The environment does not contain `…Union_N.data`". The same holds for boolean tags (`{ success: true; data: number }` in two unions, T-P6-14). Loud, never silent. A separately declared interface of the same shape (`interface SafeTrue { success: true; value: number }`) does not trigger it; two anonymous union members do.

## Read first

- `packages/front/src/types.ts`: how a narrowed member type is mapped to a variant record (`variantRecordOf`, `objectRecordOf`), and T-P2-77 (the order of union and alias collection).

## Deliverables

- the narrowed member mapped to the variant record of the union the value is declared at (or, failing that, refused at the construct), never to another union's
- a test: the probe above, string and boolean tags, both declaration orders, rows against Node in real Lean

## Instructions

1. Test first: red on `main`.
2. Fix the identity; `gen-tsir-goldens --check` and `gen-corpus-lean --check` stay byte-identical, or list and justify the changes (§8 R1).

## Acceptance criteria

- [ ] `pnpm vitest run packages/translate/test/shared-member-variants.test.ts` → exit 0 (rows agree with Node in real Lean)
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or the regeneration is justified
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- T-P2-77 changes the same identity rule (`objectRecordOf`); whichever lands second rebases onto the other.

## Out of scope

- A property path (T-P2-80) and the optional-chain tag read (T-P2-81).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · wf33-impl-T-P6-14 · created
- Probe above on a detached worktree of `main` 5c61a995: `b` extracted, `lean` exit 1 with the error quoted; `a` elaborates.
