---
id: T-P6-490
title: "A file of the project writes to a built-in (`Math.abs = f`), and what uses the built-in keeps a theorem about the original"
phase: P6
lane: front
status: review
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
- [x] No program of the sweep keeps a theorem that Node refutes
- [x] The message names the write
- [x] A write to a member that the model does not use refuses nothing
- [x] The report states the assumption only for what the source does not show (EL-COMP-007 §10 says so)
- [x] The loss in the real projects is counted

## Handoff notes

### 2026-12-28T09:18Z · obj-O5 · todo → claimed
- Branch `tsl/O5-changed-built-in`, on the second train (10eefad43), which stands on landing 3 and changes `extract.ts`, `module.ts` and `realm.ts`. The change of the spec is CCR-EL-504. Reviewer: a868d9042a7000864.

### 2026-12-28T11:05Z · obj-O5 · claimed → review
- **Tree:** branch `tsl/O5-changed-built-in`, worktree `../tsl-O5-changed-built-in`, code c9a386120, tree fc139be0c, on T-P6-489 at 24e365405 and no longer on the second train, by the order of the coordinator: `handedOn` comes from there. Nine small helpers of `module-init.ts` moved to `lower/syntax-shape.ts`, with the very text that T-P6-461 gives them on the second train, so that the two meet as equals. Spec: CCR-EL-504 (EL-COMP-007 §10, 005 §2.1, 008 `TSL-E244`).
- **Rule** (`packages/front/src/lower/changed-built-in.ts`), after the lowering:
  - `builtInChanges` finds each write to a built-in in every file of the project. It starts where the name of a library object appears, or a value that is one by its type, a `__proto__`, a `constructor` or `getPrototypeOf`, and follows the value through names, patterns, parameters, results and conditionals. A key that is not known, a new prototype, and an object that goes where it cannot be followed count for every member.
  - `usersOf` finds the declarations that use such a member: by its name, by a key that nobody knows, through a constant, a field of the class or a function of a package, and, for the members that the language or another built-in reads without a name (`READ_UNNAMED`, every symbol and index), by the syntax and the calls that read them. Each is refused `TSL-E244`, its users `TSL-E217`.
  - The catalogue says what a member is and what a call writes. There is no second list of either.
- **Where I chose:** a constructor handed to a place that holds a function (a list, a field, a parameter with a signature) is there to be called and does not count as written; handed to anything else outside the project it does. So `expect(x).toBeInstanceOf(Date)`, where the package declares a type parameter, costs the functions that use `Date`, if the tests are in the same project. The other side of that choice, and what else stays with the assumption, is in EL-COMP-007 §10.
- **Acceptance:**
  - [x] The 14 programs: `f` is refused in all, `TSL-E244`. The sweep in `changed-built-in.test.ts` (178 tests): each way of writing with a function, a method and a constant, run in a realm of Node. For the users, Node was asked too: 56 functions times every member of every built-in, and each function whose answer changes is found.
  - [x] The message: "f uses `Math.abs` in line 1, and b.ts:2 changes it", in every row.
  - [x] 27 pieces of harmless code beside five functions, one of them a member that nobody uses: all five stay. `changed-built-in-table.test.ts` has the exact answer of 83 writes and 28 users, so that a rule which finds too much fails as well.
  - [x] EL-COMP-007 §10 says which writes the source shows and what is left to the assumption.
  - [x] The loss, against 24e365405: compare-outputs, 1 of 683 programs changed, `zod`: 3 of 29 extracted functions, those that use `Date`. One of its test files replaces `globalThis.Date`. The census of qadi and that of the libraries (step 88) are the same. Writes to a known member: zod 38, tempo 2 (`Intl.DurationFormat`), compare-versions 0. Members of a project's own: none in any of them. qadi: no write in the sources of its nine packages.
- **Mutants:** 85 by hand, 82 killed at first or by a row added for them. Two had no answer because their condition was needless, and it is gone. One is left, which takes the first of several writes of one member: it changes the time only.
- **Checks:** 10 test files of the front end, 1858 passed, with TMPDIR inside the worktree. `tsc`, the hygiene of the front end and `spec-changes --check` are clean.
- **Time:** the search costs 0.3 s in zod (82 files) and 0.06 s in tempo (145 files). Users are only looked for where a write was found.
- **Not run:** the gate, a whole package suite, Stryker.
- **Known limit:** a class that extends one of the program has no extracted constructor (`TSL-E121`), so nothing is asked of its base. If that changes, the fields of the base count for it.
