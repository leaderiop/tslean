---
id: T-P6-664
title: "The global object and a `constructor` under another type can hold a function that gives a base"
phase: P6
lane: front
status: claimed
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
- [ ] The three programs are rows with Node's answer, silent before and with the entry after.
- [ ] Rows that stay without an entry: `x.constructor.name`, and `globalThis` that is only read by a known name.
- [ ] The limit about the global object is out of §10.
- [ ] Both prices are in the handoff.
- [ ] Hand-applied mutants, one for each condition, are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
