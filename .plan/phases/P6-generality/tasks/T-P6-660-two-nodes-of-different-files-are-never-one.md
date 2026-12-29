---
id: T-P6-660
title: "Two nodes of different files are never taken for one node"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-29T20:53Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/shown-value.ts"
  - "packages/front/src/lower/expr/syntax.ts"
  - "packages/front/src/lower/expr/absentable.ts"
  - "packages/front/src/lower/expr/callback-place.ts"
  - "packages/front/src/lower/expr/demanded-type.ts"
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/src/lower/expr/present.ts"
  - "packages/front/src/lower/expr/this.ts"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/src/ownership/callers.ts"
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/test/same-node.test.ts"
  - "packages/front/test/same-node-guard.test.ts"
  - "packages/front/test/support/moved-files.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-660 — Two nodes of different files are never taken for one node

> **Filed 2026-12-29 under PROTOCOL §16** (O1) by obj-O1 on the coordinator's order. Found by a868d9042a7000864 in the review of T-P6-652. **A wrong PROVEN.**

## Goal
Whether two nodes are the same is asked in one helper, which looks at the file too, and what the front end answers does not depend on where in its file a word stands.

## Why
`same()` in `lower/syntax-shape.ts` compares kind, `pos` and `end`, but not the file. Three more functions do the same (`sameNode` in `lower/expr/syntax.ts` and `adapters/async.ts`, `same` in `ownership/callers.ts`). When a word stands at the same position in two files, one is taken for the other, and nothing tells the user.

On main 405e48be0 (2026-12-29) a refusal is lost at two places. In each program `S` and `read` are extracted when the positions meet, and refused (`TSL-E244`, `TSL-E217`) when one file is moved by one character.

```ts
// a.ts
export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
// d.ts, padded with a comment so that `eval` stands where it is used in u.ts
declare function eval(x: string): any
// u.ts
export const evil = (at: string): void => { const code = "imp" + "ort(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"; void eval(code) }
```

1. **`isGlobal`** (`lower/module-init.ts`): the use of `eval` is taken for its declaration in the project and is no built-in any more. The same with `Function`, `new Function`, `require` and `module`. `verify` (front end of 1c0d0dd1b) calls the theorem "`read()` is 1" PROVEN, exit 0. In Node `read()` gives 2 after `evil(…)`. The theorem rests on `a:unwritten.S.1`, whose text is false here, and on `a:realm.1.S.unshown`, which names the line but assumes only that no object of the library is written there.
2. **`usesTraced`** (`lower/visible-calls.ts`): `run(d[k])`, at the position where another file declares `run`, is accepted without a look. The refusal becomes the condition `a:keyed-reads`, which the program visibly breaks. The same for a class, an arrow function and a method.

A third place, in `lower/changed-built-in.ts`, loses an entry (`a:realm.1.<name>`); T-P6-652 closes it.

## Instructions
1. For each comparison of positions: can the nodes come from two files, and what goes wrong then? The handoff has the list.
2. One helper in `lower/syntax-shape.ts`; the copies go.
3. A guard is red when code outside the helper compares `pos`, `end`, `getStart()`, `getEnd()` or the length of two nodes.
4. `lower/changed-built-in.ts` is left to T-P6-652; who lands second takes the other's place there.

## Acceptance criteria
- [x] Both programs are rows, each beside its version that is moved by one character: the outcomes are the same, and refused
- [x] A test takes programs of several files out of the recorded ones, moves positions by comments so that words meet, with a fixed seed, and asks for the outcomes of the same files with positions that do not meet; it is red with the old comparison (by the programs of the rows, not by the recorded ones, see the handoff)
- [x] The guard is red for each planted comparison
- [ ] The front, translate and cli suites have run once, whole and green, on the head (PROTOCOL §9.2)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29, obj-O1 — for review by a868d9042a7000864

**What it does.** `lower/syntax-shape.ts` has the only comparisons: `same` (kind, place, file), `sameFile` (by the file, never by its length), `within`, and `placeOf` for a key. The three copies are gone. `lower/changed-built-in.ts` is not touched.

**Each place, with the effect of the old comparison:**

