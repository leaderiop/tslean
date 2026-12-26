---
id: T-P6-272
title: "The alias of a union that names a member twice (`type W = U1 | U2`, both with `Y`) is refused TSL-E103, while every use of the alias is extracted"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-226, T-P6-212, T-P11-14]
human_gate: null
touches:
  - "packages/front/src/types/naming.ts"
  - "packages/front/test/repeated-union-member.test.ts"
  - "packages/front/test/fixtures/repeated-union-member/**"
  - "packages/translate/test/repeated-union-member.test.ts"
  - "packages/translate/test/fixtures/repeated-union-member/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-272 — the alias of a union that names a member twice

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by `wf180-impl-T-P6-226`, which met it in a probe. It is loud, never a wrong value, and older than T-P6-226.

## Goal
An alias of a union is mapped when the values of its type are.

## Why
```ts
export interface X { readonly k: "x" }
export interface Y { readonly k: "y" }
export interface Z { readonly k: "z"; readonly n: number }
export type Twice = X | Y | X
export type Xy = X | Y
export type Yz = Y | Z
export type Overlap = Xy | Yz
export const o = (v: Overlap): number => (v.k === "z" ? v.n : 0)
```

`Twice` and `Overlap` are refused `TSL-E103` (a tag value repeated), while `o` is extracted and its parameter is the declared union `Overlap`. `mapAliasTargetNode` reads the members of the declaring statement from its member nodes, one by one or flattened, and a member two nodes hold comes twice. The checker's union (`unionParts` of the whole type) holds it once.

## Read first
- `mapAliasTargetNode` (`UnionType` case) in `packages/front/src/types/naming.ts`; `mapUnion` in `packages/front/src/types/map-type.ts`, which pairs the members with their nodes by position (the site of each variant record)

## Instructions
1. Record the failure red: the two aliases of the example, a member repeated in parentheses, beside a nil, and a type literal written twice (two types of one shape: it stays refused).
2. Give each member once, with its first node as its site.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/repeated-union-member.test.ts packages/translate/test/repeated-union-member.test.ts` → exit 0, red before the fix: the outcomes and the TSIR declarations, and Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Two members with one tag value and other fields: no union of TSIR.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P11-14, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P11-14 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P11-14. When that is done, this task needs only a short review that its own acceptance holds.
