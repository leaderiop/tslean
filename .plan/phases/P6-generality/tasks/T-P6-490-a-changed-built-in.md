---
id: T-P6-490
title: "A file of the project writes to a built-in (`Math.abs = f`), and what uses the built-in keeps a theorem about the original"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-28T09:18Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/function-through-a-key.test.ts"
  - "packages/front/test/support/function-keys.ts"
  - "packages/front/test/support/members-given.ts"
  - "scripts/lib/gate-rules.mjs"
  - "packages/translate/test/fixtures/unsound-programs-any-key/src/t468.ts"
  - "packages/front/src/lower/changed-built-in.ts"
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/src/lower/built-in-writes.ts"
  - "packages/front/src/lower/built-in-unshown.ts"
  - "packages/front/test/shown-target.test.ts"
  - "packages/front/test/support/shown-target-programs.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/project-code.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/support/changed-built-in-programs.ts"
  - "packages/front/test/changed-built-in-table.test.ts"
  - "packages/front/test/support/members-handed-on.ts"
  - "packages/front/test/members-handed-on.test.ts"
  - "packages/front/test/refused-writers.test.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "docs/getting-started.md"
  - "spec/changes/CCR-EL-504.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/front/test/fixtures/panic-changed-built-in/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "vitest.config.ts"
  - "packages/front/src/foreign-writes.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "spec/components/013-tsl-report.md"
  - "packages/front/src/lower/shown-value.ts"
  - "packages/front/test/shown-value.test.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/tsir/src/graph.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
---

# T-P6-490 — Who uses a built-in that the project changes

> **Filed 2026-12-28T09:12Z under PROTOCOL §16** by obj-O6, for O1 (no false result), on the coordinator's order. Found while T-P6-461 was written; seen on main at 0daebb936.

## Goal
Where the source of the project shows a write to a built-in, nothing that uses this built-in keeps a theorem about the original.

## Why
The first realm assumption (EL-COMP-007 §10) is "builtins unmodified". It is reported, not enforced. Where a file of the project writes to a built-in, we know that it is false for this project, and we still print it as a mere assumption. The write is refused; the reader is not.

14 programs, each with `export const f = (x: number): number => Math.abs(x)` (or `s.trim()`, `xs.includes(1)`) in `a.ts` and one write in `b.ts`. In all 14 Node gives the changed answer (`f(-1)` is -1) and `f` stays extracted, with 1:

| write | |
| --- | --- |
| `Math.abs = g`, at the top of the file, in a function that the file calls, in a function that is exported and called from outside | assignment |
| `(Math as { abs: unknown }).abs = g`, `Math["abs"] = g`, `const m = Math; m.abs = g` | the same under a cast, in brackets, by another name |
| `globalThis.Math.abs = g`, `(globalThis as any).Math = { abs: g }`, `Object.defineProperty(globalThis, "Math", …)` | through `globalThis`, and the whole object |
| `Object.assign(Math, { abs: g })`, `Object.defineProperty(Math, "abs", …)`, `Reflect.set(Math, "abs", g)` | a call that writes |
| `String.prototype.trim = g`, `Object.assign(Array.prototype, { includes: g })` | a prototype |

## What counts as visible
A write in the source of the project whose target the source shows to be a built-in object, its prototype or `globalThis`, by origin and not by name (ADR-EL-005):
- an assignment, a compound one, `++`, `delete`, a pattern or a loop head that stores there;
- `Object.assign`, `Object.defineProperty`, `defineProperties`, `setPrototypeOf`, `Reflect.set` and its likes;
- through a `const` that holds the built-in object, a cast, brackets with a known name, `globalThis`;
- in any file of the project, also in code that is refused, and also where nobody seems to call it.

Where the written name is not known (`Math[k] = g`), each member of the object counts as written. Where the whole object is replaced, so does each of its members.

A write that nobody can see stays with the reported assumption: in a package, in code built at run time, behind a value whose way is lost. The report must not say more than that.

## Instructions
1. The 14 programs as rows, red, then a sweep: each form of a write × a function, a method of an instance and a constant of a built-in.
2. What uses the built-in is refused, transitively, and the message names the write (file, line).
3. Which code of ours knows which built-in a member is: the catalogue. One list, no second one.
4. A project that adds a member of its own (`Array.prototype.last = …`, a polyfill behind `if (!Array.prototype.at)`) changes nothing that the model knows, or something: decide by the name that is written, and count both kinds in the real projects.

## Acceptance criteria
- [ ] No program of the sweep keeps a theorem that Node refutes
- [ ] The message names the write
- [ ] A write to a member that the model does not use refuses nothing
- [ ] The report states the assumption only for what the source does not show (EL-COMP-007 §10 says so)
- [ ] The loss in the real projects is counted

## Handoff notes

### 2026-12-28T09:18Z · obj-O5 · todo → claimed
- Branch `tsl/O5-changed-built-in`, on the second train (10eefad43), which stands on landing 3 and changes `extract.ts`, `module.ts` and `realm.ts`. The change of the spec is CCR-EL-504. Reviewer: a868d9042a7000864.
