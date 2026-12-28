---
id: T-P6-468
title: "One write under a key nobody knows refuses a class that the write cannot change: `d[k]!.n = 0` refuses the reads of `Money.zero`"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-28T05:08Z
size: M
priority: critical-path
depends_on: [T-P6-455, T-P6-457, T-P6-466]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/builtin-at.ts"
  - "packages/front/test/fixtures/what-a-write-reaches/**"
  - "packages/front/test/module-state-doubt.test.ts"
  - "packages/front/test/refused-writers.test.ts"
  - "packages/front/test/value-of-a-claimed-literal.test.ts"
  - "packages/front/test/fixtures/value-of-a-claimed-literal/**"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/regexp-constants.test.ts"
  - "packages/front/test/what-a-write-reaches.test.ts"
  - "packages/front/test/computed-key-of-a-class.test.ts"
  - "packages/front/test/support/computed-keys.ts"
  - "packages/front/test/dictionary-prototype.test.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "spec/changes/CCR-EL-495.md"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: [TSL-C3, TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-495
---

# T-P6-468 — a write is judged by the names it can change, not only by the objects it can reach

> **Filed 2026-12-28T04:05Z under PROTOCOL §16** by obj-O6, on the coordinator's order. Found while T-P6-455 was written. a4acaf9379d5cf3d7 builds it, on the joint head of T-P6-455 and T-P6-457.

## Goal
Code that the model does not run refuses a declaration only where a write in it can change a name that the declaration reads.

## Why
```ts
export class Money { readonly v: number; constructor(v: number) { this.v = v } static zero(): number { return 0 } }
export const start = (): number => Money.zero()
export const show = (f: (m: Money) => void): void => { console.log("show"); f(new Money(1)) }
export const clear = (d: Record<string, { n: number }>, k: string): void => { d[k]!.n = 0 }
```
`start` is right and equals Node. On main it is extracted; with T-P6-455 it is refused (TSL-E217, `Money.zero` TSL-E244). `show` and `clear` are not extracted, `show` hands an instance on, and `k` could be "constructor". No cast and no `any` is needed.
The same with a key of `Object.keys(d)` and with the index of a `forEach`. `d.forEach((x) => { x.n = 0 })` loses nothing.
No real project of the repository and nothing in qadi loses a declaration by it today. This is a loss of coverage, not a false result.

## The cut (the coordinator's)
`d[k]!.n = 0` writes a property called `n`, whatever object the key leads to. Here it can change `Money.n`, never `Money.zero`. A write whose last name is known reaches the reads of that name only. A setter of that name is code of the program and counts as called. A write whose last key is unknown reaches every name.

It holds, with these exceptions. Those marked (Node) were run on 2026-12-28:
1. `__proto__` as the last name changes every inherited name (Node: an instance loses its methods, a class its inherited statics). So do `Object.setPrototypeOf` and `Reflect.setPrototypeOf`.
2. `Object.freeze`, `seal` and `preventExtensions` have no last name: later writes throw (Node).
3. Code that reads all names reads `n` too: `for…in`, which also sees a name on `Object.prototype` (Node), and a spread, `Object.keys`, `entries` and `JSON.stringify` of the class itself (Node, for a spread). So does a read under a key nobody knows.
4. The engine reads some names that no source shows: `toString`, `valueOf`, `toJSON`, `then`, `next`, `return`, `done`, `value`, `constructor` of a list (`map` makes its result with it, Node), and the names of a property descriptor: `get` on `Object.prototype` makes `Object.defineProperty(o, "x", { value: 1 })` throw (Node). `length` of a list removes elements (Node). A closed list of harmless names cannot be written; a list of these can.
5. An assignment in a constructor (`this.v = v`) counts as a read of `v` where the field is not defined on the object first (`useDefineForClassFields` off): a setter or a read-only `v` on the prototype then decides. With the field defined, nothing on the prototype changes it (T-P6-466). Not run here.
6. A setter can be one of a library or of a subclass. One that the scan does not see is a function nobody knows.
7. `Object.assign` with a literal has known names only without a spread and without a computed key. `__proto__: x` in the literal sets the prototype of the literal and copies nothing (Node: no key).
8. The names of a key that the source fixes (`stringKeys` answers them) are known names. A number and a symbol are names too: `xs[0] = …` writes an element, and a symbol such as `Symbol.iterator` is read by the engine.

## Read first
- `packages/front/src/lower/module-init.ts`: `WriteKind`, `writesTarget`, `memberWrite`, `takes`, `keyedRead`, `stringKeys`, `changes`, and `exposed` and `strange` in `refusals`
- EL-COMP-005 §2.1; the handoff of T-P6-455
- T-P6-466, a class is state too

