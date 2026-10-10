---
id: T-OUT-13
title: "A module constant that names a module function as a value (`const HANDLER = ENABLED ? dbl : undefined`) is emitted before the function: Lean `Unknown identifier`, translation reports 0 refused"
phase: OUT
lane: translate
status: done
owner: impl-out13
claimed_at: 2026-10-10T15:44Z
size: S
priority: normal
depends_on: [T-FLOW-17, T-OUT-11, T-OUT-12]
human_gate: null
touches:
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/test/constant-names-function.test.ts"
  - "packages/translate/test/fixtures/constant-names-function/**"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.10]
fulfils: []
relates: [T-FLOW-17, T-OUT-01, T-OUT-11, T-OUT-12]
---

# T-OUT-13 — A constant that names a function value

> **Filed 2026-10-08 under PROTOCOL §6.5** from the T-FLOW-17 implementation (`[claude-flow17-implementer]`): the module-constant form of an optional callee (`const G: Fn | undefined = ENABLED ? dbl : undefined`) did not elaborate for this reason alone. Pre-existing on `main`; loud (Lean rejects the module). Order: V8 on `packages/translate/src/program.ts` (T-OUT-11) and `translation.ts` (T-OUT-12), so it follows both.

## Goal
A module constant whose initialiser mentions a module function (as a value) elaborates under `lake env lean` and agrees with Node, or is refused with a located code.

## Why
- The module's declarations are emitted "constants in source order, then functions callee-first" (`translation.ts#assembleFunctions`, `lean-names.ts#forDeclaration`'s order check). A constant is therefore always placed before every function. `def HANDLER : Fn := TsLeanCorpus.….dbl` mentions `dbl`, which Lean has not seen yet: `Unknown identifier TsLeanCorpus.….dbl`.
- Reproduced on `main` @ ac0d64c6: `const dbl = (n: number): number => n * 2; export const HANDLER: (n: number) => number = dbl; export const use = (n: number): number => HANDLER(n)` extracts and emits; `lake env lean` reports the unknown identifier. A constant that mentions a function only inside a lambda body is the same.
- The dependency is recorded by the program index for functions (`emitOrder`) but not for the references a constant makes.

## Findings addressed
- **C10.10** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-05:** `forDeclaration` enforces one deterministic emission order, byte-identical on the corpus. The choice is the implementer's, recorded in the handoff: (a) a constant that references a function is placed after the functions it references (the order the check enforces becomes the dependency order, constants without a function reference keep their place first), or (b) it is refused with a located `TSL-E5xx` code. (a) keeps the programs the front accepts; either keeps the committed corpus byte-identical.

## Read first
- `packages/translate/src/translation.ts#emitModule`, `#assembleFunctions`; `packages/translate/src/program.ts#emitOrder`; `packages/translate/src/lean-names.ts` (`orderOf`, `forDeclaration`).

## Deliverables
1. The fix chosen above, in the three files only.
2. `constant-names-function.test.ts` + fixtures (Node vs Lean): a constant naming a function, a constant naming a function through a conditional (`ENABLED ? dbl : undefined`), a constant naming a function inside a lambda body, a chain (a constant naming a function that reads another constant), and the control that a program with no such constant is unchanged.