| Place | Two files? | Effect |
|---|---|---|
| `module-init.ts` `isGlobal` | yes | **lost refusal**, wrong PROVEN: five rows |
| `visible-calls.ts` `usesTraced`, the name itself | yes | **lost refusal**, `a:keyed-reads` in its place: four rows |
| `visible-calls.ts` `givenLaterTraced`; `usesTraced`, the declaration | yes | by reading, only too careful: a use of another variable is asked too |
| `load-order.ts` `isValueOf` | yes | by reading: an import counts as needed for its value where a local of its name is meant. None found in 500 made programs of three files that import each other |
| `load-order.ts` `inName` | no | `unitOf` is asked with the file of the declaration |
| `shown-value.ts` `#usesOf` | no | the uses are those of the file of the declaration |
| `shown-value.ts` `#isNameUntouched` | yes, two files of one length | none found: the name has to be declared in a script, or in `declare global` without a value, and both are answered "no" (one program tried of each) |
| `module-init.ts` `inMember` | yes | by reading, only too careful |
| `module-init.ts`, two keys of a walk | no | locals of one function; the file is in the key now |
| `ownership/captures.ts` `within` | yes | none: a declaration of another file has no function around it, and is skipped |
| `ownership/callers.ts`, `adapters/async.ts`, `lower/expr/*.ts`, the other uses of `same` | no | a node and its parent's child, or the units of one file |

**How far it was looked for beyond the known places.** With the front end of 1c0d0dd1b:
- 128 programs (124 recorded ones of 2 to 8 small files, 4 of `function-keys.ts`), 762 random meetings of one word in two files: no difference.
- The 549 one-file programs of `function-keys.ts`, each split over three files in two ways, every meeting of a declaration with a use in another file, 2,121 runs: 2 differences, both the class case of `usesTraced`.

So the recorded programs alone do not find this kind. In the committed test they are 12 programs with 3 meetings each, and all of them stay green with the old comparison. What is red with it are the rows, and every meeting in the programs of the rows: 17 tests.

**Limits of the guard.** It reads line by line. A place that was put into a variable of another name first, or a comparison over two lines, is not found. It finds comparisons, not keys that are made of positions: those of `foreign-writes.ts` (one declaration), `trust.ts` and `type-predicates.ts` (one file) have no file in them and need none, by reading (a868d9042a7000864).

**The repair against the same search:** the 2,121 runs again with this change, no difference.

**Planted mistakes**, by `hand-mutants.mjs`: 9 of 9 killed (`same` without the file, without `pos`, without `end`; files compared by length; `within` without the file, without `pos`; `placeOf` without the file; two new comparisons outside the helper, in `callers.ts` and `shown-value.ts`). Three of them survived at first, and the test of the helpers got two expressions for them. With `same` without the file, 18 tests are red: the 17 above and the one of the helpers.

**Commands on this head**
- `npx vitest run packages/front/test/same-node`: 46 passed, exit 0
- function-through-a-key, keyed-reads-of-the-project, module-state-doubt, ownership-realm, mutation-ownership-params-captures, shown-value, changed-built-in-table, values-of-a-package, `tests/mutation-scope`, `tests/vitest-projects`: 1,663 passed. Run before the last commit, which changes only `same-node.test.ts`
- `tsc -p packages/tsconfig.json`, `check-test-types.mjs`: exit 0
- After the rebase on main bbf75c7fd: both same-node files, `program-config`, `tests/random-numbers` and all `tests/*guard*`: 415 passed. What place 1 brought with it compares no positions in `packages/front/src`
- **Open:** the front, translate and cli suites whole. By the coordinator's order the gate of landing place 2 runs them, and that counts as the whole run.

### 2026-12-29T21:50Z · obj-O1-rev-430 · review → done (head 8ecaca6c7)
- **Did:** read the four commits of 3530b287d whole, and the three after the review: they change the tests and the handoff only. By range-diff the commits below are the same patches, but for one line of `touches`.
- **Acceptance:** the rows, the moved programs and the guard are there. Whole suites: in the gate. By the coordinator's order (2026-12-29) the gate of landing place 2 is the one whole run of front, translate and cli, so that box stays open here and is decided there.
- **Tree:** 8ecaca6c7 on main bbf75c7fd, in a worktree of the reviewer.
- **Probes:** two programs of the reviewer lost an `a:realm.1` entry with the old comparison where a use and a declaration in another file stand at one place; both have it now at both positions. Keys that are made of positions without a file (`foreign-writes.ts`, `trust.ts`, `type-predicates.ts`) were read: none joins two files.
- **Mutants:** `same` without the file, repeated on 3530b287d: 18 tests red, all nine rows among them. The other eight are the author's.
- **Commands:** both same-node files, `program-config` and `tests/mutation-scope`: 77 passed. Static steps: exit 3 of the partial run, no step red. `check-test-types`: ok.
- **Not run by me:** the wrong PROVEN of the `eval` program with `verify`, the search over the split programs, and any whole suite.
- **Limits:** the recorded programs do not find this kind, the nine rows do. The guard finds comparisons and no keys, line by line. T-P6-640 and T-P6-554 have to use the helpers or be listed when they meet it.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** 8ecaca6c7, and for one move if range-diff shows only "=".