## Instructions
1. Count first: how many declarations of all programs change with the cut, by name, both directions.
2. A write carries its last name, or none when it is not known. What it can change is asked with the names that a reader reads of the class, the prototype or the constant.
3. One rule for `=`, `+=`, `++`, `delete`, a pattern and `Object.assign` with a literal. Every other writer keeps "every name".
4. Rows: the program above and its three neighbours; for each of the eight points a program that stays refused, run in Node, beside one that is accepted. A write of `zero` itself stays refused.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/what-a-write-reaches.test.ts` → exit 0: the rows of instruction 4; `start` is extracted, red before
- [x] No row of `computed-key-of-a-class.test.ts` and of `unsound-programs.test.ts` that is false in Node becomes accepted
- [x] Hand-applied mutants are killed, one for each of the eight points
- [x] `node scripts/compare-outputs.mjs --base <base>`: every change named and explained
- [x] EL-COMP-005 §2.1 states the rule
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T05:08Z · obj-O6-rev-382 · claimed for obj-O1; a ninth exception
Base: `tsl/T-P6-466`, on the joint head of T-P6-455 and T-P6-457. Review: a868d9042a7000864.
9. An instance used at a type with an optional member is read under a name that its class does not declare (Node): with `C.prototype.n = 5` in refused code, `const p: { readonly v: number; readonly n?: number } = new C(1); p.n ?? 0` is 5, and the model says 0. So a name that some record type of the lowered program can leave out counts as read of every class.

### 2026-12-28T06:33Z · obj-O6-rev-382 · in-progress → review
- Tree: 850f7ce4d on `tsl/T-P6-468`, one commit on a76ca303f (T-P6-466, done, on T-P6-455 and T-P6-457).
- Did, in `lower/module-init.ts`: a store under a known name, and `delete`, is a write of that member (`writeOfMember`); a class of the top level is changed by it where it declares the name, the language reads it or a record type of the program can leave it out (`readsMember`, `namesThatCanBeAbsent`). Of any other state it is a write of any object. `handedOn` follows a value through `??`, `||`, `&&`, a comma and a conditional. A member called by a key is looked up where every value of the key is a text that the source writes.
- Rows: `what-a-write-reaches.test.ts` and its fixture; `computed-keys.ts`, where a table of the code itself is kept now; `dictionary-prototype`, where a service beside such code is kept. Ten older rows expected the coarser rule: nine of `module-state-doubt`, whose writer now writes a member that the class has, with the old form added as a kept row, and one of `refused-writers`.
- Runs: `packages/front/test` and seven other files, 14,715 passed and the ten rows above failed; the two files pass since, 327. `verify --gate`: pass. qadi census: identical. `record-tsir --check`: 435 recordings are right, two of them made again. Quick checks of the gate on 850f7ce4d: `documents`, `static-steps`, `guards`, `source-readers`, `source-rows` green.
- Outputs: `compare-outputs: 5 of 670 programs changed (outcome 3, TSIR 5, Lean 0)` against a76ca303f. Extracted again: `byPort`, `byPortYield`, `byPortValue`, two `W.constructor` and `ByGetter.constructor`. Nothing is lost. The entries of some constants name fewer writers: three functions that write nothing, and those constructors.
- Mutants: 25 by hand, 24 killed. The check for a computed member name survives, since such a class is refused whole (TSL-E121).
- Left as it was: `Object.assign` with a literal is a write of every name. That can only refuse too much.
- For later: the rows `okWritten` and `okSides` of `value-of-a-claimed-literal.test.ts` (T-P6-407, on the second train) say "refused until T-P6-468". Whichever branch lands second moves them to the rows that stay.
- For the rebase: the row of spec/README; `handedOn` moves to `lower/syntax-shape.ts` with T-P6-461.
- Evidence: this entry.

### 2026-12-28T07:25Z · obj-O6-rev-382 · review, after the findings of obj-O1's reviewer
- Tree: 75e5d1f52 on `tsl/T-P6-468`, two commits on 850f7ce4d.
- Finding repaired: `hasOwnProperty` and `propertyIsEnumerable`, put on the prototype of a class by code that is not extracted, were read as the built-in. The names read of any instance are now every instance member of the catalogue (`READ_UNDECLARED`), and by hand the 15 that no row has (`READ_BY_THE_LANGUAGE`). A test records which names Node looks for in about 45 expressions, and fails when one is missing or listed for nothing.
- Also: a lone `;` in a class body was taken for a member without a name, so such a class was refused beside any write of one member.
- Mutants: 44 by hand, 43 killed. `computed-name` lives: it passes over a member without a plain name in `readMembersOf`. Such a member is a computed name, a static block or an index signature, and a class with one is refused whole (TSL-E121), so no program shows it; 13 programs tried. The check stays: the name can be undefined by its type, and "names unknown" is the safe answer on the day such a class is extracted.
- Sweep: 255 names in two places, 28 reads: 21 change in Node, none is extracted. Without the names of the catalogue the same sweep shows 3 that are false. It ran on f9078718c.
- Outputs: `compare-outputs` against a76ca303f: 5 of 670 programs changed, Lean 0, the same six outcomes as before, none lost; one new file of the unsound suite. No name of the catalogue costs a program of these 670. `record-tsir --check`: right, two recordings made again.
- Tests on this tree: six files, 632 passed.
- Evidence: this entry.

### 2026-12-28T07:26Z · obj-O1-rev-430 · review → done
- Did: independent review. 850f7ce4d was sent back: `hasOwnProperty` and `propertyIsEnumerable`, put on the prototype by unmodelled code, gave a false result that a76ca303f refused. The repairs f9078718c and 75e5d1f52 are read whole.
- Acceptance, by the reviewer: on f9078718c `what-a-write-reaches`, `module-state-doubt`, `refused-writers`, `unsound-programs`, `field-added-by-predicate` → 413 passed; on 75e5d1f52 `what-a-write-reaches` → 60 passed. By the author on 75e5d1f52: six files, 632 passed; `record-tsir --check` right; `compare-outputs` against a76ca303f 5 of 670 programs changed, Lean 0, none lost. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: f6ba61ab13ec8f21916150abf068b26e49409ec8; base a76ca303f.
- Baseline-only: no
- Probes: over 400 programs of the reviewer's own, compared with Node, on 850f7ce4d; most of them again on f9078718c with 34 new ones, and three of the files on 75e5d1f52. After the repair none is false. 13 programs that claim a member by a cast, a predicate or an assertion are extracted although Node changes, and the translator refuses each (EL-COMP-005 §2.1). Not covered: every program with a subclass was refused whole (TSL-E121), so the rule for a base is not probed. The author's mutants were not repeated.
- Regenerated artifacts: two recordings, by the author; the reviewer did not compare their content.
- Flakes: none
- Deviations: the mutant `computed-name` survives; accepted, the check can only refuse more.
- Open: none
- Next: the joint branch with T-P6-467 is read again where the two meet in `module-init.ts`. `verify --gate` and the quick checks last ran on 850f7ce4d.

### 2026-12-28T12:10Z · obj-O6-rev-382 · done → done
- Did: a false result found by obj-O1-rev-430 on the joint branch with T-P6-467 is closed. `class D extends B {}`, `D` handed on, `D.m = …` there: `D.m()` was kept, because the names read of a class were its own only, and a member put on `D` hides the one of `B` without a change of `B`. Now the names are those of the whole chain; a base that is not a class of the program still means every name. §2.1 of EL-COMP-005 said the wrong reason and is corrected.
- Tests: 14 rows in `module-state-package.test.ts`, "a class handed on, whose member the base declares"; 12 change `read` in Node and are refused, 2 write a name of no class of the chain and are kept. Without the repair 7 of the 12 are extracted.
- Open: the reading of the difference by obj-O1-rev-430, below.

### 2026-12-28T12:20Z · obj-O1-rev-430 · done → done
- Did: independent review of the repair for inherited names, da563390a on dad26d853, and of the join with T-P6-467 in `packages/front/src/lower/module-init.ts`. The review of 07:26Z missed the fault: a class handed on is read under the names of its bases too, and those were left to the base.
- Acceptance, by the reviewer: six test files (`module-state-doubt`, `module-state-package`, `panic-survivors`, `refused-writers`, `regexp-constants`, `what-a-write-reaches`) → 558 passed, on dad26d853 with the same code change; the 14 new rows were read and not run by the reviewer. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: b69476b027617bceb77591747e251191778456df; base dad26d853.
- Baseline-only: no
- Probes: 78 programs on da563390a, compared with Node, most with a class or a constant handed to a package, a stored function, or a base of a package. In 72 Node shows a change, and none of these is accepted. 3 change nothing, and Node cannot run 3 (a namespace, a parameter property); of those `read` is refused. Before the repair 8 of the first 45 were false.
- Regenerated artifacts: none by the reviewer
- Flakes: none
- Deviations: T-P6-461 was not reviewed here, only where it meets the other two.
- Open: `compare-outputs`, the recordings, reports and the census on the final head.
- Next: the landing.

### 2026-12-28T12:55Z · obj-O6-rev-382 · done → done (landing)

- Done: lands together with T-P6-467; its landing entry has the checks and the changed programs.
