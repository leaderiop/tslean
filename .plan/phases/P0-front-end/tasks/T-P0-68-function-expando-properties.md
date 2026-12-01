---
id: T-P0-68
title: "A property of a function value (`f.v`, a TypeScript expando assignment) is read by extracted code and the emitted Lean does not elaborate; a top-level write to it is not module state for T-P2-56"
phase: P0
lane: front
status: done
owner: wf30-impl-T-P0-68
claimed_at: 2026-12-01T15:10:06Z
size: S
priority: normal
depends_on: [T-CHK-13]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/function-expando-properties.test.ts"
  - "packages/front/test/fixtures/function-expando-properties/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/module-init-names.test.ts"
  - "packages/translate/test/function-expando-properties.test.ts"
  - "packages/translate/test/fixtures/function-expando-properties/**"
kpis: [TSL-S2, TSL-M2]
adrs: []
evidence: []
ccr: null
---

# T-P0-68 — Function expando properties

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** the T-P2-56 reviewer (2026-09-30), probing module state written at load.

## Goal

A read of a property of a function value is refused by the front end, located (or modelled with the writes that set it), never handed to the translator; a function with expando properties holds module state for EL-COMP-005 §2.1.

## Why (measured on the T-P2-56 branch, real Lean vs Node)

```ts
const f = (): number => 1
f.v = 1
f.v = 5
export const fVal = (n: number): number => f.v + n

export function h(): number { return 1 }
h.v = 1
h.v = 5
export const hVal = (n: number): number => h.v + n
```

`fVal`, `hVal`, `f` and `h` are `extracted`; the statements `f.v = 5` / `h.v = 5` are refused `TSL-E242`, but a function does not hold state for the T-P2-56 rule, so their readers stay extracted. Node returns 5 / 7 at 0 / 2; the emitted Lean does not elaborate (`Invalid field 'v': The environment does not contain 'Function.v'`). Not silent today (the build fails), but a translator change that models the read would make it silently read the declaration's first value.

## Instructions

1. Refuse a member read on a value whose type is a function type with expando members (or any property read on a function other than modelled built-ins), located, with a registered code.
2. In `module-init.ts`, a function declaration or a `const` bound to a function whose symbol has expando members holds state (refused `TSL-E244` when written by unmodelled code, readers `TSL-E217`).
3. Rows against Node in real Lean (the probe above): each refused or agreeing.

## Acceptance criteria