## Instructions
1. Reproduce with `lean`. 2. Test first, then the fix; `pnpm exec vitest run packages/translate`; `gen-corpus-lean --check`, `gen-tsir-goldens --check`, `check-determinism.mjs --lean`, `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `constant-names-function.test.ts`. **Deleted:** none. **Kept:** the order rows of `translation.test.ts`.

## Acceptance criteria
- [x] The shapes elaborate and agree with Node (or are refused, located) — `pnpm exec vitest run packages/translate/test/constant-names-function.test.ts`.
- [x] Mutation proof, KILLED/SURVIVED: the reference is ignored by the order -> KILLED; a constant without a reference moves after the functions -> KILLED by the control (byte-identity).
- [x] Corpus and TSIR goldens byte-identical or each change justified; DRT `pr` 0 divergences.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **A function that reads a constant** keeps the constant before it: the order is a dependency order over both kinds, and a cycle (a constant naming a function that reads that constant) is refused.

## Out of scope
- The line bookkeeping after a multi-line constant (T-OUT-12).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-10T18:20Z · impl-out13 · in-progress → review
- Did: **choice (a), dependency order, plus a located refusal for a cycle.** `program.ts#emitOrder` now orders the module's constants AND functions as one callee-first SCC order over call and value edges (a constant that reaches a function of its module, through constants too, is visited after the functions; every other constant keeps its place first, in source order, so a module with no such constant is emitted exactly as before: corpus and goldens byte-identical). `lean-names.ts#orderOf` and `translation.ts#emitModule/#assembleFunctions` follow `emitOrder` (the constants-first loops are gone). **Cycle, decided from evidence:** a constant on a reference cycle with a function (`const C: Fn | undefined = ON ? f : undefined; function f(){ … C … }`) or with itself/other constants cannot be a `mutual` member: Lean says `Incompatible termination hint … partial_fixpoint` for the constant, and with `partial_fixpoint` on it `Could not prove 'C' to be monotone in its recursive calls` (probed by hand, real Lean). It is refused `TSL-E500` naming the cycle (`is on a reference cycle with \`cyc\`: …`), and its readers `TSL-E507` (existing mechanism); the names are still handed out first so the emission order check holds. A recursive function group (`isEven`/`isOdd`) that a constant names is unchanged (mutual block emitted before the constant).
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/constant-names-function.test.ts` → exit 0, 10 passed (spawning test, real `lake env lean`; 33 Node-vs-Lean `#guard` rows over a constant naming a function directly / through a conditional / in a lambda body / in an array / in a record field / through another constant / higher-order / a mutual pair, plus 4 optional-constant definedness rows; controls: the pre-fix order is rejected as `unknown identifier`, a wrong guard is rejected, a program with no such constant keeps constants-first byte order). Without the src change the same file fails 7 of 10.
  - Mutations (16, all KILLED, run against constant-names-function + constant-line-sites + translation + program + lean-names tests): M1/M2/M3/M5 (dependent-constant partition dropped / function edge ignored / not transitive / no partition) by the index-order test (source order of independent constants); M4 (every constant deferred) by constant-line-sites and lean-names (9 tests); M6/M7/M11 (cycle constant or self-cycle not refused) by the cycle test and the Lean row; M8 (refusal code) ; M9 (refusal line kind); M10 (lean-names order back to constants-first, 7 tests); M12 (value edges dropped from the order, 5 tests incl. T-P2-38 and the Lean rows); M13 (mutual members unsorted); M14 (recursive flag dropped, 5 tests); M15 (constants have no outgoing edges: Lean rows); M16 (functions do not wait for constants they read: forward-reference and Lean rows). No survivors; note M1/M2/M3/M5 change only the position of independent constants (the DFS alone already respects every dependency), which is why the control is the byte-order test, not Lean.
  - `node scripts/gen-corpus-lean.mjs --check` → 129 corpus files byte-identical; `gen-tsir-goldens --check` → 48 goldens byte-identical; `gen-lean-grids/tokens/loop-examples --check` → exit 0; `node scripts/check-determinism.mjs --lean` → 129 files byte-identical across two processes (reversed module order). D-11: nothing moved, so no regeneration, digest unchanged; DRT `pr` (step 80) → 86 functions, 16603 cases, divergences 0; DRT nightly not run (corpus bytes unchanged).
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` → 499 tasks valid.
  - Full `pnpm check` (rebased tree, TMPDIR in the worktree) → exit 0, `run-check: all steps passed`, ratchet `9134 tests, 0 unexpected failure(s), 3 known failure(s) still failing` (exactly the 3 evaluate-decision KNOWN-FAILURE lines, `baseline-only: yes`). No load-only timeouts occurred in the final run. A first full run was ended by an external SIGTERM (`run-check: FAILED (exit 143)`, in the vitest phase, no test failure printed); the rerun above is the one that counts.
- Deviations (PROTOCOL §6.3): `touches` amended on `main` by plan commit `f866522d`: `vitest.config.ts` (SPAWNING_TESTS, rule (d)); V8 against T-PIPE-07/T-TRK-14/T-TRK-16/T-TRK-29/T-BLT-21 resolved as for T-OUT-11, by making T-PIPE-07 (root of that chain) depend on T-OUT-13.
- New gaps filed (plan commit on main): **C10.12 / T-OUT-15** (a constant that CALLS a module function, `const CALLED = dbl(21)`, is refused TSL-E502 "fallible initialiser" although the call is total and pure; unchanged here, asserted by the test) and **C09.45 / T-CHK-42** (a call whose callee reads a function-typed record field, `h.run(n)`, is refused TSL-E213 "callee does not resolve" while `const r = h.run; r(n)` extracts). Not filed: a constant on a cycle with a function stays a refusal (Lean has no mutual definition of a value; evidence above), the T-OUT-13 decision.
- Open: none. Next: T-OUT-15 and T-OUT-14 (a constant record with a lambda field) read the new order.

### 2026-10-10T19:10Z · reviewer-out13 · review → done
- Verdict: **approved**. Branch `main` had not moved (merge-base 4502498c), no rebase needed. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing.
- Probes (Node vs real Lean, my own fixtures): a diamond of constants naming one function (A=dbl, B=[A,dbl], C=[A], D=[B,C]), shadowing (a parameter named like a module function / constant), a hoisted function named by a constant before its declaration, and a three-module chain (constant naming an imported function, re-export, spread of an imported array, a constant naming a constant of another module): all elaborate and every `#guard` agrees with Node. Mutual lambda pairs and self-recursive lambda constants (`const f = (n) => g(n-1)`, also `Fn`-annotated) are FUNCTIONS in TSIR and are emitted exactly as on main (same lines, mutual block): the cycle refusal applies only to a true value constant (array / record / conditional / non-lambda) on a cycle, which Lean cannot define (the implementer's probe stands: `Incompatible termination hint` / `Could not prove monotone`), so no valid mutual lambda pair is falsely refused. A constant cycle that main already failed in Lean (`Unknown identifier`) is now a located TSL-E500 with TSL-E507 readers; member order of the message is sorted by id (independent of Map order).
- Main-vs-branch sweep over all 150 tsconfig projects under packages/ and fixtures/ (extract + translate, files and per-declaration status/leanLine compared): 3 differ: the two new fixtures and `packages/cli` (`claims-world.ts`: the two TSL-E502 refusal LINES of `HASH_A`/`HASH_B`, constants that call `H`, move below `H`; refusal counts unchanged, 14 = 14). No false refusal anywhere. All 47 corpus modules are byte-identical (gen-corpus-lean --check, 129 files). leanLine exactness: 2126 non-type declarations of the sweep land on their own `def` line (the 15 non-matches are mangled names such as `__lit(...)`, `unless`); `check-corpus-sourcemaps` 47 modules round-trip; `check-determinism --lean` 129 files byte-identical (reversed module order).
- Control: without the three src files the new test file fails 7 of 10 (restored). Mutations on src (16 run against constant-names-function, constant-line-sites, translation, program, lean-names tests): KILLED: drop the function edge, dependent constants first, members unsorted, functions before constants, cycle constant not refused, refusal code, no `forDeclaration` before refusal, refusal kind label, others includes self, constant read from the wrong map, lean-names order back to constants-first, functions reversed, dependent constants before the functions, `with itself` text, direct-only dependence; one **survivor, fixed**: single-pass dependence (a constant that reaches a function only through a LATER constant) and the placement of unrelated functions relative to dependent constants: new fixture `constant-names-function/reverse` + test "a dependent constant that precedes its dependency in the source" pin both (killed afterwards). Equivalent: `own.has(c)` dropped (the sets already contain own ids only).
- Interactions: T-OUT-11 `fixedError` is an index closure independent of emission order (checked consumers of `emitOrder`: lean-names and translation only); T-OUT-12 `leanLine`/`sites` verified above. Plan edges: `f866522d` makes T-PIPE-07 depend on T-OUT-13 (V8) and `check-plan` is valid (499 tasks); T-OUT-15 (C10.12) and T-CHK-42 (C09.45) reproduced (`const CALLED = dbl(21)` -> TSL-E502; `h.run(n)` refused while `const r = h.run; r(n)` emits).
- Note, no change needed: a source that uses a `const` before its declaration (`export const EARLY = later; export const later = ...`, TS2448, a ReferenceError at Node load) used to fail in Lean as `Unknown identifier` and is now emitted in dependency order. Such a program is not valid TypeScript, so the translator does not need to mirror its load failure; independent constants of valid programs keep source order.
- Full `pnpm check` on the final tree (HEAD before this line, main unmoved): exit 0, `run-check: all steps passed`, ratchet `9136 tests, 0 unexpected failure(s), 3 known failure(s) still failing` (exactly the 3 evaluate-decision KNOWN-FAILURE lines); no load-only timeouts occurred, so PROTOCOL §11.10 was not needed. Five gen-*.mjs --check exit 0 (goldens 48, corpus 129, grids, tokens, loop-examples); DRT `pr` ran in the check (86 functions, 0 divergences); DRT nightly not run (corpus and goldens byte-identical, no reports can move).
