---
id: T-P6-522
title: "A module of Node that runs a text or loads a file (`node:vm`, `createRequire`, `node:inspector`, `getBuiltinModule`) writes module state, and `read` is extracted with the old value"
phase: P6
lane: front
status: done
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
- [x] Each form is refused, and the message names the place; the harmless modules, names and types stay extracted
- [x] A test fails when the running Node has a module that nobody decided
- [x] Each changed recording, golden and census number has a cause
- [x] Hand-applied mutants of each new branch are killed
- [x] Step 89 green for both libraries
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T19:20Z · obj-O1 · claimed → review
- Did: `lower/node-modules.ts` and `lower/node-exports.ts` decide each module and export of Node; `lower/module-init.ts` asks them at an import, a re-export, `import()`, `require` and a member of `process`. The rule is in EL-COMP-005 §2.1 (CCR-EL-514), the text of TSL-E244 in EL-COMP-008.
- Head: e3b8025b2 on main c89424e85, tree f29add215. Range-diff against the approved 8a5705854: 20 commits "=", 1 new. The new one puts the two new source files on the list of the mutation scope (`.plan/mutation-scope.json`, `tests/mutation-scope.test.ts`); `static-steps` and two rows of `tests/` were red without it.
- Acceptance, on e3b8025b2: `node scripts/gate.mjs --task T-P6-522 --only static-steps --asked-by HEAD --front whole` exit 0; `node scripts/run-check.mjs --step 89-generality-proofs` passed (exit 3, a partial run), both libraries, tempo 82 theorems PROVEN; `tests/mutation-scope.test.ts` and `tests/vitest-projects.test.ts` 14 of 14.
- Acceptance, on 2cb0d658f (the same without the last commit): `source-readers`, `source-rows`, `guards` exit 0; the panic sweep, the 225 rows of this task, the module-state, diagnostics, hygiene and panic tests, 11 files, 2444 passed.
- Acceptance, on a36537359: all of `tests/`, 2610 passed, 6 failed. Two are the list above. One (`test-reuse`, "everything runs once") passes alone, 40 of 40. Three (`tests/differential/evaluate-decision.differential.test.ts`, `fiber.succeedWith is not a function`) are red on main too: the qadi checkout beside this one has effect 4.1.2, this one 4.0.0-rc.117.
- Compared at 841fec2c4 with main 4dec48a3a; `packages/front/src` and `spec` have not changed since: 0 of 703 programs changed; the 8 configurations of tempo, zod, std-semver, luxon and compare-versions the same; the census of qadi the same. No recording, golden or census number changed.
- Probes: 88 mutants by hand, 83 killed; 5 stay (29, 30, 38, 69, 73), each with a reason the reviewer accepted. The 78 rows that run in Node hold on 26.13.0, and at 790b60b94 on 22.22.0.
- Price: 25 of the 260 extracted declarations of packages/cli and packages/drt go from extracted to TSL-E244, all constants that no module exports; the first cause is `packages/cli/src/lean/adapter.ts:215`. T-P6-521 wins them back. In cli: `claims.ts` HEX64; `commands/report.ts` REGENERATE; `commands/verify.ts` MODULE_WIDE_ID; `corpus.ts` GENERATED_LEAN_MARKER; `lean/compiled.ts` SETTINGS; `lean/diagnostics.ts` LAKE_HEADER, LEAN_HEADER, UNLOCATED, LAKE_LINE; `lean/lakefile.ts` NAME_LINE, SRC_DIR_LINE; `lean/scenario.ts` NOISE; `lean/source-scan.ts` CHAR_LITERAL, NOT_A_TERM_START; `pipeline/locate.ts` DECL_START, OF_THE_COMPILER, OF_THE_ELABORATOR, IMPORTS_LEAN; `tsl-c3.ts` LOCATED_REALMS. In drt: `arbitrary.ts` ASTRAL_CHARS, HIGH_BMP_CHARS, GROUP_WEIGHT, PRIMITIVE_KEYS; `effect-gate.ts` DEFECTS; `tsrunner.ts` LEDGER.
- Flakes: `test-reuse` above, load over 60.
- Deviations: `pnpm check` is left to the sentinel (§9.2).
- Open: `gate.mjs --only <check>` exits 0 without a word when the change does not ask for that check, so step 89 was run by its own name. T-P6-539 (`require` of a file) and T-P6-543 (import cycles) stand on this head.

