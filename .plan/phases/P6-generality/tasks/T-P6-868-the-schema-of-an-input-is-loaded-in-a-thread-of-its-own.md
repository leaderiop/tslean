---
id: T-P6-868
title: "The module of a schema that inputs are drawn from runs in a thread of its own, with a clean start"
phase: P6
lane: process
status: review
owner: obj-O1
claimed_at: 2027-01-02T02:20Z
size: M
priority: critical-path
depends_on: [T-P6-867]
human_gate: null
touches:
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/emitted-form.test.ts"
  - "packages/cli/test/schema-domain-report.test.ts"
  - "packages/drt/src/clean-start.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/schema-draw.ts"
  - "packages/drt/src/schema-thread.ts"
  - "packages/drt/src/schema.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/without-runner.ts"
  - "packages/drt/test/one-throw.test.ts"
  - "packages/drt/test/schema-gate.test.ts"
  - "packages/drt/test/schema.test.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/support/node-stubs.d.ts"
  - "scripts/lib/drt-mutation-key.mjs"
  - "spec/changes/CCR-EL-869.md"
  - "spec/components/009-drt-encoding.md"
  - "tests/drt-mutation-key.test.ts"
  - "tests/program-runs.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-869
---

# T-P6-868 — The module of a schema that inputs are drawn from runs in a thread of its own

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, from a question of the coordinator in T-P6-867.

## Goal

No code of the program runs in the thread of ts-lean.

## Why

`loadSchema` (`packages/drt/src/schema.ts`) imports the module of an Effect schema into ts-lean's own thread. Its top level runs there, and so do the checks of the schema, when inputs are drawn and when a given input is judged to be in the domain. All other code of the program runs in a worker or in a process of its own (the table in EL-COMP-009 §8.3).

- A file that the user loads first (`--require`, `--import`, `NODE_OPTIONS`) is active there, so the domain can be another one than the program has.
- A module that changes a built-in, ends the process or leaves something behind does it to ts-lean itself.

Tried on 2027-01-02 with `runDrt`, a module of a schema and a model that answers every case wrongly (12 of 12 divergences without the change, verdict `fail`):

| What the top level of the module does | What comes out |
|---|---|
| it puts another function in the place of `BigInt` | verdict `pass`, 12 of 12 agree |
| it changes `Array.prototype.some` | the entry of the domain: 10 of 12 arguments outside, none before |
| `process.exit(0)` | the process ends with exit code 0, without a report |
| a promise that never ends, at the top level | the process ends with exit code 13, without a report |
| `for (;;) {}` | no end and no limit |

Only `ts-lean drt` loads a schema (`withSchemaDomains`, `packages/cli/src/commands/drt.ts`). In the same process follow the drawing of the cases, the comparison, the verdict, and the report. The translation, the build of Lean, the axioms and the theorems run in other processes: `verify` is a command of its own. It reads the report of the DRT, and takes from it whether the assumption on a domain is `validated` (`judgeInputDomain`). So no theorem becomes PROVEN by this, but a verdict of the DRT and an entry of `verify` can change.

## Plan

1. Measure what goes between the two threads: what a decoded value of a schema can be (an object of Effect has its tag on its prototype, which a copy loses), and what the codec does with it.
2. The schema lives in a worker with the start of `tsrunner.ts`. It draws the values and judges them, and ts-lean gets the result.

## Acceptance

- [x] A schema whose check uses what a `--require` file changes: the same inputs and the same domain as without the file; red before
- [x] A module of a schema that changes `Math.max` or calls `process.exit` at its top level does nothing to ts-lean, and the report says what happened
- [x] A module of a schema that ends the process, or never returns, gives no result that looks like one: no exit code 0, and a reason at the declaration; a row for each
- [x] The row with another `BigInt`: the verdict stays `fail`
- [x] The inputs that the corpus draws for a seed are the same as before
- [x] The row of `schema.ts` in `tests/program-runs.test.ts` and in the table of EL-COMP-009 is closed

## Handoff log

### 2027-01-02T04:10Z · obj-O1 · in-progress → review
- Did: each module of a schema runs in a worker of its own (`packages/drt/src/schema-thread.ts`, started by `SchemaModules` in `schema.ts`), with the options and the environment of the program's worker. `schema.ts`, in the thread of ts-lean, loads neither the module nor Effect; what asks Effect is in `schema-draw.ts`.
- What goes between the threads: ts-lean sends seeds, the worker draws the value, encodes it there (a copy would lose the prototypes of Effect), and sends the `tsl-value` text. ts-lean reads it and checks it against the type as every other input. To judge a value, ts-lean sends the value that Node is called with.
- fast-check does not wait for an answer, so a draw has two steps: it draws the seed (`SchemaDraw`), then one question asks for the values of all cases (`drawCases`). `generateCases` stays for functions without a schema, and throws where a schema was not asked.
- A schema that gives no answer (its module does not load, ends its thread, never returns, or a check throws or gives up; 60 s for one value): no case of the declaration runs, it is in `notRun` and in `harness` with the reason, and the verdict is `fail`. The other declarations run. Before, such a failure ended the whole command, or nothing did.
- Changed on purpose: with `--jobs` above 1 or a zone the parent loads no schema, since only the shards draw.
- Red before, green now: another `BigInt` gave `pass` with 12 of 12, now `fail` with 12 divergences; `process.exit(0)` gave exit code 0 and no report, now `fail` with the reason; a file of `--require` changed the drawn values and the judgement, now both are as without it. Without the clean environment in `schema.ts` its row is red.
- The same inputs: `describeRole` of the corpus with its `RoleName`, 3 seeds of 2,000 cases each, the same hash of all requests on main and here.
- Checks, before the rebase on 0b189fa71 (8eb940914, the same change): eight of nine quick checks exit 0, `plan-state` is red since the branch does not know the task file. All test files of the DRT, the `drt*` files of cli and five near ones: 1,451 pass, one red by T-P6-867 and repaired there. The new rows with Node 22.22.0: 50 of 50. After the rebase: the two schema files and `module-form` 54 of 54.
- Tree: 86f984b0387f50ee2717afd2564a1bf6c98ef0b2 (head 62942dd9d, branch `tsl/O1-schema-thread`); base 0b189fa71 of T-P6-867
- Not run: the corpus with the real oracle (no build of Lean in this worktree), so the pin of the corpus report is for the gate; the whole suites of front, cli and translate; `pnpm check`; mutation tests.
- A limit: what a module changes still acts on its own schema, as it does in the program. So a changed built-in can change which values the schema takes, and the report counts that.
- Next: review; it lands with or after T-P6-867.
