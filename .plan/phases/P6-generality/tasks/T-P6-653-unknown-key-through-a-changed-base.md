---
id: T-P6-653
title: "A read under an unknown key, from an object that inherits from a changed built-in object, is proved as if nothing had changed"
phase: P6
lane: front
status: review
owner: obj-O5
claimed_at: 2026-12-29T19:41Z
size: M
priority: critical-path
depends_on: [T-P6-574, T-P6-646, T-P6-652]
human_gate: null
ccr: CCR-EL-646
touches:
  - "packages/front/src/lower/changed-built-in.ts"
  - "packages/front/src/lower/built-in-writes.ts"
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/src/lower/built-in-unshown.ts"
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/changed-built-in-table.test.ts"
  - "packages/front/test/support/changed-built-in-programs.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-646.md"
  - "tests/builtin-facts-guard.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-changed-built-in/given/input.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/missing-answers.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-653 — `p[k]` where `p` inherits from a changed built-in object

> **Filed 2026-12-29 under PROTOCOL §16** (O5) by obj-O5, on the coordinator's order. Found in the work on T-P6-646; the reviewer of that task ran it on T-P6-574 too, so it is older than both.

## Goal
Where the program changes a built-in object that one of its values can inherit from, a declaration that can read the changed member through such a value is refused or has an entry.

## Why
```ts
// a.ts
export const f = (p: Readonly<Record<string, number>>, k: string): number | undefined => p[k]
// b.ts, with k = "a" at run time
const made: any = Object.create(Math); (Math as any)[k] = 7
class S extends Array {}; const made: any = S; (Array as any)[k] = 7
```
In both programs `f(made, "a")` is 7 in Node and `f` is extracted. The entry that it has is the one of every such read, also in a program that changes nothing: some places write to an object that the source does not show. It does not speak of the change that the source does show. `#isKeyed` of `changed-built-in.ts` asks a change of a constructor or a namespace object only where the type of `p` is `any` or names that object. With a change of `Object.prototype[k]`, `f` is refused.
The obvious rule, to count `p[k]` for every changed namespace object that can be a base, made three existing tests red: "a function of its own on a namespace object is another object", "tempo keeps its functions, and each that uses a built-in or state has one entry", and "the declarations that use a member are these". Once the project puts code on a built-in object, each of them counts as a base.

## Instructions
1. Collect which built-in objects can be in the prototype chain of a value of the program: by `Object.create`, `setPrototypeOf`, `__proto__`, a `prototype`, `extends`, or in a way that the source does not show.
2. A read under an unknown key is touched where a change under an unknown key, or under a name that the key can be, meets one of them. What the source shows is refused, what it cannot show gets an entry. In doubt it is refused or has an entry, never silent.
3. The same question for a read with a known name (`p.max` on such an object) and for `k in p`.
4. Before the rule is chosen, measure its price over all programs and libraries, for refusal and for an entry, and give the numbers to the coordinator.

## Acceptance criteria
- [x] The two programs above are rows with Node's answer, without a word on the change before, and refused after it; the one with `Object.prototype` stays refused.
- [x] The three tests named above stay green; tempo keeps its functions.
- [x] Rows for a known name and for `k in p`, with Node's answer.
- [x] The measured price of the rule that was chosen, and of the one that was not, is in the handoff.
- [x] Hand-applied mutants, one for each condition, are killed. (Two in `#canBeHeir` survive without effect; T-P6-664 takes them out.)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T22:20Z · obj-O5 · claimed → review
- Did: a base, and a place that can give one, are asked from the safe side (spec 007 §10, CCR-EL-646). A base does no harm only where the source shows `null`, or an object or a class of the program. Each other base is a built-in object with the bases that the library's declarations give it: the read is refused. Where the source does not show the base, or a function that gets an object is not known, it can be any: the read has an entry. `built-in-writes.ts` (`#startAtBase` and below), `changed-built-in.ts` (`#isInherited`, `#canBeHeir`, `ofUnshown`), `built-in-source.ts` (`BuiltInChange.base`, `heirs`).
- `class E extends Error` with `Error.stackTraceLimit = 10`: an entry and no refusal, unless `E` itself goes somewhere as a value or has the type of the object that is read.
- Known names: `p.a` with a name that the library does not declare is touched by a change under an unknown key; `p.max` and `k in p` were refused before in the rows here.
- Price of the rule that was chosen, on 353014f9b: 0 of 507 extracted declarations lost and 0 new entries over tempo (2 projects), luxon, std-semver, zod (2), compare-versions and the corpus. With `Map.prototype.foo = 7` added to each, the rule for unknown bases takes no declaration and adds no entry (the same runs with it on and off). Price of the one that was not chosen, to refuse where the source does not show it: 6 declarations of tempo, measured on the first version.
- Acceptance: static steps exit 0 on e3073afbe; `npx vitest run` over changed-built-in, changed-built-in-table, changed-built-in-cost, same-node-guard and source-rows-guard 1325 of 1326 on e3073afbe, the one red being the row of T-P6-574 in same-node-guard, which is 14 of 14 on 879186659.
- Whole suites: in the gate.
- Probes: one mutant for each condition. All that are in the code now were killed; conditions that survived went out or have a row. The mutants of `#isHandedOn`, `#canBeHeir`, `#inheritsByType` and the `extends` rule ran on an earlier version of the rule and were not repeated.
- Regenerated artifacts: none moved by this task.
- Deviations: three programs stay silent, on main too: the global object, or a `constructor` in a pattern, under a type of the program. They are named in §10 as a limit.
- Open: T-P6-664 repairs these three.

### 2026-12-30 · obj-O5 · review: two repairs on the joint branch
- `lower-panic.test.ts` and `lower-panic-fixtures.test.ts` were red on the stack. 4967f321e: a fixture reaches the four queries of `#canBeHeir`, and `SWEEP` lists the pairs that are reached now; no row in `UNREACHED`. 49e52256d: two queries in `#inheritsByType` stand in `certain`, and no built-in is looked for under a name that is no well-formed text. Before that, a program with `o["\uD800"]` was refused whole, which main accepts.
- `tests/builtin-facts-guard.test.ts` was red for five lists of T-P6-574 and T-P6-653 (4424c4e51): two doubled lists are gone, the others have a row with a reason.
- On 49e52256d: the four panic files, changed-built-in, changed-built-in-table and changed-built-in-cost 1801 of 1801; the 23 guard files 514 of 514; the other touched test files of the stack 922 of 922; what `affected-tests.mjs` names beyond them 186 of 186; static steps exit 0.
- Mutants by the reviewer: `#isHandedOn` and `#inheritsByType` five of five killed. Two in `#canBeHeir` survive: its comparison of types decides nothing beyond `heirs`. T-P6-664 takes it out.
