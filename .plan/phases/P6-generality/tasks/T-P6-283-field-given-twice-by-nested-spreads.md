---
id: T-P6-283
title: "A field that nested object literals give twice (`{ ...{ ...o, b: x }, b: y }`) is emitted twice in one structure update, and the module fails in Lean"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-29T15:25Z
size: S
priority: normal
depends_on: [T-P6-263, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/test/field-given-twice.test.ts"
  - "packages/translate/test/field-given-twice.test.ts"
  - "packages/translate/test/fixtures/field-given-twice/**"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/field-given-twice.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "spec/changes/CCR-EL-631.md"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/**"
  - "packages/front/test/literal-at-a-union.test.ts"
  - ".reports/tsl/census/qadi-e2e.json"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-631
---

# T-P6-283 — a field that nested object literals give twice

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by `wf185-impl-T-P6-227`, which met it in a generated probe. It is loud, never a wrong value, and older than T-P6-227.

## Goal
An object literal that spreads object literals is the record JavaScript builds, whatever fields they share.

## Why
```ts
type R = { readonly a: number; readonly b: boolean }
export function i(o: R, x: boolean): R { return { ...{ ...o, b: x }, b: !x } }
export function h(o: R, x: boolean): R { return { ...o, ...{ b: x }, ...{ b: !x } } }
```

Both are extracted and emitted as `{ o with b := x, b := (!x) }`. Lean answers ``field `b` has already been specified``, so the whole module fails. `lowerObjectLiteral` flattens the literals it spreads into one list of sources, and joins the fields of them all in the `fields` of one `spreadUpdate`: a name may come twice. TypeScript refuses the direct form (`{ ...o, b: x, b: y }`, TS1117, and TS2783 for a property a later spread replaces), so only nested literals reach it.

## Read first
- `lowerObjectLiteral`, `collectSources`, `spreadSources` and `isTotalPure` in `packages/front/src/lower/expr.ts`; the `spreadUpdate` and `spreadMerge` cases of `packages/translate/src/expr.ts`; `ExprField` in `packages/tsir/src/schema.ts`

## Instructions
1. Record the failure red: the two functions above, a field given three times, one given before and after the base, and the same in a literal with no other spread (`{ ...{ a: 1, b: x }, b: y }`) and in a `spreadMerge`.
2. A field has one value in TSIR: the last one given, in the place of the first in the key order (ECMA-262 §7.3.7). The value it replaces is still evaluated by JavaScript: drop it only when `isTotalPure` says that nobody can tell, and keep its evaluation, or refuse, when it may fail or throw.
3. Decide whether the validator of TSIR should reject a field name given twice, so that the next producer cannot do this.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/field-given-twice.test.ts packages/translate/test/field-given-twice.test.ts` → exit 0, red before the fix: the TSIR of each form, and Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The order of the keys of a record: a Lean structure has none.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T17:59Z · wf190-impl-T-P6-283 · not claimed; plan amendment (PROTOCOL §8.1 rule 3)
- `depends_on` += T-P6-263: it rewrites `lowerObjectLiteral`, the function this task changes, and this task is built on it. It was in review, and both shares of the hub `packages/front/src/lower/expr.ts` were taken at the end (T-P6-263, T-P6-293), for the two hours this agent waited.
- A finished draft, on cfa0e1123 (the branch of T-P6-263): `/home/yopu/.local/state/tslean-drafts/T-P6-283/all.patch` (code, tests, fixture), `docs.py <ccr number>` (EL-COMP-005 §6, `spec/README.md`, `fixtures/README.md`), `claim-283.sh` and the mutants `mut.py`. Its tests pass there; it is not reviewed, and not run on `main`.
- The claim adds to `touches`: `packages/tsir/src/schema.ts`, `packages/tsir/test/field-given-twice.test.ts`, `spec/components/005-tsir-v0.md`, `spec/README.md` (instruction 3: yes, every decoder refuses a list of fields that gives a name twice), and reserves a CCR.
- The order of the fields of an `object` is read as that of the keys (`JSON.stringify` of a literal), so the last value takes the place of the first, except where that moves an evaluation somebody can see: then the literal is a `spreadMerge` of several `props` groups.
- T-P6-287 changes the same function and depends on T-P6-263 too: whichever of the two is claimed second needs an edge to the other. This draft builds new `when` sources (`joinedProps`, `withoutReplaced`), and the draft of T-P6-287 finds the conditional of one by its identity (`SPREAD_CONDITIONALS`): the second to land carries the entry over.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/object.ts`, `expr/total-pure.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-29T15:25Z · obj-O5 · claimed, with T-P6-287 in one branch (PROTOCOL §16)
- On the coordinator's order while T-P6-490/533 wait. Branch `tsl/O5-literal-spreads`, worktree `../tsl-O5-changed-built-in`.
- `object.ts` and `object-type.ts` are also in the `touches` of T-P6-371 (obj-O2), which moves imports in nearly every file of the front end. This task changes the literals only, and whichever lands second rebases.

### 2026-12-29T17:02Z · obj-O5 · handoff (review)
- **Tree:** branch `tsl/O5-literal-spreads`, worktree `../tsl-O5-changed-built-in`, code 403e5259f, with T-P6-287. Based on the draft of wf190, carried to the split modules. CCR-EL-631, EL-COMP-005 §6.
- **Rule** (`object.ts`): `joinedProps` puts the properties of spread literals that follow each other in one list, each name once, with the last value in the place of the first. `withoutReplaced` drops a value that a later property replaces in every run. Both only where `isTotalPure` says that nobody can tell; a value that may fail is kept in a group before, and the literal is a merge.
- **Instruction 3: yes.** Every decoder of TSIR refuses a list of fields that gives a name twice.
- **Key order:** a literal that is one list keeps the order of JavaScript (`json`, `jsonBeside` run in Lean); `JSON.stringify` or `Object.keys` of a merge or an update is refused `TSL-E214`, as before.
- **What else changed:** 54 goldens and 161 corpus files are identical. Six of the existing recordings changed, each by a literal with a replaced value or by properties of a spread literal that are now one `object`: `literal-at-a-union` (`after`), `many-conditional-spreads` (`overwritten`), `container-of-a-claimed-record` (`merged`), `literal-of-unknown-values` (`flattened`, `merged`, `mergedArms`), `operand-of-a-spread` (`object`, `objectBelow`), `constant-record-lambda-field` (`spreadSource`). The expected row `after` of T-P6-462 lost one of two `x`.
- **Mutants**, both tasks: 40 in a first run, 34 killed. Of the six that lived, two got a row (`joinedInElse`, `failsDemanded`) and are killed, two (`p-any`, `p-lands-all`) showed a condition that did nothing and is removed, one is killed by a row written after this entry, and one lives: `j-slice` is the same program (the element left in is known to be pure), while `once-lands` marks a merge at the checker's own type as landed, so that what holds it takes the type of its place; `failsHeldWider` shows it, and the reason stands beside the line. Ten in a second run, on the changed lines: all killed.
- **Tests:** 343 files that read literals, spreads, recordings or TSIR: 17029 of 17030; the red one was a recording that was stale and is made again, and its test and `name-capture` are green (36). Static steps green; both censuses unchanged. **Not run:** the whole front suite, the DRT and verify reports.

### 2026-12-29T17:18Z · obj-O1-rev-430 · review → done (head e6bcf5e35)
- **Did:** read the change of `object.ts`, `object-type.ts` and `schema.ts` whole, with T-P6-287.
- **Acceptance:** the first three boxes are met. `once-lands` still lives and `j-slice` is the same program; both are named in the handoff above.
- **Tree:** e6bcf5e35 on d01c70d34; it joins with main of this hour without a conflict. Nothing of the joined tree was run.
- **Probes:** generated literals with nested literals, spreads of values, conditional spreads, calls that throw, `satisfies`, dictionaries, tagged unions and `JSON.stringify`. Two sets, 386 functions with 3088 calls, 380 of them throwing: each gives in Lean what Node gives, the same error included. On 1104 functions of the same kind the head refuses nothing that its base translates, and translates 22 that the base refuses. Ten literals in which a call changes a value that a later property reads (`{ ...{ a: 0, s: inc() }, a: v }`): all refused, so moving a plain read before a call shows no wrong value.
- **Mutants:** six by hand. The value replaced may fail; one side of a conditional is enough to replace; the last value moves before a call; a value that may fail is dropped; the else side is not checked by the decoder; a `satisfies` demands. All killed, the last by the Lean test only.
- **Commands, all on this head:** the six test files of both tasks and `program-config` 110 of 110; both generators with `--check` exit 0, 54 goldens and 161 corpus files the same; the static steps of the gate passed (exit 3 for a partial run).
- **Not run by me:** the red run before the fix, the whole front and translate suites, the DRT and verify reports, both censuses, a full check.
- **Limits:** a value that is replaced, may fail and does not fit the field stays refused (`TSL-E512`).
- **Recordings, regenerated artifacts, flakes, baseline-only:** six recordings changed, named above; I looked at the size of each change, not at each line. No flakes.
- **Valid for:** this head, and one move in which range-diff shows only "=".

### 2026-12-29T17:24Z · obj-O1-rev-430 · review of one more commit → done (head 06b24584f)
- **Did:** read the commit whole. The source gets a comment only; a fixture function, its rows and the recording of that fixture are new. `once-lands` no longer lives, which corrects "Acceptance" of my entry above.
- **Mutant:** `once-lands` by hand: the new row of the front test is red, 1 of 36.
- **Commands, all on this head:** both `field-given-twice` tests and `name-capture` 71 of 71; the static steps passed (exit 3 for a partial run).
- **Valid for:** this head with T-P6-287, and one move in which range-diff shows only "=".

### 2026-12-29T23:06Z · obj-O1-rev-430 · confirmed on the base of place 2, done (head 8093b1470)
- **Did:** range-diff ffcb23ede on d01c70d34 → 8093b1470 on 1caf77ea8: eight of the nine commits "="; the second differs only in that the recording `ccebb8a8…` is taken from the base. The new commit makes that recording again. I compared it decoded with the base's: apart from the hash, one replaced field of a nested literal is gone, which is what this task does.
- **Commands, all on this head:** the six touched test files, `literal-at-a-union` among them, with `program-config`, `same-node-guard`, `builtin-facts-guard` and `source-rows-guard`: 10 files, 223 of 223.
- **By the author, not repeated by me:** `record-tsir.mjs --check` named no other recording as stale; the static steps, exit 0.
- **Whole suites: in the gate** (PROTOCOL §9.2).
- **Valid for:** this head with T-P6-287, and one move in which range-diff shows only "=".
