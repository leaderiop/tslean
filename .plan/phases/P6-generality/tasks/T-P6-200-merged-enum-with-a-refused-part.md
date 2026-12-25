---
id: T-P6-200
title: "A string enum declared in two parts, one of which holds `1e999`, is extracted at its uses with the values of the other part alone"
phase: P6
lane: front
status: done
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
- [x] `npx vitest run packages/front/test/merged-enum-refused-part.test.ts packages/front/test/string-enum-values.test.ts packages/front/test/numeric-literal-range.test.ts` → exit 0
- [x] the `--check` of the goldens, corpus and loop generators → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- An enum member as an expression (`Inf.A`, `TSL-E213`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T09:12Z · wf169-impl-T-P6-200 · in-progress → review
- Did:
  - `types/collect.ts`: pass 3 reads every part of an enum (`declarationsOf` its symbol) for each part of the file, those of another script or of a `declare module` block included. The declaration holds the values of all parts, in the checker's order of them. A number in any part refuses each part `TSL-E114` and declares nothing. A part that cannot be read (`1e999`: `TSL-E218`; any other contained panic: `TSL-E241`) sets every part of the file aside, so none registers the name and a use meets the refusal of the one-part form. The member names of every part are registered as refused, those after a member without a value included (`enum M { A, B = "b" }` missed `M.B`, also in one part).
  - `types/context.ts`, `types/classes.ts`: the checker gives a member the enum of its own file as parent, without the parts of other files, so `isOwnTopLevel` did not take `GlobNum.C` of `global-b.ts` for the enum of `global-a.ts`. The collection records the parts (`enumParts`, journaled) and `isOwnTopLevel` reads them.
- Red first (before the change, same fixture): `infLast`, `infFirst`, `infKeys`, `lateMember`, `bareMember`, `globNumA`, `globNumMemberA`, `globInfA`, `augNum`, `augInf` `extracted`; `members` `["a"]` for `InfLast`, `InfFirst`, `LateLast`, `LateFirst`, `GlobNum`, `GlobInf`, `AugNum`, `AugInf`; `Glob` `["g1","ab"]` in one file and `["g2","ab"]` in the other; `Aug` `["a1"]`.
- Acceptance (code tree of c75fbf543, base e25b69711):
  - `npx vitest run packages/front/test/merged-enum-refused-part.test.ts packages/front/test/string-enum-values.test.ts packages/front/test/numeric-literal-range.test.ts` → exit 0, 40 passed
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check` → exit 0 each
  - `pnpm check` → deferred to the sentinel (§9.2)
- Gates, same tree: the 14 affected front test files (the three above, `panic-survivors`, `types`, `types-detached`, `merged-declaration-outcome`, `lower-panic`, `lower-panic-classes`, `own-nested-class-types`, `type-decl-spans`, `type-map-checkpoint`, `record-identity`, `imported-class-types`) → exit 0, 466 passed; `tests/vitest-projects.test.ts` → exit 0; `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `--touches-diff T-P6-200` → exit 0; check-steps `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `12-fixture-types` → exit 0 each. No whole package suite (§9.2: the reviewer's).
- Tree: `cb3a615993264e0735430e9f495d6922bbe10c12`; base e25b69711. This entry is the only later change.
- Baseline-only: no full check was run.
- Probes: 12 mutants, 12 killed. All by `merged-enum-refused-part.test.ts`:
  - only the own part read → `InfLast`, `Glob` and 11 more; no filter on enum parts → `Tone` (a namespace of the name) and 15 more
  - no re-throw for a part set aside → the one-panic test; re-throw for every enum → 11 tests
  - member names of the own part only, `enumParts` not recorded, `enumParts` not read → `globNumOtherA`
  - `enumParts` alone read (not the module's statements) → 4 tests over the three files run
  - a member without a value, or a number, leaves the enum a string enum → `Bare`; the six `TSL-E114` rows
  - values of the last part only → `Glob`, `Aug`; verdict of the last part only → `LateFirst`, `Bare`
- Regenerated artifacts: unchanged.
- Flakes: none. An earlier version asked the checker for the merged enum in `isOwnTopLevel`; `lower-panic.test.ts` ("every contained read … is reached") refused its two reads, also alone, and `enumParts` replaced them.
- Deviations:
  1. The claim was made at 14.8 % idle processor, under the 25 % of §14: the script printed the status and claimed without waiting for it. The claim itself met §3 and §5.
  2. `touches` amended twice on `main` before the edit (§6 step 3): `types/classes.ts`, `types/context.ts`.
- Open: in a third file that declares no part, `GlobNum` is refused `TSL-E103` (a union of a string and a number) and `GlobInf` `TSL-E218`, and `Glob` is the enum of its three values: refused or complete (a probe, not in the fixture).
- Next: the message of a part refused for the `1e999` of another part names the enum itself ("InfLast: it depends on `InfLast`, which spells `1e999`"): true of the merged enum, and it points to the declaration to change.

### 2026-12-25T10:26Z · wf169-rev-T-P6-200 · review → done
- Verdict: approved, merged on the gate of §9.2 (no full check before the merge).
- Diff: inside `touches` on `main` (`--touches-diff` exit 0), no tracker edit. The rebase onto T-P6-185 met one conflict, the last rows of `fixtures/README.md` (append-only): both rows kept; the patch of `packages/` is identical before and after (`git patch-id`).
- Acceptance, re-run on c6b274587 and on the rebased tree: the three test files → exit 0, 40 passed; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check` → exit 0 each.
- Mutations: 12 run, 12 killed by `merged-enum-refused-part.test.ts`: no re-throw for a part set aside; a re-throw for any part set aside; `enumParts` not recorded; not read; member names of the own part only; values of the first part only; values in the reverse order; a member without a value, and a number, left as strings; no filter on enum parts; the refusal located at the first part; a set-aside declaration gathered again.
- Probes against a clean `main` worktree (throwaway, 8 files): a value that names a member (`B = A`, `C = Ref.A`), `"x".length`, quoted names, `declare global` merged with a script, an empty part, an interface field met before the enum, uses in a module that only imports the enum. Every difference from `main` is a complete list of values or a refusal its one-part form gives.
- Gate at 9c4b1e26f: `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 10233 passed (record 097cebd8137c332a); typecheck, front hygiene, `check-plan`, the static steps (exit 3, their pass), the guards, the 8 extra files, check-steps `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions` → exit 0.
- Gate again after `main` moved (T-P6-185, T-P6-196): typecheck, hygiene, the three generators, the static steps, the guards, the two censuses and the goldens, and 16 test files (those of T-P6-185, this task's and the type-collection ones) → green, 533 passed. Not the whole suite a second time (§9.2 rule 3). Only plan commits came after it.
- Regenerated artifacts (R4): unchanged. Baseline-only: no full check was run.
- Flakes: one test of those 16 files failed in a run started by mistake on a tree in the middle of the rebase; that run is void, and the same files pass on the final tree.
- Deviations: the claim at 14.8 % idle harmed nothing and needs no change; the two `touches` amendments are on `main` and were free.
- Notes, neither blocks:
  1. A refused enum also registers its bare member names, so a one-member enum `L { A = "l" }` beside a refused enum with a member `A` is refused `TSL-E114`. `main` does this for one-part enums too; it only over-refuses.
  2. After a contained panic other than `1e999` (seen by injection only), the member of a part in another file, `GP.B | "z"`, is extracted as its two literals, where a part of the same file gives `TSL-E114`. The values are right, and `main` does the same.
