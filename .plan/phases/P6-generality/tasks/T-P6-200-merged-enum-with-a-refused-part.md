---
id: T-P6-200
title: "A string enum declared in two parts, one of which holds `1e999`, is extracted at its uses with the values of the other part alone"
phase: P6
lane: front
status: in-progress
owner: wf169-impl-T-P6-200
claimed_at: 2026-12-25T08:23:47Z
size: S
priority: normal
depends_on: [T-P6-194]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/test/merged-enum-refused-part.test.ts"
  - "packages/front/test/fixtures/merged-enum-refused-part/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-200 — a merged enum with a refused part is refused as a whole

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf168-impl-T-P6-194`: found while fixing the merged enums of T-P6-194; `main` behaves the same.

## Goal
An enum of which one part cannot be collected is refused at every use, as the same enum written in one part is, and no declaration with the values of the other parts stays in the module.

## Why
Measured on the branch of T-P6-194:

```ts
export enum Inf { A = "a" }
export enum Inf { B = 1e999 }
export function i(x: Inf): boolean { return x === "a" }
```

The row of `Inf` is refused `TSL-E218`, but `i` is `extracted` and `members` is `["a"]`: `Inf.B` is a value of the type that the declaration does not hold. The one-part `enum Inf { A = "a", B = 1e999 }` refuses the use `TSL-E218`. The part that panics is set aside before pass 1, so the other part alone registers the name.

Milder, with no use admitted: for `enum Late { A = "a" }` and `enum Late { B = 1 }`, in either order, every use is refused `TSL-E114`, yet the module keeps a declaration `Late` with `members: ["a"]`.

**Parts in two files** (added 2026-12-25 by `wf168-rev-T-P6-194`, measured on the same branch; `main` collects per file too). `collectTypeDecls` runs once per file, so an enum whose parts are in two files (two script files; an `enum` in a `declare module` block) is collected from the part of the file alone:

```ts
// g1.ts, a script (`moduleDetection: "legacy"`, no import or export)
enum Glob { A = "g1" }
enum Num { A = "a" }
function inG1(g: Glob): boolean { return g === "g1" }
function num(x: Num): boolean { return x === "a" }
// g2.ts, a script too
enum Glob { B = "g2" }
enum Num { B = 1 }
```

In `g1.ts`, `members` of `Glob` is `["g1"]`, though `"g2"` is a value of it, and `num` is `extracted` with `Num` as `["a"]`, though `1` is a value of it. An interface in two files already gives one record of both parts' fields, in each file.

## Read first
- `asideKeys`, `asideInterfaces` (an interface part set aside refuses its class, T-P6-102), `refuseUnreadableDeclaration` and passes 1 and 3 of `collectTypeDecls` in `packages/front/src/types/collect.ts`

## Instructions
1. Record both cases red, each in both orders of the parts.
2. A part set aside refuses the name for every part, with the refusal its one-part form gives at a use. A part refused `TSL-E114` leaves no declaration under the id.
3. An enum with a part in another file holds the values of every part, or is refused at its uses; the parts of the other file count as those of the same file do, for a number and for `1e999` too.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/merged-enum-refused-part.test.ts packages/front/test/string-enum-values.test.ts packages/front/test/numeric-literal-range.test.ts` → exit 0
- [ ] the `--check` of the goldens, corpus and loop generators → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- An enum member as an expression (`Inf.A`, `TSL-E213`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
