---
id: T-OUT-09
title: "receiver-mutation.ts names a local through idName (the numbered-local message defect), and the T-OUT exit greps cover .indexOf(\":\") parses"
phase: OUT
lane: front
status: done
owner: wf3-impl-T-OUT-09
claimed_at: 2026-11-29T14:47:09Z
size: S
priority: normal
depends_on: [T-OUT-05, T-BLT-08, T-BLT-11, T-BLT-29, T-SRC-04, T-PIPE-07, T-CHK-23, T-CHK-16, T-CHK-25]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/value-sources.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05, D-10]
findings: [C05.3]
fulfils: []
relates: [T-OUT-05, T-NAME-01, T-P0-58, T-P0-47]
---

# T-OUT-09 — receiver-mutation.ts names a local through idName

> **Filed 2026-10-05 under PROTOCOL §6.5**, from the T-OUT-05 implementer's report. T-OUT-05 was told not to edit `receiver-mutation.ts` (it would join the ordering chain of T-BLT-08, T-BLT-11 and T-SRC-04, which all touch it), so its hand parse was left standing. T-OUT-05 is claimed and is not amended: this task depends on it.

## Goal
`packages/front/src/lower/receiver-mutation.ts` reads the printed name of a variable through `idName` from `@ts-lean/tsir`, so a numbered local (`l:x#2`, T-P0-58 §5.1) is reported as `the local \`x\``, not `the local \`2\``. After this task no file of `packages/front/src` or `packages/smt/src` hand-parses a TSIR id with `.indexOf(":")` or `.replace(/^.*#/`, and the OUT exit greps say so.

