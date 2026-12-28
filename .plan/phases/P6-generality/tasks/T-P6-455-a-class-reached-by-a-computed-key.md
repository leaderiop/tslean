---
id: T-P6-455
title: 'A method is replaced through a key the code computes, and the read stays proven: `h[k][c].make = () => 2` with `k` = "__proto__" and `c` = "constructor" at run time'
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2026-12-28T01:19Z
size: S
priority: critical-path
depends_on: [T-P6-321]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/computed-key-of-a-class.test.ts"
  - "packages/front/test/support/computed-keys.ts"
  - "packages/front/test/dictionary-prototype.test.ts"
  - "packages/front/test/fixtures/dictionary-prototype/**"
  - "vitest.config.ts"
  - "packages/front/test/module-state-doubt.test.ts"
  - "packages/front/test/module-state-chosen-this.test.ts"
  - "packages/front/test/fixtures/module-state-doubt/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-482
---

# T-P6-455 — a key that nobody knows can be any string

> **Filed 2026-12-28T01:19Z under PROTOCOL §16** by obj-O6-rev-382, on the coordinator's order. a6d5d3ccf06a634c7 suspected it from the code of T-P6-321. An edge of T-P6-316.

## Goal
In code the model does not run, a key that is not known as a constant can be any string, `__proto__` and `constructor` too. That holds for a read and for a write.

## Why
```ts
const k: string = ["__", "proto", "__"].join("")
const c: string = ["constr", "uctor"].join("")
class C { readonly v: number; constructor(v: number) { this.v = v } static make(): number { return 1 } }
type Any = { [key: string]: { [key: string]: { make: () => number } } }
export const evil = (h: object): void => { const q: any = 1; void q; (h as unknown as Any)[k]![c]!.make = () => 2 }
export const go = (f: (x: object) => void): void => { const q: any = 1; void q; f(new C(1)) }
export const read = (): number => C.make()
```
A client calls `go(evil)`: `read()` goes from 1 to 2 in Node, and `read` is extracted and emitted. Programs of this form were run on main (e3a78a830) and on the head of T-P6-321 (43ec8f913).
`refusals` doubts a class that an instance leads to only where some code reads a prototype (`prototypes`), and `computedKey` does not say that for a key it does not know. T-P6-321 closes the two forms that name it, `h["__proto__"]` and `Object.getPrototypeOf(h)`.

Twelve forms are false on 43ec8f913:
- `h[k]`, `k` a string; a template with a computed part as the key; a loop variable as the key; `Object.assign(h[k]![c]!, { make })`
- a key whose type a cast claims: a number, a symbol, `"a" | "b"`
- `h[c].make = …` in one step: a computed "constructor" leads to the class without the prototype
- patterns: `const { [k]: p } = h`; a key claimed to be a number; `const { ["__proto__"]: p } = h`, a literal; `({ [k]: p } = h)`

## Read first
- `packages/front/src/lower/module-init.ts`: `computedKey`, the `BindingElement` case of `scan`, `writesTarget`, `exposed` in `refusals`
- EL-COMP-005 §2.1
- T-P6-407, which changes `computedKey`: a type never ends the question. Agree on one shape with a6d5d3ccf06a634c7. T-P6-449 changes the scan of a pattern

## Instructions
1. One rule for a key, not a case for each form: it is known only by its value in the source, never by its type. A key that is not known counts for all that any string can name.
2. It holds for a read and for a write: in brackets, in a pattern of a declaration, a parameter and an assignment, through `Reflect`, `Object.defineProperty` and `defineProperties`, a spread, and a key from `Object.entries`, `Object.keys` or `for…in`.
3. Rows: the twelve forms and each route of 2, with the caller in the module and with a client that makes the call, each refused or stated as right; controls beside them that stay accepted.

## Acceptance criteria
- [x] The rows of instruction 3 have their verdicts, the false ones red before
- [x] Hand-applied mutants are killed
- [x] `node scripts/compare-outputs.mjs --base <base>`: each lost declaration explained; the 44 that T-P6-321 gained are looked at by name
- [x] EL-COMP-005 §2.1 states the rule, and no text names the hole as open any more
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T01:19Z · obj-O6-rev-382 · filed and claimed for obj-O6
- Author: a7fb9eca0ca867727, on top of tsl/O6-O5-landing. Review: a4acaf9379d5cf3d7. The programs of the reviewer become rows.

### 2026-12-28T04:01Z · obj-O6 · claimed → review
- Did, in `packages/front/src/lower/module-init.ts`: a name is known by what the source writes, never by its type. `stringKeys` answers the names a key can be: a literal, a `const` that holds a known name or runs over a list written in its loop, a conditional of two. A symbol of the global `Symbol` and a number that the program computes name none of the members this scan asks for. Every other key can be any name: it reads a prototype, a writing member where it is handed on, and the Function constructor out of a function. The rule holds in brackets, in patterns, in `Reflect.get` and `getOwnPropertyDescriptor`. EL-COMP-005 §2.1 states it.
- Acceptance:
  - `packages/front/test/computed-key-of-a-class.test.ts`, `support/computed-keys.ts` → 177 rows, 117 refused and 60 extracted. Node runs each one that it can load; the programs with a `namespace`, those with a script and those about `Array.from` are judged only.
  - 32 test files (all that name TSL-E244 or `module-init`, the panic sweep, the guards) → 2,266 passed, 3 failed, all three the written list of the panic sweep, corrected in b1ef047b0. Then the sweep and 6 files of the translator, the unsound and the false-theorems suite among them → 219 passed.
  - Static steps 12, 60, 70, 82, 83, 84 → ok.
