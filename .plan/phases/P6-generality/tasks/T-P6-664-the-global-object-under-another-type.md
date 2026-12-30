---
id: T-P6-664
title: "The global object and a `constructor` under another type can hold a function that gives a base"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-29T22:23:50Z
size: S
priority: critical-path
depends_on: [T-P6-653]
human_gate: null
ccr: null
touches:
  - "packages/front/src/lower/built-in-writes.ts"
  - "packages/front/test/changed-built-in.test.ts"
  - "spec/components/007-ownership-tier1.md"
  - "packages/front/src/lower/changed-built-in.ts"
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-changed-built-in/given/input.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-664 — The global object under another type

> **Filed 2026-12-29 under PROTOCOL §16** (O5) by obj-O5, on the coordinator's order. Found by the reviewer of T-P6-653 on 353014f9b. Main has the same silence, T-P6-653 did not bring it in.

## Goal
Where the program changes a built-in object, a function that comes out of the global object or out of a `constructor` counts as one that can give an object its base, whatever type stands at it.

## Why
With `(Map.prototype as any)[k] = 7` beside each of them, no entry speaks of the change:
```ts
const g: { Object: { create: (x: object) => any } } = globalThis as any; const made: any = g.Object.create(new Map())
const { Object: o }: { Object: { create: (x: object) => any } } = globalThis as any; const made: any = o.create(new Map())
const mk = ({ constructor: { create } }: { constructor: { create: (x: object) => any } }): any => create(new Map()); const made: any = mk({} as any)
```
In the first two the type is even true. T-P6-653 asks for `Object` and `Reflect` as values and for functions of the type `any` or `Function`; here a type of the program stands at the object, and the function has a signature.

What other entries say, looked up in the first and the third program for `f = (p: Readonly<Record<string, number>>, k: string) => p[k] === 1`:
- `a:trust-n` in the module that has the cast: "value is typed any — its behavior is unverified". It says that nobody checked the value, and nothing of what it holds or of the read in `f`. It does not cover the case.
- `a:prototype.f.1` in the module of `f`: "every plain object in it, however deep, is assumed to get no key from its prototype". It covers in effect a read by key of a parameter with such a type. It does not name the change, and speaks of plain objects. Which other reads (`Record<string, any>`, `k in p`, a name that may be missing, a value that is no parameter) have it is not looked up.
- `a:realm.1.f.unshown` stands in the third program for the write under `k` and the pattern, not for the base.

## Instructions
1. Look up which of the reads that T-P6-653 touches already have `a:prototype.…`, and whether that entry is enough for them. Write the answer down before the rule is changed.
2. Not three forms more. The global object, `constructor`, and what comes out of either count as a function that nobody knows, once they go anywhere but a read by a known name of the platform's own type: into a variable, a parameter or a pattern of another type.
3. What cannot be shown gets the entry of T-P6-653. The limit in §10 that names this task goes out.
4. Measure the price as in T-P6-653: the eight projects as they are, and with `Map.prototype.foo = 7` added.

## Acceptance criteria
- [x] The three programs are rows with Node's answer, silent before and with the entry after.
- [x] Rows that stay without an entry: `x.constructor.name`, and `globalThis` that is only read by a known name.
- [x] The limit about the global object is out of §10.
- [x] Both prices are in the handoff.
- [x] Hand-applied mutants, one for each condition, are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-30T00:40Z · obj-O5 · claimed → review
- **Instruction 1, before the rule.** `a:prototype.<name>.<n>` is there for a value from outside (a parameter that code outside reaches, what a call without a body gives) that gets to a read by key of a dictionary or to an `in` of an `unknown` value, and for nothing else. It says that the value gets no key from its prototype, so in effect it covers such a read. It covers none of the others that T-P6-653 touches: a member of a `Map`, an `Error` or another instance (`m.size`), a field that may be missing, a value that the program makes itself (`Object.create(…)`), module state. It never names the write that breaks it. So it is not enough, and the read has the entry of T-P6-653 too.
- **Did:** the global object as a value (`globalThis`, `window`, `self`, `global`, `this` of a script), a pattern that takes `constructor`, and `create` or the like read out of `x.constructor` or `globalThis.Object` under a type of the program can each give a base (`#startAtBase`, `#isUnderOtherType`, `#isGlobalObject`, `#isMakerItself` in `built-in-writes.ts`). `canBeHeir` and `heirs` of `changed-built-in.ts` are gone, as the review of T-P6-653 asked: a read has the entry and is not refused for what inherits. So `Error.stackTraceLimit = 10` beside a class that extends `Error` has the entry where it was refused.
- **Limit that stays, in §10:** a `constructor` under a key that nobody knows, with a type of the program, read or taken by a pattern.
- **Wider than it must be:** `(this.constructor as typeof C).create(x)` has the entry though it calls a method of the program. It costs only where a built-in object is changed.
- **Price**, the eight projects as they are and with `Map.prototype.foo = 7`: 0 extracted declarations lost, and as many entries before as after (tempo 69 and 63, temposcan 67 and 61, luxon 33 and 33, std-semver 29 and 27, zod 18 and 18, zod with its own configuration 29 and 29, compare-versions 5 and 5, corpus 257 and 232). Measured on d46bfdc07; after it one condition went out that nothing reaches, and no rule changed.
- **Mutants:** 27 by hand, one for each condition, all killed. Seven survived at first: six have a row now, and the seventh was the condition that nothing reaches (a name in a `typeof` of a type; `running` leaves the types out).
- **Acceptance**, on 4b43bc26a: changed-built-in, the lower-panic files, import-layers and the guards, 28 files, 2008 of 2008. The row that came after it is green in the run of its mutant.
- **Regenerated artifacts:** none by this task yet; the recordings are looked at after the big stack has landed.
- **Whole suites:** in the gate. **Flakes:** none. **Baseline-only:** no.
- **Stands on:** the big stack, 00295a3c6.

### 2026-12-30T01:02Z · obj-O1-rev-430 · review → done (head 54f1f4546)
- **Did:** read the four commits and approved them.
- **Acceptance:** criteria 1 to 5 hold. `pnpm check` stays unticked. Whole suites: in the gate.
- **Tree:** head 54f1f4546, base 00295a3c6 (the big stack).
- **Probes:** 42 programs of mine, each with twelve uses of a changed built-in, held against what Node answers: the cast global object in a variable, a pattern, a list, a conditional, an interface that extends `typeof globalThis`; `constructor` optional, cast, under a constant key, in a tuple, out of `super`; `Reflect`, `Object.assign`, `defineProperty`; class instances only made. The two that stay silent are both the limit that §10 names, a `constructor` under a key that nobody knows. One was no program for Node (an `enum`). The output is the same on d46bfdc07 and on this head.
- **Mutants:** none by me on this head.
- **Commands:** on 54f1f4546 seven files, `changed-built-in`, `program-config`, `same-node-guard`, `source-rows-guard`, `builtin-facts-guard`, `import-layers-translate`, `translate-front-free-guard`: 1096 tests, green. The static steps of the gate passed (partial run, exit 3).
- **By the author, not repeated by me:** 27 hand mutants, all killed; the price on the eight projects; the 28 files with 2008 tests, on 4b43bc26a.
- **Not run by me:** whole suites; the recordings, which the author looks at after the big stack has landed.
- **Limits:** the one above; `(this.constructor as typeof C).create(x)` has the entry without need where a built-in object is changed.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** 54f1f4546, and a move of it whose range-diff shows only "=".
