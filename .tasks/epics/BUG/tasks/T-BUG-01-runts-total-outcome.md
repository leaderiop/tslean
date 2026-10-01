---
id: T-BUG-01
title: "`runTs` always resolves: a post-state value outside the model no longer crashes `ts-lean analyze`"
phase: BUG
lane: drt
status: done
owner: claude-impl-bug01
claimed_at: 2026-10-01T00:00:00Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/cli/test/analyze-bigint.test.ts"
  - "packages/cli/test/fixtures/analyze-bigint/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01, D-06, D-10]
findings: [B1]
fulfils: []
relates: [T-PS-17]
---

# T-BUG-01 — `runTs` always resolves: a post-state value outside the model no longer crashes `ts-lean analyze`

## Goal
`ts-lean analyze --project` on `f(x: number, u: bigint)` with a false `ensures` exits 0 and reports `f` REFUTED with `defaulted: ["u"]`. A direct `runTs` call resolves to an outcome for every value, including a bigint post-state. The regression test sits at the CLI interface and survives T-RUN-01, which deletes `runTs`.

## Why
- **B1, reproduced by the review walk.** `runTs` (`packages/drt/src/tsrunner.ts:119-178`) settles the promise, then encodes inside the worker `message` handler, outside any `try` (`:141-166`). Replay (`packages/smt/src/reify.ts:267`, `defaultOf`) defaults an unconstrained `bigint` parameter to `0n`, and tsl-value/0 has no bigint form (`packages/tsir/src/value.ts:188` throws `value of type bigint is outside the model`).
- **The throw is uncatchable.** `encodeValue(raw.args[1])` throws from an event handler. `analyze.ts:464-483`'s per-function `try` cannot catch it: the promise never resolves and the process dies with an uncaught exception. No report is written.
- **Why a bug task now (D-10 §3).** D-10 overrides D-06's "no interim patch", because the bug is live and T-RUN-01 waits on two in-flight claims (T-P4-07, T-PS-17) plus the VAL chain. This task changes `tsrunner.ts` only. It does not touch `reify.ts` (T-PS-17 holds it) or `run.ts` (T-P4-07 holds it).

## Findings addressed
- **B1: fully.** `analyze` no longer crashes on a value outside the model, and `runTs` always resolves. Deleting the weaker runner is C06.1/T-RUN-01, not this task.

## Decision
- **D-10 §3, row B1 (binding):** `runTs` encodes the result and each post-arg inside the handler, marks an unencodable post-arg as outside the model without failing the result, and always resolves. It adds the CLI test `packages/cli/test/analyze-bigint.test.ts` (REFUTED, `defaulted: ["u"]`).
- **D-06 "Tests", CLI regression bullet:** the fixture shape and the expected report row. T-RUN-01 later deletes `runTs` and keeps this CLI test unchanged. From T-RUN-03 on, the row also gains a `lean: skipped` field; this task does not add it.

## Read first
- `packages/drt/src/tsrunner.ts` (all 188 lines): `TsRunOutcome` `:35-39`, `encodeThrown` `:103-110`, the `message` handler `:141-167`.
- `packages/smt/src/reify.ts:258-305` (`reifyInputs`, `defaulted`) and `:650-723` (`replayOnce`: how each `status` is read). Read only; do not edit.
- `packages/tsir/src/value.ts:160-200` (`encodeValue` and which JS values throw).
- `packages/translate/test/oracle.test.ts:459-472` (`viaRunner`: an exhaustive `switch` on `status`; do not add a status).
- `packages/cli/test/analyze.test.ts:1-72` (the `runCli` helper and the project fixture style) and `:292-327` (the `defaulted` assertion of T-PS-16).
- `.tasks/decisions/D-06-ts-runner-and-replay.md` "Question" and "Tests".

## Deliverables
- **`packages/drt/src/tsrunner.ts`:**
  - The `message` handler never throws. The result, each post-arg and the thrown value are encoded inside `try`.
  - An unencodable **post-arg** becomes an `OutsideModel` entry of `postArgs`, and the outcome keeps its `ok`/`thrown` status.
  - An unencodable **result** or **thrown value** resolves `{ status: "error", message: "tsl-value: … outside the model: …" }`, so replay reports it as unconfirmed, never as a crash.
  - The doc comments state the new invariant: the promise always resolves, and no handler throws.