- Tree: b5b1add7133e7465c598915bb942802013d66114, head b1ef047b0 of `tsl/O6-keys-on-joint`, on 7a7e28d00 (`tsl/O6-O5-O1-landing`). `tsl/O6-computed-keys` (37e62588d, on 15d5e1334) is an old state. a596cfcbf3abba6f2 joins this with T-P6-457 on `tsl/O1-T457-T455`.
- Outputs: `compare-outputs: 12 of 663 programs changed (outcome 1, TSIR 12, Lean 1); 1 new, 0 gone; 7a7e28d00 → worktree`, on 7e5d4f3a3; b1ef047b0 changes a test list and recordings only.
  - Lost, by name, all of them: `byPort`, `byPortYield`, `byPortValue` of `packages/front/test/fixtures/dictionary-prototype/effect.ts` (TSL-E217), for the two services they read. They are right programs, refused though right: other functions of the program read `d[k]` out of a dictionary. The rows of T-P6-432 run on that file alone now, and a new test says that the three are refused beside `input.ts`.
  - No program of `fixtures/generality` loses or wins a declaration. In 10 programs only the text of an entry or a diagnostic changes: it names one writer more. (`zod` and `tempo` are among them; `unsound-programs` too.)
  - The 14 fixture declarations that rule A cost on 15d5e1334 (`h14.ts`, `h18.ts`, `r1.ts` of `unsound-programs`) are refused without it as well on the joint branch, so they are no loss of this task any more.
  - Two constants of a real project, `ANY` and `ALL` of std-semver, were lost on the way after the join, for `values[index]` with `let index = values.length`. The `length` of a list that the source writes out is a known number since; they are extracted.
  - The 44 that T-P6-321 gained all stay: the three above were extracted before it too.
- qadi: the census (`tsl-census.mjs`, each file alone) equals the committed `qadi.json`. Because that cannot show what one file does to another, all of `packages/core/src` was extracted as one program too, before and after: 115 extracted, 515 refused, no declaration differs.
- What the rule costs: in code that is not extracted, a key that is a parameter, comes from `Object.keys`, is an index of a callback or `Math.floor(…)` refuses the reads of a class whose instance is handed on in the same program. No real project here has that; one that does would lose them.
- The assumption about a caller from outside who passes a value of another type: no entry of the report names it. It is a line under O9.
- Baseline-only: no full run (§9.2).
- Probes: 40 mutants on the first form, all killed. 37 on the joined one: 33 killed; one survivor got a row (a `const` of a `for…in`), two were lines without effect, now removed, and one, the write in `memberByName`, is a line of T-P6-449 that my rows do not reach. 3 on the rule for `length`: killed, one of them after a row was added.
- Regenerated artifacts: four recordings.
- Flakes: none.
- Evidence: this entry.
- Deviations: two unknown names in a row still lead from any object to the Function constructor; that is T-P6-461, and §2.1 says so. Instruction 3 names `Object.entries` and spreads: a key from them is an unknown name like any other, and there is no row for each.
- Review: a868d9042a7000864 approved the code at 7e5d4f3a3.
- Next: the review of the join, and the landing.

### 2026-12-28T05:02Z · obj-O1-rev-430 · review → done
- Did: independent review of the rule at 7e5d4f3a3, of the join with T-P6-457 at 1b0003038, and of its rebase efe411f5d. This head adds four test rows to efe411f5d and changes no other line of `packages`, `scripts`, `spec`, `lean` or `tests`; the list of changed recordings is the same.
- Acceptance, run by the reviewer on this head: `computed-key-of-a-class`, `members-handed-on`, `module-state-chosen-this` → 1,261 passed. The other runs are the author's. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: 3d3d01bd22d2f154a37209aeb8af5bc8e97b2f81, head 6536cdc16 of `tsl/O1-roots-and-keys`; base 937e1ae23.
- Baseline-only: no
- Probes: the reviewer's own programs, run in Node and in Lean on 9ea3b8a59, whose source differs from this head in a comment only. A replaced member that is reached by a computed key gives no false result. Those that do give one are false on main too: five that replace a built-in (`Array.prototype[Symbol.iterator]` and `Symbol.for`; the report lists the assumption `a:realm.1` for each) and one of T-P6-466. The author's mutants were not repeated.
- Regenerated artifacts: four recordings.
- Flakes: none
- Deviations: `byPort`, `byPortYield` and `byPortValue` of `dictionary-prototype/effect.ts` are right programs and are refused now; accepted, T-P6-468.
- Open: T-P6-461, T-P6-466, T-P6-468.
