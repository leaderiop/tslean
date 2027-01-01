---
id: T-P6-807
title: "A brand of Effect is recognised by a file path: not from a folder of another name, and from a release that we do not support too"
phase: P6
lane: front
status: done
owner: obj-O7-rev-421
claimed_at: 2027-01-01T05:46Z
size: S
priority: critical-path
depends_on: [T-P6-803]
human_gate: null
touches:
  - "packages/front/src/types/brand.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/types/class-shape.ts"
  - "packages/front/test/brand-of-effect.test.ts"
  - "packages/front/test/branded-string-intersection.test.ts"
  - "packages/front/test/fixtures/branded-string-intersection/**"
  - "packages/translate/test/recorded/**"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-820.md"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-820
---

# T-P6-807 — A brand of Effect is recognised by the adapter

> **Filed 2027-01-01 under PROTOCOL §16** (O6) by obj-O7-rev-421, on the order of the coordinator. Found by the guard of core seams (T-P6-803, CCR-EL-819).

## Goal

`string & Brand<"Id">` is a text when Effect, in a release that we support, declares the brand, whatever the folder is called. The adapter says so, and no file path.

## Why

`packages/front/src/types/brand.ts` looks for `/node_modules/effect/dist/Brand.d.ts`. For `export const f = (s: string & Brand<"Id">): number => s.length`, by extraction:

- `effect` 4.0.0 in a folder of another name: refused TSL-E108, as if it were no brand.
- `effect` 3.10.0 in `node_modules/effect`: extracted. `Branded<string, "Id">` of the same package is refused TSL-E408.
- A package with the name `effect` whose `Brand` has other members: a text too, for only the path and the name `Brand` are asked.

## Plan

1. The adapter says which key marks a brand of Effect. A member of an intersection is a brand when each of its properties has that key, declared by Effect, or is keyed by a `unique symbol`, as today.
2. An intersection with a type of Effect of a release out of range is refused TSL-E408.
3. The guard and a search show that no other place recognises Effect by a path or a spelling, and the spec says that its list is complete.

## Acceptance criteria

- [x] `npx vitest run packages/front/test/brand-of-effect.test.ts packages/front/test/branded-string-intersection.test.ts` → exit 0, the new rows red before the repair
- [x] qadi (nine packages) and the two fixture projects: the same outcomes and entries before and after
- [x] No source outside the adapter recognises Effect by a path or a spelling: the guard, and a search written down in the handoff
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T06:23Z · obj-O7-rev-421 · claimed → review
- Did: `adapters/effect-types.ts` says which property marks a brand of Effect (`isBrandMark`: the key `~effect/Brand`, declared by an `effect` of a supported release) and refuses an intersection with an object type of a release out of range, or with one that has a member from there (`refuseUngovernedMember`, TSL-E408). `types/map-type.ts#mapIntersection` asks that first. `types/brand.ts` has no path and no name of Effect left: a member is a brand when each of its properties is such a mark, or is keyed by a `unique symbol`, as before. Spec 011 §6 has a paragraph on it; BEH-EL-025 and INV-EL-021 say that the list of seams is complete; CCR-EL-820.
- Behaviour: a copy of 4.0.0 in a folder of another name is a text; 3.10 and a package without a version are TSL-E408 in every form, also where a `unique symbol` marks the brand; a brand with another member, and the same key declared by another package or by the program, are TSL-E108, and their type predicates are assumed as those of any package.
- Acceptance: `npx vitest run` over the new file, `branded-string-intersection`, all guard files, import layers, the boundary test and the related front files → exit 0, 43 files, 1149 tests. Static steps of the gate → all ok. `check-registries`, `check-links`, `check-ccr`, `spec-changes --check` → exit 0.
- Real programs: qadi (nine packages) and the two fixture projects by extraction, every outcome, code and entry of an assumption: 10,601 lines before (0821b7742) and after, no difference.
- Search for other recognitions: every string and regular expression in `packages/*/src` outside the adapter that holds `effect`, `node_modules`, `.d.ts`, `Brand` or the name of a module of Effect. What is left: words in messages, model ids `pkg:effect/…` in files that the list of seams already names, and rules for `node_modules` in general. No other place recognises Effect by a path or a spelling. The guard counts `~effect/…` as a spelling now. Neither finds a name put together from parts at run time; I saw none.
- Tree: a257f7a6435ccd0998c95a53fbcd1ae12b3e4180 (sources, before this entry); base 0821b7742 (T-P6-803)
- Baseline-only: no
- Probes: the old source (29 rows red) and 10 hand mutants of the final rule, all killed. An earlier form of the rule had 4 survivors: it was made simpler and two rows were added.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this branch
- Deviations: 1. `spec/traceability.md` and the branded-string fixtures needed no change. 2. Not run here: the whole suites of front and translate (the gate's run counts, §9.2).
- Open: none
- Next: lands after T-P6-803.

### 2027-01-01T06:29Z · obj-O7-rev-421 · review → review
- Did: repair of the reviewer's finding. The TSL-E408 text held the checker's number of a member keyed by a symbol (`__@TypeId@403`), which differs between programs. `refuseUngovernedMember` names it by `memberPhrase` now, the one rule for it, exported from `types/class-shape.ts` (allowed by the coordinator; in `touches`).
- Acceptance: `npx vitest run` over the new file, guards, import layers, the boundary test and the class files → exit 0, 39 files, 829 tests. Static steps → all ok.
- Behaviour that the first entry does not name: `string & Pick<Brand<"Id">, keyof Brand<"Id">>` and `string & Partial<Brand<"Id">>` of a supported release are a text now and were TSL-E108: the members decide, and they are the same.
- Tree: 5ca4f4771865289b72f3a7baf97468540d6b2f18 (sources, before this entry); base 0821b7742 (T-P6-803)
- Baseline-only: no
- Probes: with the old text the new row is red. It extracts two files in the whole program, and again in a program of those two in the other order, and asks for the same text.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this branch
- Deviations: none
- Open: a search for such numbers elsewhere. No recording and no golden holds one. A probe of 22 programs with members keyed by a symbol or private (`#p`) found one place, older than this task and in no message: an intersection of a class that has a private member with a record makes a record with a field `__#7@#p`, and the number goes into its name. Told to the coordinator.
- Next: lands after T-P6-803.

### 2027-01-01T09:45Z · obj-O7 · review → done (head c6daa4595)
- Read: the two code commits (ebd085baf, 5cbbd5c76) have the patches that I accepted at 593be3075 (equal patch ids, tests included). Of c6daa4595, one line of the sweep of panics: the pair stood for the one read in `isEffectBrand`, which is gone, and a lost answer of the new reads makes a member no brand, so the type is refused. Read, not run by me.
- Own checks at 593be3075 and before: 38 programs on the head and on its base, type check, 167 tests in seven files, the checks of the spec. Not repeated: the author's mutants and his comparison of qadi.
- Whole suites: by landing place 1 on c6daa4595 with main 2a63bd4cd, not by me, every check of the gate green: front 371 files run and 29 reused; translate 27 and 433; cli 64 and 63; drt 2 and 49. `lower-panic-fixtures`, red in the round before, is among the green ones. Not run there: the files that the gate leaves to the check of main.
- Open: none here.
