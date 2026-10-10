---
id: T-OUT-17
title: "A total-looking callee that fails in the model (unsafe integer, non-integral) is a Lean elaboration error at the constant, not a located refusal"
phase: OUT
lane: translate
status: review
owner: impl-out17
claimed_at: 2026-10-10T22:00Z
size: S
priority: normal
depends_on: [T-OUT-15, T-OUT-18]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/fixtures/constant-initialiser-17/**"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-233
decision: [D-05]
findings: [C10.14]
fulfils: []
relates: [T-OUT-15, T-OUT-13]
---

# T-OUT-17 — A total-looking callee that fails in the model (unsafe integer, non-integral) is a Lean elaboration error at the constant, not a located refusal

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-15 implementation (`[impl-out15]`). Coverage, not soundness: the refusal below is conservative and located.

## Goal
A constant whose initialiser reaches an operation that leaves the verified model (`dbl(2 ** 60)`: `ModelError.unsafeNumber`) is refused `TSL-E502` located at the constant, or evaluated when the model has the value, instead of the module failing to elaborate.

## Why
T-OUT-15 evaluates a binding initialiser in `JsResult Empty` and proves the run is `some` with `rfl`. A callee whose run is a model failure (or divergence) therefore makes Lean report `Application type mismatch` at the constant (no value is invented: sound, loud), but the whole module stops elaborating where every other uncoverable form is a located refusal. The class is wider than an unsafe integer (T-OUT-15 review): a non-integral number (`1 / 2`, `0.1 + 0.2`, `Math.floor(1.5)` written directly in an initialiser, e.g. `packages/front/test/fixtures/origin/input.ts#esMathFloor`), `Number.MAX_SAFE_INTEGER + 1`, an overflow of a product, and a `for…of` over a few hundred elements (`maximum recursion depth has been reached`) all make the module fail to elaborate, where `main` refused the constant located. A direct initialiser is as exposed as a callee. The translator cannot run the computation; options are a conservative static check on literal arguments, or a refusal route from `verify`'s Lean log.

## Findings addressed
- **C10.14**: closed by Deliverables.

## Decision
- **D-05:** the choice is the implementer's, recorded in the handoff.

## Read first
- `packages/translate/src/funs.ts#evaluationBlocker`, `#emitConstant`; the handoff of T-OUT-15; `packages/translate/test/constant-calls-function.test.ts`.

## Deliverables
1. Probe real Lean with `dbl(2 ** 60)`, `half(1.5)`-style arguments, `x / 0`. 2. Choose (D-05, implementer): a static argument check for literal-only initialisers, or document the elaboration error as the contract and make `verify` map it to the constant's source span. 3. Test: Node vs real Lean; the failing form is located.

## Acceptance criteria
- [x] The new test passes against real Lean and Node: `pnpm exec vitest run packages/translate/test/constant-initialiser-17.test.ts`.
- [x] Mutation proof, KILLED/SURVIVED, at least 10.
- [x] Corpus and TSIR goldens byte-identical or each change justified.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A constant is evaluated once at module load, in source order: a value Lean holds must be the value Node computes, or the refusal stays.

## Out of scope
- The order of constants and functions (T-OUT-13); the rule of T-OUT-15 for throwers, recursion, `while` loops and externals.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-11T02:00Z · impl-out17 · in-progress → review
- **Decision (D-05, CCR-EL-233): a reference run of the initialiser against the model, in the translator (`packages/translate/src/model-run.ts`), consulted by `emitConstant` before the `def` is emitted.** Evidence, from probing real Lean on 3000+ constants: the failures are not only an unsafe integer. A non-integral number is the model's erased `frac` and is a VALUE (`1 / 2`, `HALF`, elaborates), but every operation that needs its value fails (`0.1 + 0.2`, `PRICE * (1 - 0.2)`, `Math.floor(1.5)`, `0.5 * 2` although Node gives the integer 1, a `frac` compared with a `frac`, `Math.max(1, 0.5)`). Node's final value therefore decides nothing, so "evaluate in Node and refuse when the result is outside the model" is unsound and was rejected. "An isolated elaboration per constant" needs Lean at translate time (a pure TypeScript function today) or a second pass through `verify` (outside `touches`; `translate` alone would still emit the broken module). The run is the translator's own evaluation of the TSIR: numbers as `Num.lean` (int / frac / nan / ±inf, safe-integer rules, sign-of-zero rows), the facade library forms (map, filter, find, some, every, reduce and index forms, flat, concat, slice, at, includes, indexOf, Math.*, String.at/split, Set and Map constructors and `has`), statements (let, assign, if, switch, for-of with break/continue/return, try/catch/throw), calls of module functions and lambdas, optionals and narrowing (`xs[7]!`, `!` on undefined, an absent field), constants read by constants. Verdicts: `completes` (emit as T-OUT-15 does), `fails` (a model failure, a throw, a `for…of` left by a labelled jump of a nested loop = `Loop.run`, which Lean does not reduce, a `sort` (well-founded recursion, measured), a nesting past the depth budget), `undecided` (a form with no row: refused too, a constant is emitted only when PROVEN to complete). **The run only decides whether to emit; the value is still what Lean computes** (`Option.get … rfl` unchanged), so a divergence between the run and Lean stays loud: `completes` while Lean fails = the pre-T-OUT-17 elaboration error; `fails` while Lean would complete = a refusal without need (the depth margin only). A constant that reads a refused constant stays TSL-E507 (the run does not count such a read as its own verdict).
- **Depth.** Lean's `maximum recursion depth` appears at ~60-80 loop elements (~33 for map/filter). The run estimates it (bind 9, call frame 9, loop element 8, list builder 16 units; additive along nesting, finished sequential statements do not add). On the probe families Lean's limit is 516-538 units, but fuzzing found a function (nested ifs + loops + many locals) failing at 360, so `DEPTH_BUDGET = 250` (0.7 of the smallest estimate Lean rejected, over 1250 probed constants, 150 rejected by Lean). Over-refusal region: loops over more than ~30 elements, more than ~25 sequential operations; pinned by the `depthfam` rows. Honest limit: the estimate is a calibrated heuristic, not a proof; its failure mode is the old loud elaboration error.
- **Probes (Node vs real Lean).** Differential harness (control = `reference.enabled = false`, the pre-change emission): numeric grid 11x11 operands x 15 operations + 77 unary = 1881 constants (a first 14-operand grid of 3038 too): every emitted constant elaborates with Node's value, every refused one fails in its unchecked emission, 0 disagreements; the 106-constant `forms` fixture; ~3500 random constants (expression fuzz, statement fuzz with loops/switch/sets, depth stress): 0 emitted-but-Lean-fails. Findings that shaped the code: `sort()` of any array (even empty; numbers or strings) and `sort(cmp)` of 2 or more elements do not reduce; a labelled `continue outer` from a nested loop is `Loop.run`; `lt(frac, ±inf)` is decided; `includes(frac)` fails only when two fracs are compared before a hit; `new Set([0.5, 0.7])` fails. Lean stops reporting at 100 errors a run (`maxErrors` cannot be set from the file): the grid control is elaborated in chunks of 60.
- Did: `model-run.ts` (new), `funs.ts` (verdict → TSL-E502 `has an initialiser that leaves the verified model when the module loads: <operation, operands> … (at line:col)` / `… cannot check against the verified model`), tests `model-run.test.ts` (26 fast: Node-oracle grid of every arithmetic and relational row, frac and unsafe tables, Math/library/statement/depth rows) and `constant-initialiser-17.test.ts` (9, real Lean: headline, grid, forms incl. the run's values against Node's, depth family, undecided), fixtures `grid` and `depthfam` (generated, asserted equal to their generators), `headline`, `forms`; `vitest.config.ts` SPAWNING_TESTS; spec 008 rev 1.43 (the `TSL-E502` row: the Lean elaboration error sentence is now the located refusal; also corrected that `1 / 2` is a value) and spec README rev 1.231, CCR-EL-233 (cited in both; check-ccr 227/227). `touches` amended and T-PIPE-07 made to depend on T-OUT-17 (V8 on vitest.config.ts) in plan commit 906f2b0a.
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/constant-initialiser-17.test.ts packages/translate/test/model-run.test.ts` → 35 passed (real Lean, ~30 s unloaded).
  - Control: against `main`'s `funs.ts` three Lean rows fail (headline x2, forms).
  - Sweep main vs branch, 185 projects: the only change is `front/test/fixtures/origin/input.ts#esMathFloor` emitted → refused TSL-E502 (`Math.floor(1.5)`, the documented regression); every other constant has identical status, code and detail (E502 total 43 → 44).
  - Five `gen-*.mjs --check` exit 0 (48 goldens, 129 corpus files byte-identical, digest untouched); `pnpm typecheck:packages` ok; `node scripts/check-front-hygiene.mjs` ok (`evaluate` is a banned identifier: `runConstant`); `node spec/scripts/check-{registries,links,ccr}.mjs` exit 0.
- Mutations of `model-run.ts` / `funs.ts` (19): KILLED 19 (one SURVIVED first and was fixed with a new test): add safe-range check dropped, product result check dropped, 0/0 row, `frac === frac` decided, `frac < int` decided, rounding of `frac` allowed, depth budget huge, element cost 1, `sort` completing, `assumeCast` of an absent value, index narrowing off, labelled `for…of` allowed, poisoned read undecided, unsafe integer to string, `Math.max` over `frac`, `while` completing, falling off a function, `fails` verdict not refused (killed by the Lean rows); `undecided` verdict not refused (SURVIVED, then killed by the new generator-block callee test).
- Gaps: filed **T-OUT-21 (C10.18)**: a function with about a hundred sequential statements fails to elaborate at its own `def` (recursion depth), independent of constants (plan commit 02a9df5c). Noted, not filed: the T-OUT-15 `libEffects` rule still refuses a callee with any library call (T-OUT-19; the run already has the rows to decide those callees).
