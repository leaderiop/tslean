---
id: T-P6-466
title: 'A static method that a client replaces stays proven, and no entry says that it is assumed not to be: `m.C.make = () => 2`'
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P6-441]
human_gate: null
touches:
  - "packages/front/src/foreign-writes.ts"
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
- [ ] Rows: each form above, red before, and a class that no code outside reaches, which has no entry
- [ ] Hand-applied mutants are killed
- [ ] `node scripts/compare-outputs.mjs --base <base>`: no declaration is lost; the new entries are counted
- [ ] EL-COMP-007 §9 and EL-COMP-013 §3 state the entry
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
