---
id: T-P6-451
title: 'A record field named `l` is taken for the left operand of `??`: `{ ...x, l: null }` at `l?: string` is proven `undefined`, and Node has `null`'
phase: P6
lane: front
status: done
owner: obj-O1-rev-430
claimed_at: 2026-12-27T23:41Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/flows.test.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/names-in-paths.test.ts"
  - "packages/front/test/support/extracted-types.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-478
---

# T-P6-451 — a field name read as a name of our own

> **Filed 2026-12-27T23:41Z under PROTOCOL §16** by obj-O1-rev-430, on the coordinator's order. a6d5d3ccf06a634c7 suspected it from the code of T-P6-425. An edge of T-P6-316.

## Goal
Whether a value is the left operand of `??` or `||` is known from its node, never from the text of a path that holds a name of the program.

## Why
```ts
type A = { readonly a: number }
type B = { readonly a: number; readonly l?: string }
function writesNull<T extends A>(x: T): T { return { ...x, l: null } }
export function nullAtOptional(n: number): boolean { return writesNull<B>({ a: n }).l === undefined }
```
Run on bee13f23a: accepted, `true` in Lean and `false` in Node. So is the mirror, `l: undefined` at `l: string | null`. With the field named `b` both are refused (T-P6-425).
`exact.ts` asks `site.path.endsWith(".l")`, and the path of a record field ends with the field's name.

## Read first
- `packages/tsir/src/flows.ts`: `pending`, `FlowSite`
- `packages/front/src/ownership/exact.ts`: `analyzeExactness`

## Instructions
1. The site says that it is such an operand, set where the `logic` node is at hand.
2. List every decision in `packages/front`, `packages/translate` and `packages/tsir` that reads a path or an id as text, and say why a name of the program cannot match; repair each that can.
3. Generated rows: the two programs for a field named as each name our paths use, against a neutral name; one verdict.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/names-in-paths.test.ts packages/tsir/test/flows.test.ts packages/translate/test/unsound-programs.test.ts` → exit 0, the rows of `l` red before: exit 0, 3 files, 1,267 passed; with the old line 8 rows of `names-in-paths` fail
- [x] Hand-applied mutants are killed: 7 of 7 by the author, the old line again by the reviewer
- [x] `node scripts/compare-outputs.mjs --base e335574f8`: `unsound-programs` alone changed, by the new file `t451.ts`; its 1,897 earlier outcomes are the same, so no program is lost
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T23:41Z · obj-O1-rev-430 · claim
- Branch `tsl/T-P6-451-names-in-paths`, worktree `../tsl-T-P6-451`, on tsl/O3-joint-3 (e335574f8). `exact.ts` is shared with the trains of T-P6-298 and T-P6-382; the change is the exemption of T-P6-425 alone. Review: a4acaf9379d5cf3d7.

### 2026-12-28T00:35Z · obj-O1-rev-430 · the repair, and the search
- Did: `FlowSite.choosing`, set in `Enumeration.pending` for the left operand of a `logic` node that is not `and`; `analyzeExactness` reads it in place of the path. It is of the site and not of the value, so a value object at two places cannot carry it to the other one. f060e9670.
- The search, over `packages/front/src`, `packages/translate/src` and `packages/tsir/src`: each `endsWith`, `startsWith`, `includes`, `split`, `indexOf`, `match`, `replace` with a literal, each regular expression that is tested, each comparison of a path with a text.
  - `site.path.endsWith(".l")` (`exact.ts`): could match, repaired. It was the only decision taken from the path of a site; every other reader of `FlowSite.path` writes a message.
  - `seen.path !== site.path` (`flows.ts`): an internal check of one node object at two places. The front end makes a node for each place, so no name reaches it, and it only throws.
  - `path === ""` (`exact.ts`, `call-flows.ts`, `wider-record.ts`): the empty path is the value itself. A field named `""` gives `""` in the first two, where it only words a message; in `wider-record.ts`, which decides by it, each step below the value adds `.`, `[]` or `(…)`, so the path of a part is never empty.
  - `endsWith(".constructor")` (`exact.ts`, `module-init.ts`): an id of a class function. A class with a method or a static method of that name, also `["constructor"]`, is refused whole (TSL-E121, run).
  - `startsWith(`${name}__`)` (`extract.ts`, `module-init.ts`, `schema.ts`): the instances of a generic. A sibling `f__x` of `f` is its own declarator (`ownsDeclaration`). In `module-init.ts` a sibling is counted with `f`: `outcomes.every(… extracted)` can only turn to refused by it, and `declsOf` is asked only for what to refuse. So more is refused, never less. By reading.
  - `l:`, `v:`, `x:`, `lib:`, `pkg:` and `includes("'")`: prefixes and marks of ids that the front end writes; an identifier has neither `:` nor `'`. By reading.
  - The texts of Lean that the translator tests (`(`, `|`, `let`, `←`, `ε`): they choose parentheses, layout or a refusal. By reading, not each run.
