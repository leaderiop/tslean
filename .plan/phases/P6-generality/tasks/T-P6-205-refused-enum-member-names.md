---
id: T-P6-205
title: "A refused enum also refuses the bare names of its members: a one-member enum `L { A = \"l\" }` beside it is refused TSL-E114"
phase: P6
lane: front
status: in-progress
owner: wf180-impl-T-P6-205
claimed_at: 2026-12-25T16:16Z
size: S
priority: normal
depends_on: [T-P6-200]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/refused-enum-member-names.test.ts"
  - "packages/front/test/fixtures/refused-enum-member-names/**"
  - "fixtures/README.md"
  - "stryker.config.skip.json"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-205 — the bare member names of a refused enum

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by the orchestrator, from the review of T-P6-200 (findings 1 and 2 of its handoff log, no task filed). Older than T-P6-200. Finding 1 only refuses too much.

## Goal
Whether a use of an enum is refused depends on the enum declaration it refers to, never on a name another enum happens to share.

## Why
`collectTypeDecls` registers the bare member names of a refused enum as refused, so an unrelated enum meets them:

```ts
export enum N { A = 1 }              // refused TSL-E114, as it must be
export enum L { A = "l" }            // one member: the checker calls its type by the member
export function f(x: L): boolean { return x === "l" }  // refused TSL-E114, though L is a string enum
```

The mirror case, seen by injection of a contained panic only: the member of a part in another file, `GP.B | "z"`, is extracted as its two literals where a part of the same file gives `TSL-E114`. The values are right, and the verdict depends on the file.

## Read first
- Pass 3 of `collectTypeDecls` (`memberNames`, `enumParts`) in `packages/front/src/types/collect.ts`, and the place in `packages/front/src/types/map-type.ts` that reads the refused names (T-P6-186, T-P6-194, T-P6-200, T-CHK-26)

## Instructions
1. Record both cases red.
2. Decide by the declaration: go from the enum or member type to its symbol, and from that to its enum. Then delete the registration of bare names, rather than adding an exception for the names that collide. If a contained panic makes the symbol unreadable, record why and keep the refusal for that case alone.
3. Look for every other name-keyed refusal in `collect.ts` that an unrelated declaration can meet (a namespace, a shadowed name, an import under another name), and cover it here when the cause is the same.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/refused-enum-member-names.test.ts packages/front/test/merged-enum-refused-part.test.ts packages/front/test/string-enum-values.test.ts` → exit 0, the first one red before the fix
- [ ] Every enum refused before for its own values is refused still, with the same code
- [ ] The goldens and corpus checks exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Support for number enums.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
