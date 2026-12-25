---
id: T-P6-162
title: "The collection pass still looks for the union of a refused `Object.prototype` field, which no longer reaches it"
phase: P6
lane: front
status: claimed
owner: wf153-impl-T-P6-162
claimed_at: 2026-12-25T00:31Z
size: S
priority: normal
depends_on: [T-P6-147, T-P6-148]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-162 — the union anchor of the `Object.prototype` pass

> **Filed 2026-12-25 under PROTOCOL §6 step 3(c)** by `wf151-impl-T-P6-147`: instruction 2 of T-P6-147 asks to remove what its fix leaves unreached, and T-P6-148 held `collect.ts`.

## Goal
The refusal pass of T-P6-144 in `collectTypeDecls` holds only what is reached.

## Why
Since T-P6-147 `mapDiscriminatedUnion` and `mapIntersection` refuse such a field while they map, so no variant record of a union reaches the pass with one. (`mapSchemaUnionMembers` also registers variants, but its fields are never optional and never admit `undefined`.) The search of the variant's union, its label and its anchor are dead. The pass itself is still needed: interfaces, classes and the type literal of an alias do not ask while they map.

## Read first
- the pass before "Transitive refusal" in `packages/front/src/types/collect.ts`; `inheritedFieldRefusal` in `packages/front/src/types/structural.ts`

## Instructions
1. Remove `union`, and label the refusal with `decl.name`; the span stays `declarationSpan(ctx, decl.id) ?? refusal.span`. Say in the comment which records reach the pass. T-P6-147 tried this change on its branch: `object-prototype-field.test.ts` gave the same results with and without it.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/object-prototype-field.test.ts` → exit 0, unchanged
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Asking in the interface loop and in `mapAliasTargetNode` instead of in a pass.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