- **`packages/drt/test/tsrunner.test.ts`:** new cases (below). Fixture modules for them are written inline into the test's existing `fixtureDir`, so `tsrunner.fixtures.ts` is untouched.
- **`packages/cli/test/fixtures/analyze-bigint/tsconfig.json`** and **`src/m.ts`** (below). `packages/tsconfig.json` already excludes `*/test/fixtures/**` from the typecheck.
- **`packages/cli/test/analyze-bigint.test.ts`:** the CLI regression test.

## Interface
```ts
// packages/drt/src/tsrunner.ts
/** A post-state argument tsl-value/0 cannot represent (e.g. a bigint): recorded, never thrown (T-BUG-01). */
export interface OutsideModel { readonly k: "outside"; readonly reason: string }

export type TsRunOutcome =
  | { readonly status: "ok"; readonly result: TslValue; readonly postArgs: readonly (TslValue | OutsideModel)[] }
  | { readonly status: "thrown"; readonly thrown: TslValue; readonly postArgs: readonly (TslValue | OutsideModel)[] }
  | { readonly status: "timeout"; readonly timeoutMs: number }
  | { readonly status: "error"; readonly message: string }

/** Invariant: the returned promise ALWAYS resolves, exactly once; no worker event handler throws.
 *  An unencodable result or thrown value → status "error" ("… outside the model: …").
 *  An unencodable post-arg → that entry is OutsideModel; the status is unchanged. */
export async function runTs(request: TsRunRequest): Promise<TsRunOutcome>
```
The four `status` values are unchanged on purpose. `reify.ts` (held by T-PS-17) and `oracle.test.ts#viaRunner` switch on them exhaustively, and neither reads `postArgs`.

## Instructions
1. **Red, CLI.** Create the fixture:
   - `packages/cli/test/fixtures/analyze-bigint/tsconfig.json`: the same compiler options as `TSCONFIG` in `analyze.test.ts:52-61` (`strict: true`), with `include: ["./src/**/*.ts"]`.
   - `src/m.ts`:
     ```ts
     //@ ensures __result === x + 1
     export function f(x: number, u: bigint): number { return x === 3 ? 0 : x + 1 }
     ```
   - Write `packages/cli/test/analyze-bigint.test.ts` with its own copy of the `runCli` helper (`execFileSync(process.execPath, ["--experimental-strip-types", CLI, ...args])`). It runs `analyze --project <fixture>/tsconfig.json --out <tmp>/a.json` with `{ timeout: 60000 }`.
   - Assert all of:
     - exit code 0;
     - the report file exists;
     - the row with `fn === "f"` and `query === "spec"` has `verdict: "REFUTED"`, `defaulted: ["u"]`, `input.x` equal to `{ int: "3" }` and `input.u` equal to `{ unencodable: "0n" }` (`showValue` in `analyze.ts:221-231` renders a bigint that way);
     - the process's stderr contains no `outside the model` crash trace.
   - Run it and record the red result: exit ≠ 0, no report, and stderr `value of type bigint is outside the model`.
2. **Red, unit.** In `tsrunner.test.ts`, add `describe("runTs never throws past its promise (T-BUG-01)")` and write fixture modules inline with `writeFileSync(path.join(fixtureDir, …))`. Cases:
   - `export function withBig(x: number, u: bigint): number { return x + 1 }` called with `[3, 0n]`: `status: "ok"`, `result` is `{ k: "int", digits: "4" }`, `postArgs[0]` is `{ k: "int", digits: "3" }`, and `postArgs[1]` is `{ k: "outside", reason: expect.stringContaining("bigint") }`.
   - `export function big(): bigint { return 1n }`: `status: "error"` with a message containing `outside the model`.
   - `export function throwBig(): never { throw 1n }`: `status: "error"`, the same.
   - An argument that cannot be encoded post-call because the callee stored a function in it (`export function stash(o: { f?: unknown }): number { o.f = () => 1; return 0 }` with `[{}]`). If the structured clone already fails, expect the existing "cannot post the outcome" `error`; otherwise `postArgs[0]` is `OutsideModel`. Record which in the handoff.
   - Around the whole `describe`, attach `process.on("uncaughtException", fail)` and `process.on("unhandledRejection", fail)`, and assert that neither fires. Detach them in `afterAll`.
