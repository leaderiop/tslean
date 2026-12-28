---
id: T-P6-466
title: 'A static method that a client replaces stays proven, and no entry says that it is assumed not to be: `m.C.make = () => 2`'
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-28T04:22Z
size: S
priority: critical-path
depends_on: [T-P6-441, T-P6-455, T-P6-457]
human_gate: null
touches:
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/src/foreign-reach.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/ownership/callers.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/front/test/written-class.test.ts"
  - "packages/front/test/fixtures/written-class/**"
  - "packages/front/test/reads-across-foreign-code.test.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/refused-writers.test.ts"
  - "packages/front/test/fixtures/refused-writers/**"
  - "packages/translate/test/reads-across-foreign-code.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "fixtures/golden/tsir/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-493
---

# T-P6-466 — a class that code outside can reach is state, as a constant is

> **Filed 2026-12-28T04:03Z under PROTOCOL §16** by obj-O6-rev-382, on the coordinator's question about a program of the review of T-P6-455 (`z-param-class`), which was left out as "the client's own doing". No entry says so. An edge of T-P6-316.

## Goal
A class that code outside the program can reach has an entry like that of a module constant (`a:unwritten.<name>.<n>`), and each declaration that calls a member of it rests on that entry.

## Why
```ts
class C { readonly v: number; constructor(v: number) { this.v = v } static make(): number { return 1 } }
export const mk = (): C => new C(1)
export const read = (): number => C.make()
```
A client runs `mk().constructor.make = () => 2`: `read()` goes from 1 to 2 in Node, and `read` is extracted and emitted. The entries of the module are `a:realm.1` to `a:realm.9` and one of the numeric input of the constructor; none speaks of `C`. Beside a constant `K` the same client breaks `a:unwritten.K.1`, which is there.

Run on main (4d8426763), Node against what is extracted, 1 to 2 each time and no entry:
- `export class C`, the client writes `C.make`; also when `read` calls a static method that calls `C.a()`
- the class comes from an instance (`mk().constructor`), as above
- a refused function of the program does the write, and the client hands it the class: `evil = (p) => { …; p.make = () => 2 }` with `evil(C)`, `evil(mk().constructor)`, or `go((h) => evil(h.constructor))`

Right today: a static field and a method of an instance are refused where they are read (TSL-E213), and a setter that a client puts on `C.prototype` does not change `new C(1).v`, since the field is defined on the object.

## Read first
- `packages/front/src/foreign-writes.ts`: `sharedConstants`, `foreignWriteAssumptions`
- EL-COMP-007 §9 *A value read after code outside*, EL-COMP-013 §3; T-P6-302, T-P6-441

## Instructions
1. The entry stands at the class, one for each class, when its module exports it or the program gives an instance of it or the class itself to code it does not show. Where that is not certain it stands.
2. It says what that of a constant says: no code outside writes the class, its prototype or a member; the refused code that can write it is named (T-P6-441).
3. Every declaration that calls a static method, in any number of steps, or constructs the class rests on the entry. Say in the spec what is assumed of a construction.
4. Look for other declarations that are objects a client can write and have no entry: an enum, a namespace, a function with properties. Each has a row: refused, an entry, or not possible.

## Acceptance criteria
- [x] Rows: each form above, red before, and a class that no code outside reaches, which has no entry
- [x] Hand-applied mutants are killed
- [x] `node scripts/compare-outputs.mjs --base <base>`: no declaration is lost; the new entries are counted
- [x] EL-COMP-007 §9 and EL-COMP-013 §3 state the entry
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T04:22Z · obj-O6-rev-382 · claimed for obj-O1; what a client can write, and what the model says of it
Base: the joint head of T-P6-455 and T-P6-457. Review: a868d9042a7000864. The form of the entry is agreed with T-P6-467: the id of a constant, then one clause for each way out that the program shows. Each row was run in Node, where the write changes the answer, except where it says otherwise.

