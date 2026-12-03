---
id: T-P2-81
title: "An optional-chain read of a union's tag (`u?._tag === \"Ok\"`, `u?.success === true` on `U | undefined`) is emitted as a projection on the `Option` that does not elaborate"
phase: P2
lane: translate
status: in-progress
owner: wf37-impl-T-P2-81
claimed_at: 2026-12-03T00:49:48Z
size: S
priority: normal
depends_on: [T-P6-14]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/optional-chain-tag.test.ts"
  - "packages/translate/test/fixtures/optional-chain-tag/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-81 — The tag of an optional union through `?.`

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** the T-P6-14 review (wf33-rev-T-P6-14, 2026-12-02), reproduced on `main` 5c61a995 by wf33-impl-T-P6-14.

## Goal

`u?.<tag>` on a value of type `U | undefined` (`U` a discriminated union) is the option of the union's tag (`Option.map tsTag`), so comparisons of it with a tag literal elaborate and agree with Node.

## Why

On `main` 5c61a995:

```ts
export type R = { _tag: "Ok"; data: number } | { _tag: "Err"; error: string }
export function pb(u: R | undefined): number {
  return u?._tag === "Ok" ? 1 : 0
}
```

is extracted, and Lean rejects the emission: "Invalid field `_tag`: The environment does not contain `Option._tag` … `u` of type `Option Union_R`". In `packages/translate/src/expr.ts` the `field` case reads the tag through `tsTag` only when `!expr.optionalChain`; the optional-chain spelling falls through to a plain projection. With T-P6-14, `u?.success === true` on a boolean-tagged union fails the same way. Loud, never silent.

## Read first

- `packages/translate/src/expr.ts`, the `field` case: the tag read (`tagged`, `narrowedTag`), the TSL-E500 guard for an option of a union, and how other optional-chain member reads are emitted (`Option.map`).

## Deliverables

- the optional-chain tag read emitted as the option of the tag; `===`/`!==` with a literal on it as JavaScript has it (`undefined === "Ok"` is false)
- a test with rows against Node in real Lean: string and boolean tags, `undefined` and each variant

## Instructions

1. Test first: red on `main`.
2. Emit it; keep the corpus byte-identical (`gen-corpus-lean --check`).

## Acceptance criteria

- [ ] `pnpm vitest run packages/translate/test/optional-chain-tag.test.ts` → exit 0 (rows agree with Node in real Lean)
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Narrowing after `u?._tag === "Ok"` also narrows `u` to the variant (not `undefined`): the narrowed reads then go through the option and the variant (`narrow` already handles `Option U` read at a variant of `U`).

## Out of scope

- A property path (T-P2-80); a narrowed member resolved to another union's variant record (T-P2-82).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · wf33-impl-T-P6-14 · created
- Reported by the T-P6-14 reviewer as pre-existing defect (b); reproduced on a detached worktree of `main` 5c61a995 with the probe above (`lean` exit 1, the error quoted).
