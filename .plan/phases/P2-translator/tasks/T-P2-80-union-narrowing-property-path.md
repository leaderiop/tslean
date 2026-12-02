---
id: T-P2-80
title: "A union value reached through a property path and narrowed there (`o.inner._tag === \"Ok\" ? o.inner.data : …`) is emitted as a projection on the union that does not elaborate"
phase: P2
lane: translate
status: in-progress
owner: wf37-impl-T-P2-80
claimed_at: 2026-12-02T23:01:45Z
size: S
priority: normal
depends_on: [T-P6-14]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/union-narrowing-paths.test.ts"
  - "packages/translate/test/fixtures/union-narrowing-paths/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-80 — Narrowing a union reached through a property path

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** the T-P6-14 review (wf33-rev-T-P6-14, 2026-12-02), reproduced on `main` 5c61a995 by wf33-impl-T-P6-14.

## Goal

A field read on a union value that the checker narrowed through a property path (not a local) is emitted through the union's `tsAs_<tag>` projection, as a narrowed local already is, so the module elaborates and agrees with Node.

## Why

On `main` 5c61a995 (typescript@7.0.2, Lean 4.34.0):

```ts
export type R = { _tag: "Ok"; data: number } | { _tag: "Err"; error: string }
export interface O { inner: R; z: number }
export function pa(o: O): number {
  return o.inner._tag === "Ok" ? o.inner.data : o.z
}
```

is extracted, and the translator emits `o.inner.data`, which Lean rejects: "Invalid field `data`: The environment does not contain `…Union_R.data` … `o.inner` of type `Union_R`". The narrowing of a LOCAL is applied in `narrow` (`packages/translate/src/expr.ts`, a union local read at a variant binds `tsAs_<tag> … getDM`); a `field` whose object is itself a field read typed at the variant is not narrowed. Loud (the module does not elaborate), never a silent wrong value. The same holds for a boolean tag (`o.inner.success ? o.inner.data : …`, T-P6-14).

## Read first

- `packages/translate/src/expr.ts`: `narrow`, and the `field` case (the tag read, the TSL-E500 guard of T-P6-14, the optional-member unwrap).

## Deliverables

- the `field` emission: an object expression whose recorded type is a variant record of the union its declared type is, read through `tsAs_<tag> … getDM (failModel unsupported)` (a wrong narrowing is a model failure, never a wrong value)
- a test with rows against Node in the real Lean compiler, string and boolean tags, one and two levels of path

## Instructions

1. Test first: red on `main` (the module above fails to elaborate).
2. Narrow the path read; keep the corpus byte-identical (`gen-corpus-lean --check`), or list and justify the corpus files (§8 R1).

## Acceptance criteria

- [ ] the probe above and a boolean-tag twin agree with Node in real Lean — `pnpm vitest run packages/translate/test/union-narrowing-paths.test.ts` → exit 0
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or the regenerated corpus is justified
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The front records the narrowed type on the `field` node of `o.inner`, not on a local: the declared type is the record field's.

## Out of scope

- The optional-chain tag read (T-P2-81) and a narrowed member resolved to another union's variant record (T-P2-82).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · wf33-impl-T-P6-14 · created
- Reported by the T-P6-14 reviewer as pre-existing defect (a); reproduced on a detached worktree of `main` 5c61a995 with the probe above (`lean` exit 1, the error quoted).
