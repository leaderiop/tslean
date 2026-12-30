---
id: T-P6-653
title: "A read under an unknown key, from an object that inherits from a changed built-in object, is proved as if nothing had changed"
phase: P6
lane: front
status: claimed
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
- [ ] The two programs above are rows with Node's answer, without a word on the change before, and refused after it; the one with `Object.prototype` stays refused.
- [ ] The three tests named above stay green; tempo keeps its functions.
- [ ] Rows for a known name and for `k in p`, with Node's answer.
- [ ] The measured price of the rule that was chosen, and of the one that was not, is in the handoff.
- [ ] Hand-applied mutants, one for each condition, are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