## Why
`receiver-mutation.ts:87` (`describe`, case `var`): `const name = ref.slice(ref.indexOf(":") + 1).replace(/^.*#/, "")`. It is not behaviour-identical to `idName`: for `l:x#2` it yields `2` (everything up to the last `#` is dropped, and a numbered local's `#2` is a suffix, not a module separator), where `idName` (`packages/tsir/src/ids.ts:29`, `l:` branch: strip `l:` and a trailing `#<digits>`) yields `x`. So the TSL-E5xx receiver-mutation diagnostic names the wrong variable ("the local `2`") whenever the mutated local was issued a numbered id by a shadowing bare block or a sibling reuse (T-P0-58). The message is diagnostic text only (no verdict changes), hence `normal`, but it is a latent defect found only by reading. `localSourceName` in `lower/context.ts` (imported by the test file) is the same `l:` rule, and T-OUT-05 turns it into `idName`.

Other `.indexOf(":")` parses on main at filing time: `packages/front/src/extract.ts:180` (T-OUT-05 owns it) and `:232` (the TSL-E241 message: `decl.slice(decl.indexOf(":") + 1, decl.indexOf("#"))` and `decl.slice(decl.indexOf("#") + 1)`; if T-OUT-05 leaves it, this task fixes it with `idModule`/`idName`). `packages/smt/src/names.ts:129` (`decodeSymbol`) parses an SMT symbol, a different encoding: it is verified by T-OUT-10, not rewritten here.

## Findings addressed
- C05.3: the last hand parse of a TSIR id in the front end outside T-OUT-05's list. (C05.3 stays open until T-OUT-02, T-OUT-05 and this task are done.)

## Decision
- D-10 §2: `packages/tsir/src/ids.ts` is the only parser of `v:`/`l:` ids. D-05 Decision 4.

## Read first
- `packages/front/src/lower/receiver-mutation.ts` (`describe`, ~:84-103) and `packages/front/test/receiver-mutation.test.ts` (:205-220, the `describe` table with `varOf("l:out")`).
- `packages/tsir/src/ids.ts` (`idName`, `idModule`) and `packages/tsir/test/ids.test.ts`.
- `.plan/phases/P0-front-end/tasks/T-P0-58-bare-block-scope.md` (the numbered-local id spelling).
- The handoffs of T-OUT-05, T-BLT-08, T-BLT-11 and T-SRC-04 (they edit the same files first).

## Deliverables
- `packages/front/src/lower/receiver-mutation.ts`: `describe`'s `var` case computes `name` with `idName(ref)` (import from `@ts-lean/tsir`; drop the `localSourceName` import if it becomes unused). The `v:` / parameter / local wording and every other message stay byte-identical.
- `packages/front/src/extract.ts`: any `indexOf(":")`/`indexOf("#")` id parse still present after T-OUT-05 (expected: the TSL-E241 message at ~:232) reads `idModule`/`idName`. Message text unchanged.
- `packages/front/test/receiver-mutation.test.ts`: new cases pinning the message TEXT (not `toContain` of a fragment) for
  1. a numbered local: `describe` of `varOf("l:x#2")` is `the local \`x\``, and of `varOf("l:x#0")` and a multi-digit `l:out#12` likewise (never `` `2` ``/`` `0` ``/`` `12` ``);
  2. a mutation through the whole path: `refuseReceiverMutation` on a call `Array#push` (and `Map#set`) whose receiver is `l:x#2` yields a diagnostic whose full `message` equals the single-id message with `x` (`` `Array#push` mutates its receiver, the local `x` ``, copied from the existing un-numbered expectation), and a source fixture (or hand-built TSIR if a source fixture cannot yield a numbered id in this front end) in which a shadowed bare-block local is mutated reports `the local \`x\`` too;
  3. a module constant `v:m#c` and a parameter keep their current wording (`the module constant \`c\``, `the parameter \`p\``), and an element/field/cast of a numbered local composes (`an element of the local \`x\``).
- `packages/front/test/receiver-mutation.test.ts` (same file, added 2026-10-05 `[claude-filer22]`): a direct front-end test of `localSourceName` (`packages/front/src/lower/context.ts:207`, already imported by this test file) over numbered ids: `localSourceName("l:x#2")` is `x`, `l:x#0` is `x`, `l:out#12` is `out`, an un-numbered `l:x` is `x`. Today only `packages/tsir/test/ids.test.ts` pins the `#k` strip; the front tests do not, so the mutation `String(id).replace(/^l:/, "")` survives in the front suite. Add this mutation to Instructions step 4: it must be killed by the new case.
- No other file changes; no golden, corpus or digest moves (the message is a diagnostic string; confirm with the generators' `--check`).

## Interface
```ts
// receiver-mutation.ts: no signature change. describe(expr, params) renders a `var` through idName(ref).
```

## Instructions
1. On the merged tree (after T-OUT-05, T-BLT-08, T-BLT-11, T-SRC-04), write the new tests first and show the numbered-local ones red on the old line.
2. Replace the hand parse with `idName`; re-run: the old tests pass untouched.
3. `rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#/' packages/front/src packages/smt/src` and classify every remaining hit in the handoff: none may parse a TSIR id; `packages/smt/src/names.ts` `decodeSymbol` is an SMT symbol (T-OUT-10).
4. Mutation-test: change `localSourceName` to `String(id).replace(/^l:/, "")` (kills the new `localSourceName` case), restore the old line (kills the `l:x#2` test), make `idName` skip the `#\d+` strip (kills it), swap the `v:`/param branches (kills test 3).

## Tests replaced (deleted / moved)
- **New at the interface:** the cases above in `receiver-mutation.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** every existing `receiver-mutation.test.ts` expectation (messages for un-numbered ids are byte-identical), the TSIR goldens, the corpus and the digest.

## Acceptance criteria
- [x] Numbered local named by its source name — `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → pass, with the three new cases red before the change.
- [x] No hand parse of a TSIR id in the front end or SMT encoder — `rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#/' packages/front/src packages/smt/src` → only `packages/smt/src/names.ts` (`decodeSymbol`, SMT symbol text, verified by T-OUT-10); every other hit is justified in the handoff.
- [x] `localSourceName` pins the `#k` strip in the front suite — `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → pass; with `localSourceName` returning `String(id).replace(/^l:/, "")` the new case fails.
- [x] `rg --hidden -n 'ref\.slice\(ref\.indexOf' packages/front/src` → no match.
- [x] Goldens unchanged — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` exit 0.
- [x] Cheap gate: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs` exit 0.

## Pitfalls
- `idName` treats a trailing `#<digits>` of an `l:` id as the numbering, not a name: a source local literally named `x#2` cannot exist (`#` is not an identifier character), so the strip is lossless. Do not "fix" `idName`.
- This task must come after T-BLT-08, T-BLT-11 and T-SRC-04 (V8: the same file and test file). If one of them already replaced the line, only the tests remain.
- `extract.ts` is also T-OUT-05's, T-PIPE-07's and T-CHK-23's file; this task starts only after they are merged (V8), and its `extract.ts` edit is confined to the leftover id parse (the TSL-E241 message).

## Out of scope
- `decodeSymbol` and the SMT symbol encoding: T-OUT-10.
- The `startsWith("v:")`/`("l:")` kind tests (not parses).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T15:00Z · wf3-impl-T-OUT-09 · in-progress → review
- Did: the hand parse the task names is no longer in `receiver-mutation.ts`: T-SRC-04 (53f3c47d) moved the operand wording into `packages/front/src/value-sources.ts` `describeValue` (`case "var"`), byte-for-byte the same line (`ref.slice(ref.indexOf(":") + 1).replace(/^.*#/, "")`). It now reads `idName(ref)` (imported from `@ts-lean/tsir`). Every other message is byte-identical (v: wording, parameter wording, field/element/cast composition, call/libConst texts).
- Deviations (for the reviewer):
  1. **Scope amendment (§6.3):** `packages/front/src/value-sources.ts` added to `touches` (commit 42746be2). It holds the line the Goal names; no open `.plan`/`.tasks` task lists it in `touches` (only T-TRK-EXIT mentions it as a review target and depends on T-OUT-EXIT), and `node scripts/check-plan.mjs` stays valid (V8/V10 clean). The Goal and D-10 §2 are kept.
  2. `receiver-mutation.ts` and `extract.ts` are unchanged: `receiver-mutation.ts` no longer parses an id (its `localSourceName` import is still used at :125, for a write's place, and `localSourceName` is already `idName` since T-OUT-05); `extract.ts` has no `indexOf(":")`/`indexOf("#")` left (T-OUT-05 removed the TSL-E241 parse).
  3. The test file did not import `localSourceName` (the task assumed it did); the import was added for the new `localSourceName` case. A source fixture was built in a temp directory inside the test (mkdtemp, the `alias-chains.test.ts` pattern), because `fixtures/` is outside `touches`: a bare block shadowing `const x` and calling `x.push(2)` lowers the inner binding to `l:x#2`, and the full TSL-E313 message read "the local `2`" before the fix.
- Tests (new, `packages/front/test/receiver-mutation.test.ts`, describe "T-OUT-09 a numbered local is named by its source name"): (1) `l:x#2`, `l:x#0`, `l:out#12`, `l:x` → `the local \`x\``/`out`; (2) whole message of `Array#push` and `Map#set` on `l:x#2` equals the `l:x` text; (3) `v:input.ts#c`, `v:src/m.ts#c` (module constant `c`), `l:p` and numbered param `l:q#2` (parameter `p`/`q`), element/field/cast of `l:x#2` compose with `x`; (4) source program with a shadowing bare-block local; (5) `localSourceName` over `l:x#2`, `l:x#0`, `l:out#12`, `l:x`. Red before the fix (tests b35d0ee8, then fix 992d9529): 4 failed (cases 1-4; "the local `2`", and "the parameter `2`" for `l:q#2`); case 5 passes on main by design (it guards the mutation below).
- Acceptance:
  - `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → before fix: 4 failed | 37 passed; after: 41 passed. With `value-sources.test.ts`: 192 passed.
  - `rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#/' packages/front/src packages/smt/src` → one hit: `packages/smt/src/names.ts:152` (`decodeSymbol`, the text of a quoted SMT symbol `|v:…|`, not a TSIR id; T-OUT-10). No other hit. Also `rg -n 'indexOf\("#"\)' packages/front/src packages/smt/src` → no match.
  - `localSourceName` mutation `String(id).replace(/^l:/, "")` → 1 failed (the new `localSourceName` case).
  - `rg --hidden -n 'ref\.slice\(ref\.indexOf' packages/front/src` → no match (exit 1).
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → "49 goldens byte-identical", exit 0; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → "132 corpus files byte-identical", exit 0. No digest input changes (diagnostic text only).
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok", exit 0; `node scripts/check-plan.mjs` → "521 tasks valid (2 warning(s))" (the two stale-tracker warnings a branch has by design), exit 0.
  - `pnpm vitest run packages/front` → 84 files, 5707 tests passed (load 20.73 24.20 23.96).
- Mutations (Instructions step 4, each run against `receiver-mutation.test.ts`, all restored): M1 `localSourceName` → `String(id).replace(/^l:/, "")`: KILLED (1 failed). M2 old hand-parse line restored in `describeValue`: KILLED (4 failed). M3 `idName` without the `#\d+` strip: KILLED (5 failed). M4 parameter/local branches swapped: KILLED (11 failed). M5 the `v:` branch keyed on `l:`: KILLED (11 failed). No survivors.
- Full `pnpm check`: not run (§7: the diff touches no `scripts/**`, config, lockfile or `schema.ts`); reviewer's run per §9.
- `git diff --stat main...HEAD` → only the task file, `packages/front/src/value-sources.ts`, `packages/front/test/receiver-mutation.test.ts`; no tracker edits.
- Open: none. C05.3 can close once T-OUT-02 is done (per the task text).

### 2026-11-29T16:40Z · wf3-rev-T-OUT-09 · review → done
- Reviewed (PROTOCOL §9) from a clean worktree of `tsl/T-OUT-09-receiver-mutation-idname` (2fe92278, already on main 07a02350: no rebase needed). Diff: the task file, `packages/front/src/value-sources.ts` (1 import, 1 line), `packages/front/test/receiver-mutation.test.ts`; tracker diff vs main empty.
- Deviations judged: (1) adding `value-sources.ts` to `touches` is correct: T-SRC-04 moved the named line there verbatim (`describeValue`, `case "var"`); no open task lists it in front matter (T-TRK-EXIT only names it in body text) and `check-plan` stays valid. (2) Verified: `receiver-mutation.ts` has no id parse left (its `localSourceName` is `idName`, `context.ts:207`); `extract.ts` has no `indexOf(":")`/`indexOf("#")`. (3) The added `localSourceName` import and the temp-dir source program are inside `touches`; the source program does yield a numbered local (it fails under the old line). (4) `.lake` copy is not committed.
- Acceptance (re-run):
  - `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → 41 passed; with the old line restored → 4 failed (the three new cases plus the source program).
  - `rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#/' packages/front/src packages/smt/src` → only `packages/smt/src/names.ts:152` (`decodeSymbol`, quoted SMT symbol text, T-OUT-10). `rg -n 'indexOf\("#"\)' …` → no match.
  - `rg --hidden -n 'ref\.slice\(ref\.indexOf' packages/front/src` → no match (exit 1).
  - `gen-tsir-goldens.mjs --check` → 49 byte-identical, exit 0; `gen-corpus-lean.mjs --check` → 132 byte-identical, exit 0.
- Mutations (reviewer's own, each against `receiver-mutation.test.ts`, restored): R1 old hand parse → 4 failed; R2 `localSourceName` = `String(id).replace(/^l:/, "")` → 1 failed; R3 `idName` without the `#\d+` strip → 5 failed; R4 `name = ref.slice(2)` → 6 failed; R5 `v:` branch keyed on `l:` → 11 failed; R6 parameter wording disabled → 5 failed; R7 rewrite the numbering to `#9` before `idName` → 41 passed (equivalent mutant: `idName` strips any `#<digits>`). No non-equivalent survivor. Probe: `v:` ids with one `#` and the malformed two-`#` form give the same name under `idName` as under the old parse, so un-numbered messages are byte-identical.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 521 tasks valid (2 stale-tracker warnings, by design on a branch), exit 0; `pnpm vitest run packages/front packages/tsir/test/ids.test.ts` → 85 files, 5714 passed (load 12.58 18.94 22.03).
- R4: the task lists no regenerated artifact; nothing to regenerate.
- Full `pnpm check` (once, on 2fe92278 = main + branch) → exit 0, "run-check: all steps passed"; vitest 3 failed | 10518 passed, the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests; the oracle T-TRK-03 timing test passed (T-TRK-36 is on main). baseline-only: yes. Load after the run: 7.26 12.55 16.65.
- Outcome: approved; merged `--ff-only` from the primary checkout.

### 2026-11-29T17:20Z · wf3-rev-T-OUT-09 · done (re-checks after rebase)
- The first `--ff-only` failed: main moved to 88377ea1 (T-RUN-14, T-FLOW-30, T-BLT-33, T-OUT-21 claim). T-FLOW-30 touches `packages/front` (`ownership/exact.ts`), the task's package, so per §9 the full gate was re-run on the rebased tree (b45d058b).
- After the rebase: `receiver-mutation.test.ts` → 41 passed; the rg checks → only `packages/smt/src/names.ts:152` (`decodeSymbol`); `ref.slice(ref.indexOf` / `indexOf("#")` → no match; `pnpm typecheck:packages` → exit 0; `check-plan.mjs` → 521 valid, exit 0; `gen-tsir-goldens --check` → 49 byte-identical; `gen-corpus-lean --check` → 132 byte-identical.
- Full `pnpm check` → exit 1, only from vitest: 4 failed | 10542 passed; 3 are the KNOWN-FAILURE `evaluate-decision.differential` tests; the 4th is `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored: the adapter escalates to SIGKILL)", which got "the Lean toolchain is not the pinned version: … reports \"\"" (the fake lake's version probe answered empty) instead of the timeout. Every other check step passed. Re-run alone (§11.10): `pnpm vitest run packages/cli/test/oracle-build.test.ts` → 22 passed (load 5.54 8.68 11.89 before, 4.94 8.29 11.68 after; during the full run the load was higher). It is outside this diff (packages/cli toolchain adapter; this task changes one message string in `packages/front`), so it is recorded as a load-sensitive flake of that test, not caused by T-OUT-09. baseline-only: no (one extra failure, a flake that passes alone).
- Second rebase onto ea687cb9 (a plan-only filing commit: task files and trackers, no code): re-ran `node scripts/check-plan.mjs` → 521 tasks valid, exit 0; nothing else those commits can affect.
