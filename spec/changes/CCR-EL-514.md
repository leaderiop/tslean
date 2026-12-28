---
date: 2026-12-28
task: T-P6-522
---

CCR-EL-514 — T-P6-522 (TSL-S2): a module of Node that runs a text, loads a file or hands out what another module holds (`node:vm`, `createRequire`, `process.getBuiltinModule`) reaches the state of every module, so the constants and classes with state are refused as with `eval`. A program that takes a debugger (`node:inspector`, `node:repl`) or `node:ffi` is refused whole, `TSL-E248`. Tests: `packages/front/test/node-modules-that-run-code.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-514 — T-P6-522: §2.1 names the modules and exports that count, by a decision for each export, and which uses of `process` and seven other modules do not count, and why a debugger refuses the whole program.

## spec/components/008-tsl-diagnostics.md

CCR-EL-514 — T-P6-522: `TSL-E248`.
