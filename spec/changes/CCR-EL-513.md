---
date: 2026-12-30
task: T-P6-521
---

CCR-EL-513 — T-P6-521 (TSL-S2; EL-COMP-005 §2.1, EL-COMP-007 §9, EL-COMP-013 §4; ADR-EL-005): a program that runs code that nobody read (an import, a name or a member that is not shown to be harmless: a package, code behind a declaration of the project, a global or a member that a host puts there, another process or thread; and a text that is run) has two `external` assumptions. `a:unread-code`: this code writes no state of the project. It stands on each declaration that holds or reads module state. `a:unread-code.debugger`: this code does not use the debugger of the host. It stands on every declaration. Before, `verify` said PROVEN of `read () = 2` over an exported `readonly` list and named no package, while Node answers 3 after a package ran a text. A program that asks a package for `constructor` in sight has its state refused (`TSL-E244`). `Worker` and `node:child_process` no longer refuse state. `kill` counts by its signal: SIGUSR1 refuses the project (`TSL-E248`), as does a text that names the debugger as a module and is run. `a:keyed-reads` says nothing of packages any more. Tests: `packages/front/test/code-out-of-a-package.test.ts`, `packages/cli/test/function-input-register.test.ts`.

## spec/components/005-tsir-v0.md

CCR-EL-513 — T-P6-521: §2.1: *Code that nobody read*; `Worker`, `node:child_process` and `kill`; a text that names the debugger.

## spec/components/007-ownership-tier1.md

CCR-EL-513 — T-P6-521: §9: what no type-valid code can write, a package that runs a text can.

## spec/components/013-tsl-report.md

CCR-EL-513 — T-P6-521: §4: `a:unread-code` is an assumption of the whole program, `a:unread-code.debugger` a module-wide one.