| What the client writes | The read today | Then |
|---|---|---|
| a static method: exported, by an instance, by a class that extends it; called by another static method or by the constructor | extracted | an entry of the class |
| a method or a getter of the prototype that a member of the class, or a construction (`new C(1).g`), calls | extracted | the same entry |
| an inherited static method, `D.make()` of `class D extends C` | extracted | the entry of `C`, which speaks of the classes that extend it |
| a class that no code outside has | extracted, right | no entry |
| a setter of `v` on the prototype, `this.v = v` in the constructor | extracted: right with class fields defined, false without (`useDefineForClassFields: false`) | an entry of the construction, only without |
| a static field, a static getter, an accessor pair, `super.make()`, `const C = class …`, `instanceof C`, a static of an error class | refused (TSL-E213, TSL-E217) | nothing |
| a method of an instance outside its class, `c.g()` | refused (TSL-E213) | nothing |
| a property of a function, `f.n` and `f.g()` | refused (TSL-E217, TSL-E214) | nothing |
| a namespace, its functions and constants; an enum, also with strings, and its reverse names | refused (TSL-E213) | nothing |
| a `const enum` | refused; no object in Node, so no client writes it | nothing |
| an object literal of functions, exported, also `as const` | refused where it is called (TSL-E214); its constant has an entry | nothing |
| the same under `Object.freeze` | refused; no write is possible | nothing |

A refused function of the program that is handed the class is named in the entry, as for a constant (T-P6-441).

### 2026-12-28T05:08Z · obj-O6-rev-382 · in-progress → review
- Tree: 8eb002d77 on `tsl/T-P6-466`, two commits on efe411f5d (the joint head of T-P6-455 and T-P6-457).
- Did: `ownership/callers.ts` finds what can give a class to code outside (its name, an instance, a member that is refused and has it as `this`, a class that extends it); `foreign-writes.ts` writes the entry `a:unwritten.<class>.<n>`, in the form of a constant, with one clause for each way out; the construction has an entry of its own where the build defines no class fields. `verify` gives the entry to the members of the class. The rule is EL-COMP-007 §9, *A class of the program*.
- Rows: `written-class.test.ts`, 63; `t466.ts` in the unsound suite.
- Runs: `written-class` 63 passed; the unsound suite 22; 62 test files that read a changed fixture or rule: 2,242 passed and one failed, the list of entries of a fixture whose class `Box` now has one; the list is corrected and that row passes. `record-tsir --check`: 435 recordings are what the front end gives. `verify --gate`: pass, 956 PROVEN, after a new DRT run. Typecheck, steps 12, 13, 70, 73, 82 to 85 and the CCR check: ok. Step 90 was stopped after 60 s and is left to the gate.
- Outputs: `compare-outputs: 32 of 669 programs changed (outcome 2, TSIR 32, Lean 0)` against efe411f5d. The two outcomes are the added programs of the unsound suite. No declaration is lost. The rest are new entries, and one that goes: the private class `Hidden` of `reads-across-foreign-code`, which nobody outside can get.
- qadi: the census equals the committed one. The generality census runs with the same result line; luxon is refused as a project there.
- Mutants: 35 by hand. 29 were killed at once. Four more after new rows (`new.target`, a target without the field flag, more writers than an entry names, the place of the entry). One showed a needless condition, a static field with `this`, which is removed. One survives and is left: a class that is an argument of `new` counts as handed out; no kept program with that form was found.
- For the rebase: the revisions of EL-COMP-013 and spec/README collide with T-P6-454; the report, the digest and the DRT record are to be made again.
- Evidence: this entry.

### 2026-12-28T05:39Z · obj-O1-rev-430 · review → done
- Did: independent review at 8eb002d77. This head, 74343bb41 on 9c46300a3, has the same changed lines outside the plan, the recordings and `.reports`, but for the revision numbers of the spec; the list of changed recordings is the same.
- Acceptance, by the reviewer on 8eb002d77: `written-class`, both `reads-across-foreign-code`, `function-input-register`, `unsound-programs` → 393 passed. By the author on 74343bb41: 68 files, 1,585 passed, all of `packages/cli/test` among them; `record-tsir --check` and `verify --gate` pass. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: a23087813b07ac8a0b7dc611c908045b30f69b17; base 9c46300a3.
- Baseline-only: no
- Probes: 82 programs of the reviewer's own with a class and a `read`. In 68 a client changes the answer of `read` in Node: `read` is refused in 9 and has the entry of the class in the other 59. Where nothing leads out of the program there is no entry. Decorators and script files were not tried. The author's mutants were not repeated.
- Regenerated artifacts: the report, the digest and the DRT record, by the author; to be made again where the branch is put on T-P6-429 and T-P6-439, with new revision numbers.
- Flakes: none
- Deviations: one mutant survives, a class that is an argument of `new` counts as handed out; accepted, since the reviewer too found no program that is extracted with that form.
- Open: none