- [x] every row agrees with Node in the real Lean compiler, or is refused with a located code
- [x] `pnpm check` exits 0 (reviewer, §9 step 5; full gate: train wf30-train-2)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/function-expando-properties.test.ts`, `packages/front/test/fixtures/function-expando-properties/**`, `packages/front/test/lower-expr.test.ts`, `packages/front/test/module-init-names.test.ts`; `packages/translate/test/**` → `packages/translate/test/function-expando-properties.test.ts`, `packages/translate/test/fixtures/function-expando-properties/**`

### 2026-12-01T15:45Z · wf30-impl-T-P0-68 · in-progress → review
- Did: `packages/front/src/lower/expr.ts`: `refuseFunctionProperty` refuses a property read (`f.length`, `f.name`, `f.v`) and an element read (`f["length"]`) whose receiver lowers to a function type (through an option, `g?.length`), located at the read, `TSL-E214` (registered; no new code, no spec change). The read was emitted as a Lean projection that does not elaborate (measured on main for `plain.length` / `plain.name` / `arrow.length`: `Invalid field 'length': The environment does not contain 'Function.length'`, `Unknown constant ...arrow.length`). `packages/front/src/lower/module-init.ts`: `readsState` holds a function declaration, or a `const` bound to an arrow/function expression, as state when its type has properties of its own (`hasExpandoProperties`: the expando properties TypeScript adds for `f.v = …`; an undefined type is "holds state", a checker panic is "holds state" in `holdsState`); so `f`/`h` are `TSL-E244` and their callers `TSL-E217` (EL-COMP-005 §2.1). Tests: `packages/front/test/function-expando-properties.test.ts` (+ fixture), `packages/translate/test/function-expando-properties.test.ts` (+ fixture; the task's probe in Node and real Lean), classified spawning in `vitest.config.ts` (SPAWNING_TESTS membership only, §8).
- Acceptance:
  - [x] rows against Node in real Lean: `npx vitest run packages/translate/test/function-expando-properties.test.ts` → exit 0, 3 passed. Rows: `fVal` (Node 5 at 0) refused `TSL-E230` at 6:44 (the callable object type of `f`, the read's receiver); `hVal` (Node 7 at 2) refused `TSL-E230` at 11:44; `callH` refused `TSL-E217` (line 12); `h` refused `TSL-E244` (line 8); `plainLen` (Node 3 at 1) refused `TSL-E214` at the read; `plainName` (Node "plain") refused `TSL-E214`; `plain` and `callPlain` emitted, the module elaborates in real Lean (exit 0, no `error`) and `#guard`s equal Node (`plain 2 3 = 5`, `callPlain 4 = 5`).
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: the diff touches no scripts/**, package.json, lockfile, lakefile, lean-toolchain, schema.ts; vitest.config.ts is a SPAWNING_TESTS membership-only change).
  - `npx vitest run packages/front/test/function-expando-properties.test.ts` → exit 0, 4 passed (refusal `TSL-E214` of `length`/`name`/by key/`?.` located; expando reads refused located; `f`/`h`/`k` `TSL-E244`, `callH`/`kCall` `TSL-E217`; `plain`/`arrow`/`callPlain`/`callArrow` extracted while a writing module-level `calls.push(plain(1, 2), arrow(3))` reaches them, `calls` `TSL-E244`).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` exit 0 (589 tasks valid; warnings: stale tracker on the branch, by design, and the T-P2-61/T-P3-10 overlap, not mine); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/function-expando-properties.test.ts` exit 0, 10 passed.
- Pre-review gate: `npx vitest run packages/front` exit 0, 104 files, 7301 passed (a first run failed `lower-panic.test.ts` "every contained read … is certain": the bare `properties` read; fixed in c3283c39 with `certain(...)`, the second run is the one cited); `npx vitest run packages/translate` exit 0, 101 files, 1174 passed; check-steps, one module at a time with `node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`: 71-census-freshness exit 0 (qadi.json fresh), 71-tsir-determinism exit 0, 72-tsir-goldens exit 0 (51 goldens byte-identical), 73-assumptions exit 0, 74-corpus-lean exit 0 (138 corpus files byte-identical), 75-lake-corpus exit 0 (build ok, axioms clean), 88-census-generality-fresh exit 0 (no file changed).
- Tree: 3515cc5c53b80f29c21c73eea2aecf0e1b0dd6d7; base b278bd58e2c398da64530f2b8e8cb011d224a7f7
- Baseline-only: n/a (no full run by the implementer, §7)
- Probes (implementer mutations, each against the front test; M1 and M6 also against the translate test):
  - M1 remove the `refuseFunctionProperty` call in `lowerPropertyAccess` → killed by front "refuses a read of a built-in property …" and translate "each refused row …" + "the emitted module elaborates in real Lean …" (Lean error).
  - M2 remove the call in `lowerElementAccess` → killed by front "refuses a read of a built-in property …" (`plainElem`).
  - M3 no option unwrap (`fn = receiver`) → killed by front "refuses a read of a built-in property …" (`maybeLen`).
  - M4 remove `if ("code" in obj.type) return undefined` → survives, equivalent: a deferred refusal type is a `Diagnostic` with no `k`, so `fn.k !== "fn"` returns `undefined` on every input; kept as the explicit narrowing the neighbouring code uses.
  - M5 const arrow branch `return false` → killed by front "a function (declaration or const) with expando properties holds module state …" (`f`).
  - M6 FunctionDeclaration case `return false` → killed by front "… holds module state …" (`h`, `k`) and translate "each refused row …" (`h`, `callH`).
  - M7 `hasExpandoProperties` always `true` → killed by front "a function without expando properties holds no state …" (`plain` tainted through the live `calls.push(...)` control; it survived before that control was added).
  - M8 `type === undefined` → "no state" → survives: the checker types every declaration name, so `typesAt` is undefined only on an unreachable input; the sound default mirrors the existing `const` branch (`type === undefined || …`).
- Regenerated artifacts: unchanged (TSIR goldens, Lean corpus byte-identical; digest inputs unchanged; generality census unchanged).
- Flakes: none.
- Evidence: commits 0c0b04dd, d2b3c0b2, c3283c39.
- Deviations: (1) the reads named by Instruction 1 are refused `TSL-E214` (the registered "expression form outside the verified subset" row) rather than a new code: no spec/ change, no CCR; the expando reads `f.v`/`h.v` themselves are already refused `TSL-E230` by the type mapper (callable object type, at the receiver) before the new check is reached, also located. (2) Instruction 2 refuses every caller of a function with expando properties (`callH = h() + n`, `TSL-E217`), even one that reads no property: that is the rule as written (the function holds state), conservative. (3) The plain-function reads (`length`, `name`) were not silent on main (the Lean did not elaborate); they are now refused before translation.
- Open: none.
- Next: reviewer: `pnpm check` (§9 step 5 / train); the translate test spawns Lean (classified spawning).

### 2026-12-01T17:10Z · wf30-rev-T-P0-68 · review (reviewer, PROTOCOL §9; verdict: approved (train))
- Diff (§9 step 1): matches Instructions 1–3 and the Goal; no out-of-scope file: every path is in `touches` except `vitest.config.ts`, a one-line `SPAWNING_TESTS` addition (§8, counted inside; no §7 exception (b)); no spec/ change, so no CCR; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. Deviations judged: (1) `TSL-E214` is a registered code and Instruction 1 asks for "a registered code": accepted; reproduced that `f.v`/`h.v` are refused `TSL-E230` at the read before the new check. (2) every caller of a function with expando properties refused `TSL-E217`: Instruction 2 as written, conservative (no wrong translation): accepted. (3) reproduced on main's sources: `r.fn.length` and `g.length` (aliased `type F`) were `extracted`, now `TSL-E214`; the rest of a 17-declaration throwaway probe (record field call, `sq.call`, function+namespace merge, generic, `xs.length`, `s.length`, `g().x`, recursion, higher-order) has identical outcomes on main and on the branch.
- Acceptance (§9 step 2, from the branch at 27724a67): `npx vitest run packages/translate/test/function-expando-properties.test.ts packages/front/test/function-expando-properties.test.ts` → exit 0, 2 files, 7 passed (rows: refused located or emitted, elaborated in real Lean and equal to Node). `pnpm check` exits 0: deferred to the merge train (§9.1), not ticked here.
- Reviewer mutations (§9 step 3, independent of M1–M8), each against both new test files:
  - X1 `receiver = obj.type` (no `unaliased`) → survives; equivalent on the probed inputs (an aliased `type F` receiver already lowers to `fn`; `aliasLen` stays refused under the mutation).
  - X2 `properties(type).length > 1` → killed (front "… holds module state …", translate "each refused row …").
  - X3 `const fe = function () {…}` branch → `return false` (arrow branch kept) → survives: no test has a `const` bound to a function expression with expando properties; probe shows the mutation turns `fe` (`TSL-E244`) and `callFe` (`TSL-E217`) into `extracted`. Not blocking: the classification only adds refusals; the expando read itself is refused `TSL-E230` either way, and `fe()` does not read the property, so no wrong translation results. Recorded as a test gap.
  - X4 FunctionDeclaration `name === undefined && …` → killed (same two tests).
  - X5 refusal message `what` dropped → survives, cosmetic (the asserted phrase "property of a function value" stays).
  - T1 translate test `#guard` expects `value + 1` → killed ("the emitted module elaborates in real Lean …"): the Lean step runs and compares.
- Rebase: onto main 0d44c6b4 (only plan commits since b278bd58), clean; head 94a99a7c, tree a54976f2. R4: the task lists no regenerated artifact; check-steps 72/74/88 confirm byte-identity.
- Pre-merge gate (§9 step 5, rebased tree, load 1-min 18.3 at start): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` exit 0 (589 tasks valid, 2 warnings: stale trackers on a branch by design, and the T-P2-61/T-P3-10 overlap, not this task); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/function-expando-properties.test.ts` exit 0 (10 passed); `npx vitest run packages/front` exit 0 (104 files, 7301 passed); `npx vitest run packages/translate` exit 0 (101 files, 1174 passed); check-steps one module at a time (`node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`): 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh each exit 0. Working tree clean afterwards.
- Baseline-only: n/a (full gate runs in the train).
- Flakes: none.
- Verdict: approved (train)
train: ready

### 2026-12-01T17:45Z · wf30-train-2 · review → done
- full gate: train wf30-train-2, `pnpm check` exit 0 (baseline-only: yes; `Test Files 1 failed | 363 passed (364)`, `Tests 3 failed | 12852 passed (12855)`, the 3 failures the KNOWN-FAILURE `evaluate-decision.differential` tests; `run-check: all steps passed`), on the stack top 5a8ecf55 = main 0d3e6db6 (T-VAL-08 and T-P2-61 merged by wf23-train-8, then the T-OUT-24 claim) + this branch's 6 commits, cherry-picked cleanly (patch-id identical to the reviewed branch). Load 1-min 12–52 during the run; no flake.
- R4: no regenerated artifact listed; check-steps 72-tsir-goldens / 74-corpus-lean passed within the full gate.
- Main did not move during the gate.