### 2026-12-28T19:17Z · obj-O1-rev-430 · review → done (head e3b8025b2)
- Did: independent review in several rounds; the holes found in the earlier heads are closed by rows. Rule, code and text were approved at 841fec2c4; `packages/front/src` and `spec` have not changed since.
- Range-diff of 8a5705854 against e3b8025b2: 20 commits "=", one new, read here: it puts the two new source files on the list of the mutation scope.
- The guard of the spawning tests (`tests/vitest-projects.test.ts`): old and new rule compared over 3,622 script files; only `node-exports.ts` and `node-modules.ts` are judged differently.
- Mutants, run by the author, none by the reviewer: 83 of 88 killed. The reasons for 29, 30, 38, 69 and 73 were checked by reading and hold. The reason for 80 did not; it has two rows now and is killed.
- Acceptance, by the reviewer on e3b8025b2: `npx vitest run --maxWorkers=2 tests/mutation-scope.test.ts packages/front/test/node-modules-that-run-code.test.ts` exit 0, 229 passed; `check-plan --touches-diff T-P6-522`: 13 changed paths, all inside.
- By the author, not repeated: the 703 programs, the 8 configurations, qadi, the panic sweep, the quick checks, step 89, and `tests/` as listed above. In step 89 both proof libraries pass, so no proven property of a foreign project is lost; that is taken from the entry above.
- Price: the 25 constants above are the same 25 that the reviewer read out of the two result files.
- Tree: f29add2152b12109e0b97b19e75e4bcf4db9a565 (e3b8025b2)
- Not run: the gate.
- Valid for one move, onto a later main, if the range-diff shows only "=". Otherwise the head goes back to the reviewer.
- Baseline-only: no
- Probes: the reviewer's programs of the earlier rounds and six on writes to `mock`
- Regenerated artifacts: none
- Flakes: none by the reviewer
- Deviations: none
- Open: two forms that only the keyed reads of T-P6-498 refuse (`Reflect.get(t, n)`, `(o as any)[k]`) are rows for T-P6-521.
- Next: the gate.

### 2026-12-28T20:49Z · obj-O1-rev-430 · done → done (head 7066b6aaf)
- Did: read 7066b6aaf, one commit on ecdbdc714. The two loops of `refusals` in `lower/module-init.ts` searched the whole text of a file for each of its units; `filesWhere` asks once for each file. The files come from the same units that are looked up afterwards, the two regular expressions keep no state, and the order of the units is as before, so no answer changes.
- The move from e3b8025b2 to ecdbdc714 on main 0104f8575: each commit "=" but the one for the mutation scope, where a comment names `compiler-options.ts` too. Read, and right.
- Acceptance, by the reviewer on 7066b6aaf: `npx vitest run --maxWorkers=2 packages/front/test/node-modules-that-run-code.test.ts packages/front/test/module-init-names.test.ts` exit 0, 229 passed. 22 programs that load code from a checked JavaScript file: each refuses the state, as on ecdbdc714; the control is extracted. `check-plan --touches-diff T-P6-522`: 14 changed paths, all inside.
- By the author, not repeated: the processor time before and after; taking back either change makes the new row red.
- **A condition of this entry, not seen yet:** `compare-outputs` of 7066b6aaf against ecdbdc714 with 0 changed programs. The author runs it. If a program changed, this entry does not hold.
- Tree: 861dc3f30d408e0e95bb8c8ec6c801e22335397e (7066b6aaf)
- Not run: the gate. `pnpm check`: deferred to the sentinel (§9.2).
- Baseline-only: no
- Probes: no mutant by the reviewer
- Regenerated artifacts: none
- Flakes: none
- Next: the gate.

### 2026-12-29T13:17Z · obj-O3-rev-409 · done → done (what it costs, measured in a quiet window)
- One row of the front end, three runs each in turns, processor time (user + system): without this task (0e7d26780) 37.81, 37.65 and 36.93 s; with it (50fde8ad7) 37.07, 37.10 and 37.39 s.
- The means are 37.46 and 37.19 s. They differ by 0.28 s and the three runs without it by 0.88 s, so it costs nothing that this measure shows. No load of others.
- Raw numbers: `logs/522-quiet-1402.log` in `~/.cache/tslean/t526-quiet`, on the machine of the owner.
