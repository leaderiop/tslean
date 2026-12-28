---
id: T-P6-522
title: "A module of Node that runs a text or loads a file (`node:vm`, `createRequire`, `node:inspector`, `getBuiltinModule`) writes module state, and `read` is extracted with the old value"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-28T15:10Z
size: S
priority: critical-path
depends_on: [T-P6-467]
human_gate: null
touches:
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/node-exports.ts"
  - "packages/front/src/lower/node-modules.ts"
  - "packages/front/test/node-modules-that-run-code.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/support/node-stubs.d.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "tests/vitest-projects.test.ts"
  - "vitest.config.ts"
  - "spec/changes/CCR-EL-514.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-514
---

# T-P6-522 — Modules of Node that run code

> **Filed 2026-12-28T15:10Z under PROTOCOL §16** by obj-O6-rev-382, for O1 (no false result): slice A of T-P6-521, agreed with the coordinator, so that it lands without waiting for T-P6-498.

## Goal
A program that takes one of these functions out of Node is refused where it holds state, as a program with `eval` is; one that takes a debugger is refused whole.

## Why
```ts
import { runInThisContext } from "node:vm"
export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
export const evil = (code: string): void => { runInThisContext(code) }
```
The text can load the module and write `S`. Node reads 2, `read` is extracted with 1, and no entry says anything. Seen on main at af6c0fb9c, the same with `createRequire`, a session of `node:inspector`, `node:repl`, `run` of `node:test` and `process.getBuiltinModule`.

## Decided by the coordinator, 2026-12-28
- Every module of `builtinModules` of Node 22.22.0 and 26.13.0 is decided once, with a reason in the table; one that is not in the table is refused, so that a later Node opens no hole.
- Each candidate is run in Node; those that cannot reach the state stay allowed. A type-only import stays allowed.
- A program that takes `node:inspector`, `inspector/promises` or `repl` by value is refused whole. What built code can do with the inspector becomes a named condition, in T-P6-521.
- If a recording or a result of qadi, tempo or zod changes, the coordinator is told before it is changed.

## Measured, both versions of Node
- A text that names no module starts a worker, which stops the main thread and writes a local, a parameter and a module constant that is a number (`Debugger.setVariableValue`).
- `Debugger.setScriptSource` replaces the body of a function on 22.22.0, where the change does not touch the top level of the module; 26.13.0 no longer has it.
- A frozen object keeps its value. A built-in (`Math.max = …`) needs no inspector.

## The price, measured 2026-12-28
Against main 4dec48a3a: 0 of 703 programs changed (tempo and zod among them), and the census of qadi is the same file. Hardly any of them uses a module of Node. In our own `packages/cli` and `packages/drt` 25 of 260 extracted declarations are lost: 25 constants that no module exports, no function. The imports of `node:child_process` and `Worker` alone take them all; T-P6-521 has the count by form and wins them back under a named condition.

## Instructions
1. The table, `packages/front/src/lower/node-modules.ts`, and the uses of it: an import, a re-export, `import()`, `require`, a member of `process`.
2. A row for each form, run in Node where Node can show it.
3. The rule in EL-COMP-005 §2.1 (CCR-EL-514).

## Acceptance criteria
- [ ] Each form is refused, and the message names the place; the harmless modules, names and types stay extracted
- [ ] A test fails when the running Node has a module that nobody decided
- [ ] Each changed recording, golden and census number has a cause
- [ ] Hand-applied mutants of each new branch are killed
- [ ] Step 89 green for both libraries
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
