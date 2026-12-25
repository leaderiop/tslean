---
id: T-P6-205
title: "A refused enum also refuses the bare names of its members: a one-member enum `L { A = \"l\" }` beside it is refused TSL-E114"
phase: P6
lane: front
status: review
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
- [x] `npx vitest run packages/front/test/refused-enum-member-names.test.ts packages/front/test/merged-enum-refused-part.test.ts packages/front/test/string-enum-values.test.ts` → exit 0, the first one red before the fix
- [x] Every enum refused before for its own values is refused still, with the same code
- [x] The goldens and corpus checks exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Support for number enums.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T16:38Z · wf180-impl-T-P6-205 · in-progress → review
- Did: started from the unreviewed draft of `wf173`, read line by line, applied with `git apply --3way` (the one conflict, in `naming.ts`, keeps T-P6-154's removal). `refusedEnums` holds the declarations of the refused enums, every part of each, and no name; `refusedEnumUse` (`classes.ts`) goes from a type's symbol to its enum's declarations, and `mapType` and `mapUnion` both ask it. Deleted: the bare and `Enum.Member` keys, `enumParts`, the enum-member case of `isOwnTopLevel`, and the name check of `mapAliasTargetNode`. An enum a contained panic sets aside is refused with its parts in every file (the mirror case). When the panic is of the read of the parts themselves, the checker cannot say which enums they are: the enums of that name another file can merge are refused, from the syntax, in that case alone (`mergeableEnums`).
- Did (instruction 3): `mapAliasTargetNode` took any symbol named `Record`, `Map`, ... for the library's container, so an alias of `Kind.Record` was refused; it asks `isEsDeclaration` now. The other readers of those names are T-P6-206, filed from this task.
- Red before: with `packages/front/src` of bedff4706, `npx vitest run packages/front/test/refused-enum-member-names.test.ts` → 18 failed, 26 passed.
- Acceptance: `npx vitest run --maxWorkers=4 packages/front/test/{refused-enum-member-names,merged-enum-refused-part,string-enum-values,own-nested-class-types,types,types-detached,number-literal-unions,lower-panic}.test.ts` → exit 0, Tests 301 passed (301). It holds the three files of the first line. Second line: `merged-enum-refused-part`, `types` and the refused half of the new file; two probes of 70 declarations give the same outcomes as `main`.
- Acceptance: `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check` → exit 0 each, nothing changed.
- Acceptance: `node scripts/run-check.mjs --step 10 11 12 13 60 70 82 83 84 85 71-census-freshness 71-tsir-determinism 73-assumptions 88-census-generality-fresh` → exit 0 (with `TSL_PARTIAL_OK=1`), every step ok, no census row moved.
- Acceptance: `npx vitest run tests/*guard*.test.ts packages/*/test/*guard*.test.ts` → exit 0, Tests 259 passed (259). `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → exit 0. `node scripts/check-plan.mjs` → exit 0. `node scripts/check-plan.mjs --touches-diff T-P6-205` → exit 0.
- `pnpm check` exits 0: deferred to the sentinel (§9.2). The front suite and the corpus report digest are the reviewer's (§9.2 rule 3).
- Tree: 98a06ff4d9c3166ca6bd06ff9c91cf7f89aaadc2 (7b58284ea, before this entry); base cbb0ba48b04a6ece4a8bda580206295acbae742f
- Baseline-only: not run (§9.2)
- Probes: 23 hand mutants, 23 killed. Killed by `refused-enum-member-names`, `merged-enum-refused-part` or `own-nested-class-types`: `refusedEnumUse` (member test off, any enum refused, never refused, message swapped), its call in `mapType` off, its call in `mapUnion` off, the container check by name and off, pass 3 (no registration, own part only), the set-aside enum (no registration, own part only, fallback own only, always the fallback), the parts missing from the progress (gather, pass 3), `mergeableEnums` (no blocks, every namespace, no `declare module`, no `declare global`, any name), `isOwnTopLevel` always true, `enumPartsOf` with no kind filter. "Container check off" survived the draft's tests, then `types` and `lower-panic` too; the `AliasKeys` line kills it. `refused.size === 0` in `refusedEnumUse` only saves reads: its removal is equivalent.
- Probes of neighbours (no change needed): a type parameter, a namespace's alias, interface or enum and another module's alias that share a name with a refused alias, record or enum; a refused member in a list, tuple, set, record field, generic, `typeof`, template, `Exclude` and an intersection.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: the test file and its fixture; 7b58284ea
- Deviations: 1. touches widened at the claim (`naming.ts`, `classes.ts`, `context.ts`, `lower-panic.test.ts`). 2. `lower-panic.test.ts`: two rows name the new site of the owner read, which moved from `map-type.ts` to `classes.ts`; same kill, same outcome. 3. §7 exception (c) (deleted code) asks the implementer for the suites; the wave's assignment leaves them to the reviewer.
- Open: T-P6-233 filed: an alias of `Record<"a" | "b", number>` is refused `TSL-E113` while its uses are extracted (older; the new test pins it at `AliasKeys`). Unchanged and sound: an enum of ANOTHER module is not in this module's collection, so `Mixed.C | "z"` over an imported `Mixed` maps to its two values, as before.
- Next: review. T-P6-206 can follow the merge.