- Rows: `names-in-paths.test.ts`, 8 programs for each of 115 names (every child and kind of `FIELD_ROLES`, the steps of the type walks, quoted names such as `"a.l"`, `"stmt[0].l"`), each with the verdicts of a neutral name. TypeScript itself refuses them for `constructor`. `t451.ts`: 6 programs that Node and Lean run, 3 of them wrong on main.
- Acceptance: `npx vitest run` of `unsound-programs`, `absence-routes`, `other-absence`, `ownership-exact`, `names-in-paths` → 743 passed; `flows` with the two of `front` → 1277 passed. With the old line the rows of `l` and of the quoted names that end in `.l` are red.
- Probes: 7 mutants by hand (also for `and`, also the right operand, only `??`, never set, every site, no site, the path again): 7 killed.
- Outputs: `node scripts/compare-outputs.mjs --base e335574f8 --head f060e9670` → 1 of 647 programs changed, `unsound-programs`, which has the new file `t451.ts`. In its recording each of the 1,897 outcomes and declarations of before is byte-identical. No accepted program is lost. `node scripts/record-tsir.mjs --check` → 430 recordings are what the front end gives.
- Not run: the whole suites, the gate, `pnpm check`.
- Next: review by a4acaf9379d5cf3d7, then a gate of its own. The trains read the same site: there `site.rule === "self" && site.path.endsWith(".l")` becomes `site.choosing === true`.

### 2026-12-28T01:20Z · obj-O1-rev-430 · the review of a4acaf9379d5cf3d7, as reported to me: approved at f060e9670
- 4,598 generated functions (ten neutral names, `l`, `a.l`, `.l`, `l.l`, `stmt[0].l`): 412 false on main, 0 on the head. Each name is accepted or refused exactly like `f` (1,194 compared). 56 functions that were right on main by chance are refused now, as the same ones named `f` always were.
- Two entries of the search that stood on reading are run by the reviewer. `startsWith(`${name}__`)` in `module-init.ts`: 85 programs with a sibling `go__x` or `go__num`, the reader refused in all. An instance beside a written name (`f` at `number` and `f__num`, a class `C__num`): the generic is refused (TSL-E122), and no call reaches the wrong one.
- The reviewer made no mutants and did not run the 7 mutants or the suites again. The code is that of f060e9670; only this file changed after it.
- Next: a gate of its own.

### 2026-12-28T00:32Z · a4acaf9379d5cf3d7 · review → done
- **Verdict**: approved, no findings. The three commits were taken onto main without the merge commit; the patch of f060e9670 is the same (`git patch-id`).
- **Generated functions**, 4,598, Node against Lean: false on main 412, on this head 0. 1,194 pairs of route and question: each name is accepted or refused exactly like `f` (main: 228 were not). 56 functions named `l` or `a.l` that were right on main by chance are refused now, as the same ones named `f` always were.
- **The entries of the search that stood on reading**, each now run; none broke:
  - `f__` in `module-init.ts`: 85 programs with a sibling `go__x` or `go__num`, the reader refused in all.
  - An instance beside a written name (`f` at `number` and `f__num`, a class `C__num`, a recursive type): 9 programs, 8 with the generic refused (TSL-E122), the recursive type with TSL-E108.
  - The prefixes and marks of ids and the texts of Lean, in string literals: 57 texts (`a) ++ (b`, `let x ← y`, `ε`, `v:a.ts#f`, `p'`, …) in 18 forms; 855 functions compared with Node, none differs, and each text is accepted or refused as the neutral one.
  - The same as names of parameters, locals and fields: 67 names (`ε`, `v`, `some`, `TsLean`, `present`, …) in 13 forms; 736 functions compared, none differs. One name has another verdict than the neutral one: `String`, where my program calls the global that it shadows.
  - Not compared: 124 accepted functions of these two sets, for which the Lean oracle has no answer (`external`).
- **Mutant**: the old line again, 8 of 117 rows of `names-in-paths.test.ts` fail.
- **Before the gate, on the rebased head**: `record-tsir.mjs --check` → 430 recordings fresh.
- **Not run in the review**: the author's mutants again; `pnpm check` (deferred to the sentinel, §9.2).