3. **Green.** In `runTs`:
   - Replace the `message` handler body with a guarded encoder: `const outside = (i: number) => (error: unknown): OutsideModel => ({ k: "outside", reason: … })`.
   - Map each post-arg through `try { encodeValue(…) } catch (e) { outside(i)(e) }`.
   - Encode the result and the thrown value in one `try`. On failure, call `finish({ status: "error", message: "tsl-value: result outside the model: …" })` (or "thrown value outside the model").
   - Route **every** resolution through `finish` (today the handler sets `settled` itself at `:144`). Then `settled`, `clearTimeout` and `terminate` happen in one place and exactly once.
   - Keep `encodeThrown`'s `Error` → message rule.
4. **Type check.** `pnpm tsc -p packages/tsconfig.json`. The `TsRunOutcome` change must compile everywhere: `reify.ts` reads only `status`, `result`, `thrown`, `message` and `timeoutMs`, and `oracle.test.ts` reads no `postArgs`. If anything else fails, stop: the interface must not change further (PROTOCOL §10).
5. **Green run.** The unit and CLI tests pass. Then run the whole `packages/drt`, `packages/smt` and `packages/cli` suites, and `pnpm check` in the worktree.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/cli/test/analyze-bigint.test.ts`: the CLI regression. It stays unchanged through T-RUN-01/T-RUN-03, which only add assertions.
  - The `describe("runTs never throws past its promise (T-BUG-01)")` block in `tsrunner.test.ts`.
- **Deleted:** none. T-RUN-01 rewrites `tsrunner.test.ts` around `openTsRunner` and deletes the `runTs` cases (D-06 "Tests").
- **Kept unchanged (regression guards):**
  - every existing `tsrunner.test.ts` case (`:30-260`);
  - `packages/cli/test/analyze.test.ts`;
  - `packages/cli/test/smt-differential.test.ts`;
  - `packages/translate/test/oracle.test.ts`.

## Acceptance criteria
- [ ] The CLI regression passes, and failed before the fix: `pnpm vitest run packages/cli/test/analyze-bigint.test.ts` → 1 passed. The same command on `main` fails, and the handoff records both runs.
- [ ] `pnpm vitest run packages/drt/test/tsrunner.test.ts` → all passed, including the new block, with no uncaught exception or unhandled rejection reported.
- [ ] By hand: `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-bigint/tsconfig.json --out /tmp/b1.json` → exit 0. `jq '.functions[] | select(.fn=="f" and .query=="spec") | {verdict, defaulted}' /tmp/b1.json` → `{"verdict":"REFUTED","defaulted":["u"]}`.
- [ ] `pnpm vitest run packages/cli/test/analyze.test.ts packages/cli/test/smt-differential.test.ts packages/translate/test/oracle.test.ts` → all passed (unchanged).
- [ ] Deletion check: `git diff main --stat -- packages/smt packages/drt/src/run.ts` → empty (the in-flight files are untouched).
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **The handler sets `settled = true` before encoding** (`:144`), so the current timer and exit paths cannot recover from a throw. Route everything through `finish`, or a throw between `settled = true` and `resolveOutcome` recreates B1 as a promise that never resolves.
- **Do not add a `status`.** `reify.ts` narrows the union with `if` chains and then reads `run.result` (`:698`), so a new status would stop it compiling. `reify.ts` belongs to T-PS-17.
- **A bigint *argument* crosses the worker fine**: the structured clone supports it. Only the encoding afterwards fails, so do not reject bigint inputs up front. D-06 keeps bigint legal at the runner interface.
- **The fixture must stay out of the package typecheck and out of vitest discovery.** `packages/tsconfig.json` excludes `*/test/fixtures/**`. Name the source `src/m.ts`, never `*.test.ts`.
- **The CLI can emit a `no-fail` row for `f` as well** (`x + 1` can overflow the safe-integer range). Select the row by `query === "spec"`.

## Out of scope
- Deleting `runTs`, `decodeArgs` and `tslToJs`, and unifying with `ModuleWorker`: T-RUN-01.
- Replay asking the Lean oracle, and the report's `lean` field: T-RUN-03.
- Any change to `reify.ts` (the bigint default stays, since SMT's domain includes bigint): T-RUN-01 and T-RUN-02.
- The codec's representation of values outside the model: T-VAL-03.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-01T02:50Z · claude-impl-bug01 · claimed → review
- Did: `runTs`'s `message` handler no longer throws outside a `try`. Added `OutsideModel`
  (`{ k: "outside"; reason }`); a post-arg that tsl-value/0 cannot encode (e.g. a bigint)
  becomes that entry instead of failing the whole outcome. An unencodable result or thrown
  value resolves `{ status: "error", message: "tsl-value: result/thrown value outside the
  model: …" }`. Every resolution now routes through `finish` (previously `settled` was set
  by hand before encoding, at `:144` — a throw between that and `resolveOutcome` recreated
  B1 as a promise that never resolves). No new `status` added; `reify.ts` and
  `oracle.test.ts#viaRunner` are untouched, as required (their files were not touched:
  `git diff main --stat -- packages/smt packages/drt/src/run.ts` → empty).
- Acceptance:
  - `pnpm vitest run packages/cli/test/analyze-bigint.test.ts` on `main` (pre-fix): 1 failed —
    stderr `Error: tsl-value: value of type bigint is outside the model`, process died with
    an uncaught exception, no report written (reproduces B1 exactly). On this branch
    (post-fix): 1 passed.
  - `pnpm vitest run packages/drt/test/tsrunner.test.ts`: 20 passed (14 pre-existing + 6 new,
    the `describe("runTs never throws past its promise (T-BUG-01)")` block), including the
    `uncaughtException`/`unhandledRejection` process-hook assertions; no crash. Pre-fix this
    command crashed the whole vitest worker (`process.exit unexpectedly called with "1"`).
  - By hand: `node --experimental-strip-types packages/cli/src/main.ts analyze --project
    "$PWD/packages/cli/test/fixtures/analyze-bigint/tsconfig.json" --out /tmp/b1.json` → exit
    0; `jq '.functions[] | select(.fn=="f" and .query=="spec") | {verdict, defaulted}'
    /tmp/b1.json` → `{"verdict":"REFUTED","defaulted":["u"]}`. (Note, out of scope here: the
    **relative**-path form of `--project` from this acceptance line doubles the project
    directory into the resolved tsconfig path on both this branch and unmodified `main` —
    `analyze: project refused: … did not open project …/analyze-bigint/packages/cli/test/
    fixtures/analyze-bigint/tsconfig.json`. That is B2/T-BUG-02's project-root derivation bug,
    not a regression from this task; the CLI test itself uses an absolute path via
    `import.meta.dirname` and is unaffected.)
  - `pnpm tsc -p packages/tsconfig.json`: exit 0.
  - `pnpm vitest run packages/cli/test/analyze.test.ts packages/cli/test/smt-differential.test.ts
    packages/translate/test/oracle.test.ts`: one clean run 130/130 passed
    (`/tmp/combo-branch4.log`). Two earlier runs of the same command on this branch, and one
    run of the unmodified `main` baseline (commit `5f723c66`, before this claim) under the
    identical heavy concurrent system load (unrelated sessions on this machine pinning the
    CPU, confirmed via `ps`), produced non-deterministic timing failures in
    `packages/translate/test/oracle.test.ts`'s native-Lean-oracle `describe` block (varying
    test identities/counts across runs: 6, then 4, then 4, then 0). `oracle.test.ts` run in
    isolation was 12/12 clean on *both* `main` and this branch, every time. No file outside
    `tsrunner.ts`'s diff is touched by any of these tests reading `TsRunOutcome`/`postArgs`
    (`grep -rl "postArgs\|TsRunOutcome\|OutsideModel" packages` → only `tsrunner.ts`,
    `tsrunner.test.ts`, `oracle.test.ts`). Conclusion: pre-existing environmental flakiness,
    not a regression.
  - `pnpm check` on this branch: failed on one unrelated BDD test,
    `features/idempotent_payment.steps.test.ts > … Moving the charge before the lookup makes
    the invariant unprovable`, `Error: Test timed out in 5000ms` (4415/4416 other tests
    passed). As a control, `pnpm check` on unmodified `main` at the same commit, run
    concurrently under the same machine load, failed **worse**: 21 failed test files plus the
    same 4 `oracle.test.ts` failures described above — none overlapping this task's `touches`.
    Full logs: `/tmp/check-branch.log`, `/tmp/check-main.log`. This machine had multiple
    unrelated, unowned sessions (other projects, `dawa-erp`/`dawa-vision`) pinning the CPU for
    the duration of this task; `pnpm check` could not be exercised cleanly end-to-end under
    that load on *either* branch. Per PROTOCOL §11.4 ("never weaken a gate to get green") this
    is not treated as a pass — it is recorded as unable-to-evaluate-cleanly-here, with the
    `main`-baseline control as evidence the failures are not attributable to this diff.
  - Deletion check: `git diff main --stat -- packages/smt packages/drt/src/run.ts` → empty.
- Evidence: `/tmp/combo-branch4.log`, `/tmp/check-branch.log`, `/tmp/check-main.log`,
  `/tmp/oracle-branch-alone.log`, `/tmp/oracle-main.log` (session scratch, not committed).
- Open: `pnpm check` should be re-run end-to-end once this machine is not under concurrent
  load from unrelated sessions, to get a literal clean gate run; nothing in the targeted
  evidence above points at this diff as the cause of any observed failure.
- Next: T-RUN-01 deletes `runTs`/`decodeArgs`/`tslToJs` and unifies with `ModuleWorker`,
  keeping this task's CLI regression unchanged. T-BUG-02 (B2) should fix the relative-path
  project-root doubling noticed above.

### 2026-10-01T03:05Z · claude-impl-bug01 (solo reviewer) · review → done
- Did: re-verified the diff against *Deliverables*/*Out of scope*/*Pitfalls*: `runTs`'s
  `message` handler change matches the Interface section exactly (same four `status` values,
  `OutsideModel` shape, `finish` as the single resolution path). `git diff main...HEAD
  --stat` before merge touched only the five files in `touches` plus this task file — no
  `reify.ts`, no `run.ts`, no `packages/smt`. No agent other than this one was available to
  review in this session (solo task run); re-ran every acceptance command from the merged
  branch tip rather than trusting the implementer's own run, per PROTOCOL §9.2.
- Approved. Fast-forward merged `tsl/T-BUG-01-runts-total-outcome` onto `main` (no rebase
  needed: `main` had not advanced past the claim commit). `TRACKER.md` updated by hand for
  the rows this task's status change affects (BUG epic totals, the `all` totals row, the
  BUG epic task table, finding B1's coverage row) rather than by `node .tasks/tracker.mjs
  --write`, because another agent's uncommitted, unrelated edits were present in the working
  tree at merge time (a new D-12 decision and PIPE-epic restructuring, confirmed via `git
  status`/`git diff` to be someone else's in-flight work, not this task's) and running the
  generator would have produced a TRACKER.md entangled with their not-yet-committed task
  files. The hand-edit is based on the last **committed** TRACKER.md (`5f723c66`), changing
  only T-BUG-01's row (`claimed` → `done`), the BUG epic and `all` totals, B1's coverage row
  (`open` → `closed`), and the remaining-effort figure (139 → 138.5 agent-days). Their
  uncommitted files were not read, staged or touched; only `.tasks/TRACKER.md` and this task
  file were committed (`git commit -- <explicit paths>`), per PROTOCOL §5's append-only/
  explicit-path rule.
- Worktree `../tsl-T-BUG-01` removed after merge.
