---
id: T-P6-631
title: "A Proxy in one function leaves the classes of the program alone where the source shows that it cannot reach them"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-31T08:57Z
size: M
priority: normal
depends_on: [T-P6-329]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/a-proxy-beside-a-class.test.ts"
  - "packages/front/test/fixtures/construct-coverage/classes/input.ts"
  - "spec/components/016-construct-coverage.md"
  - "spec/changes/CCR-EL-776.md"
  - "docs/unsupported-features.md"
  - "vitest.config.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "packages/front/test/fixtures/module-statements-proxy/proxy.ts"
  - "packages/translate/test/module-statements.test.ts"
  - "packages/translate/test/recorded/**"
kpis: [TSL-C4]
adrs: []
evidence: []
ccr: CCR-EL-776
---

# T-P6-631 — A Proxy beside a class

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7-rev-421, on the coordinator's order, from the measurement of T-P6-329.

## Goal
A function with `new Proxy` is refused alone. The methods and the constructor of a class in the same program stay accepted, where the source shows that the proxy cannot reach the class.

## Why
Instruction 5 of T-P6-329: what is refused for good is refused per declaration. That holds for functions and not for classes. With `export function newProxy(p: P): number { return new Proxy(p, {}).a }` and an unrelated `class Fields` in one program, `Fields.doubled` and `Fields.constructor` are refused `TSL-E244` ("Fields holds module state that the function newProxy … can write").

A class is an object that others can write (`Fields.prototype.doubled = …`), and what a proxy runs is not always in the source. So the refusal is right wherever the proxy, its handler or its target can come to the class.

## Instructions
1. Find why the unit of the proxy counts as code that may write the class, and which other forms fall under the same rule.
2. List the ways from a proxy to a class: the handler or the target names it, an instance (`constructor`), a base or derived class, a namespace object, a value from a caller or from a package that nobody read, what builds code from text, `globalThis`. Each is a program that runs in Node.
3. Accept the class only where the source excludes every one of them. In doubt the refusal stays.
4. Ask the same of `new WeakRef`, `import(x)` and `eval`, and say which can be narrowed. A direct `eval` sees everything in its scope.
5. Change *Refused for good* in EL-COMP-016, with a sample for a class beside a proxy.

## Acceptance criteria
- [ ] Each way of step 2 is a row with Node's answer, and the class stays refused in it
- [ ] An unrelated class beside `new Proxy` is accepted, red before the change
- [ ] Hand-applied mutants of each new condition are killed
- [ ] The unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T08:57Z · obj-O9 · claimed
- Branch `tsl/T-P6-631`, on main, on the coordinator's order. Nothing of it was on main or on a branch. Counted first: no file of the scored libraries has `Proxy`, `WeakRef` or `eval`, and the 2 `TSL-E244` there have other causes, so it brings 0 declarations of them. First slice: `new Proxy` with a handler that is written in place.
