---
id: T-P2-40
title: "A translator temporary can take the name of a source local (`let add_1 ← …` shadows `const add_1`): a silent miscompilation"
phase: P2
lane: translate
status: done
owner: omp-translate-40
claimed_at: 2026-09-30T12:00Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/**"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/translate/test/fixtures/name-capture/**"
  - "packages/translate/test/support/**"
  - "packages/translate/test/funs.test.ts"
  - "lean/TsLeanCorpus/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-40 — A translator temporary can capture a source local's name

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** critical-path
> **Found by:** the T-P0-58 review (omp-reviewer, 2026-09-30), while probing local naming.

## Goal

No name the translator invents (the ANF temporaries `add_1`, `mul_2`, `g_2_4`…, the loop names `loop_12`, `loop_12_s0`, `loop_12_st`, and every other `ctx.fresh` result or name derived from one) can equal the Lean name of a source binding visible where it is bound. A source program's meaning never depends on how its locals are spelled.

## Why (measured on `tsl/T-P0-58-bare-block-scope`, same code on `main`)

`ctx.fresh(base)` (`packages/translate/src/emit.ts`, `${base}_${++counter}`, module-wide counter) is used for the ANF bindings of `bindMonadic` (`expr.ts`), and nothing reserves the names of the source locals. A local spelled like a temporary is shadowed by it:

```ts
export function tempClash(a: number): number {
  const add_1 = 100
  const b = a + 1
  return add_1 + b
}
```

emits

```lean
let add_1 := (TsLean.JsNum.int 100)
let add_1 ← TsLean.JsNum.add a (TsLean.JsNum.int 1)
let b := add_1
let add_2 ← TsLean.JsNum.add add_1 b
return add_2
```

Node: `tempClash(1) === 102`; the emitted Lean returns `4` (real compiler, `#eval`, reviewer probe harness). Silent: the declaration is `extracted` and the Lean elaborates. No corpus local today matches `<name>_<digits>` (checked over the 48 TSIR goldens), so the corpus is unaffected; any user program with such a local is not. The T-P0-58 `«x#2»` names are safe (`#` is in no temporary), but the sanitized base of a numbered local callee (`g#2` → `g_2_4`) is in the same space.

## Instructions

1. Make the temporaries unable to collide: either reserve every source-local Lean name of the function (after `withEmissionNames`) in `fresh` (skip a counter value whose name, or any name derived from it, is reserved), or put temporaries in a namespace no JavaScript identifier can spell (for example a trailing `'`, `add_1'`, which Lean accepts and JavaScript does not). Prefer the option that keeps the corpus byte-identical; if the corpus changes, regenerate with the generators and re-check the proofs.
2. Cover `bindMonadic`, the loop names (`loops.ts`/`stmt.ts`: `loop_N`, `loop_N_s0`, `loop_N_st`), `str_N`, and any other `fresh` caller.
3. Tests: `tempClash` above (Node-checked, real Lean), a local named like a loop temporary inside a loop, and a numbered local callee next to a source local `g_2_N`.

## Acceptance criteria

- [x] `tempClash(1)` = 102 in the emitted Lean (Node-checked test that fails on the current emitter)
- [x] a local spelled like each kind of temporary agrees with Node
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · created
- Probe: reviewer harness (extract → `moduleText` → `lake env lean` with `#eval` rows) on the T-P0-58 branch; Node `tempClash(1)` = 102, Lean 4. The emission code (`emit.ts` `fresh`, `expr.ts` `bindMonadic`) is unchanged by T-P0-58, so `main` has the same defect.

### 2026-09-30T15:30Z · omp-translate-40 · claimed → review
- Did: `packages/translate/src/fresh-names.ts` (new): every declaration draws its invented names from `reservingFresh`, which skips a candidate `g` equal to a name of the declaration (every Lean name an `l:`/`v:` id anywhere in it spells, the module's function, constant and type names) or to the emitter's unqualified vocabulary, or such that a declaration name is `g_…` (so no derived name `g_s0`/`g_st`/`g_ctl`/`g_rest`/`g_xs` can be one either). Total by construction (reserved set finite, candidates distinct and unbounded; invented names pairwise distinct because each carries its own trailing `_<digits>` and no derived suffix is all digits); the counter is skipped only on a collision, so output without one is unchanged. Wired in `funs.ts` (`emitFunction`, `emitConstant`); `EmitContext.generated` (optional) records the names per declaration for the validator. `scoped-names.ts`: a LOCAL spelled like the vocabulary (`pure some none Option List Bool Unit Int TsLean TsLeanCorpus throwJs ε`, or a `Record_/Enum_/Alias_/Union_/Shape_` head) is named by its unique id (`«none#0»`). A MODULE function/constant so spelled is named with a trailing `'` (`none'`, `declLeanName`: no JS identifier and no invented name contains `'`) at its def, every reference (`refLeanName`), the oracle and the source map — Lean prefers the namespace's own `none`, so `return undefined` returned the constant.
- Chosen approach and why: the reserving supply (not a primed temporary namespace) — provably total (argument above, and the validator below), and the corpus, the fixtures and `EmittedLoops.lean` stay byte-identical, so no merged proof is touched.
- Acceptance: `pnpm vitest run packages/translate/test/name-capture.test.ts` → 6/6: 46 real-Lean `#guard` rows vs FRESH Node runs (task probe `tempClash(1)` = 102 in its own module so its temporary is `add_1`; ANF op/call/lib temporaries, `and_`/`or_`/`cond_`/`nullish_`/`eq_`/`eqx_`/`idx_`/`x_some_`/`str_`/`mapM_`/`merge_`/`spread_`/`try_`/`ret_`, the numbered local callee `g_2_N`, loop `loop_N`/`_st`/`_s0`/`_ctl`/`_rest`/`_xs`, locals `none`/`some`/`pure`/`throwJs`/`ε`, module `none`/`some`); control row (pre-fix `tempClash(1) = 4`) rejected; validator over all 48 TSIR goldens (>100 declarations, >100 invented names), >100 adversarially respelled declarations (each function's first local respelled to each invented name of its module) and all 12 translator fixtures: invented ∩ (source ∪ module ∪ vocabulary) = ∅, no source name extends an invented one, every binder of the emitted text is a source, invented(-derived) or closed-term binder (`x o k v _`), every free identifier is source, invented, closed, a type name or vocabulary, no kept local is vocabulary. Validator with the supply disabled: 154 collisions reported (it detects the defect).
- Failing first (main 3aab7a1 emitter + fixture, `#eval` per row): SILENT on main — tempClash 4 (Node 102), andClash(1) true (false), orClash(5) true (false), condClash(5) 30 (16) / (-1) 0 (1), calleeClash(1) 22 (16), narrowClash(4) 8 (7), nullishClash 6/8 (9/10), eqClash(3,3) true (false), loopState(3) 6 (1003) / (0) 0 (1000), noneLocal(10) `some 10` (undefined), module `useNone(3)` `some 5` (undefined). LOUD (no elaboration): loopParam, loopInit, loopCtl, forOfClash, tryClash, idxClash, mapClash, mergeClash, strClash, someLocal, pureLocal, throwJsLocal, epsilonLocal, module `some`. retClash agreed (a dispatch binder's scope holds no source code; kept as a row).
- Gates (rebased on main aee04eb): `pnpm check` → exit 0 (7m01s, vitest 4022/4022 + 7/7; a first run failed only `funs.test.ts` on the renamed `pure'`, fixed in 64f7623); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean`, `gen-tsir-goldens`, `gen-lean-grids`, `gen-loop-examples` `--check` twice → all exit 0 (129 corpus files byte-identical; EmittedLoops unchanged); `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → success (241 jobs); `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanCorpus.Oracle/TsLeanProofs → clean; `check-plan` → 0. Generated output unchanged, so no per-module 47/47 or pp.all comparison is needed. All 12 translator fixtures emit byte-identically before/after (diff of the full emission).
- Name-capture audit: ANF temporaries (`bindMonadic`, every `fresh` caller in `expr.ts`) — fixed (supply); loop state `loop_N` + `_s0`/`_st`/`_ctl`/`_rest`/`_xs` — fixed (prefix rule); outcome dispatch `ret_N` and `try_N` — fixed; `tryFinally`/`tryCatch` binders — the handler binder is the source catch binding or `_`, nothing invented; `eqx`/`eqy`, `spread_N` — fixed; closed-term binders `x` (coerceValue/List.map/Option.map), `o` (optional projection), `k`/`x` (set values), `v` (`some v` arms whose other arm holds the source term) — safe by construction (no source term in their scope), enforced by the validator; oracle codec names (`enc_/dec_Record_X`, `entry_i`, `x0`/`a0`/`y0`, `fields`, `f0`) — separate oracle namespace, every source reference qualified, every binder in a closed term: safe, unchanged; record/shape names — `Record_X…` in the module namespace are reserved from the supply, shapes are referenced qualified, a local spelled `Record_…` is renamed; `_` binders — safe; `ε` — vocabulary; `backward.ts` `emitBackwardCall` (not wired into emission) takes the caller's `fresh`, which is the reserving one once wired.
- Deviations: touches narrowed at claim to `packages/translate/test/{name-capture.test.ts,fixtures/name-capture/**,support/**}` (T-P4-10 holds `packages/translate/test/oracle.test.ts`), then `packages/translate/test/funs.test.ts` added (its function named `pure` is now `pure'`). The task file asked for the byte-identical option; both the reserving supply and the module/local vocabulary escapes keep it.
- Open: none filed (the one loud neighbour found, an optional module constant read at its narrowed type, is fixed in T-P2-37).
- Next: T-P2-37 is stacked on this branch (`tsl/T-P2-37-local-types-scope`). Emitted loop Lean is unchanged (no `EmittedLoops.lean` regeneration needed).

### 2026-09-30 · omp-reviewer · review → done
- Rebased onto main 9b9a21e (no conflict; main had moved by one T-P2-45 plan commit). Re-verified from a clean detached checkout (`../tsl-review-T-P2-40`).
- Gates: `pnpm check` → 4126/4127 vitest, the one failure `packages/smt/test/check-isolation.test.ts` ("a script that sets a short timeout…", 120 s timeout at load ~50, SMT lane, untouched here) passes alone (12/12); every check-step before it passed. `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean`/`gen-tsir-goldens`/`gen-lean-grids`/`gen-loop-examples` `--check` twice → 129 corpus files, 48 goldens, grids, EmittedLoops byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → 241 jobs ok; `check-lean-axioms` TsLean 1465 / TsLeanCorpus 2398 / TsLeanCorpus.Oracle 495 / TsLeanProofs 900 declarations clean; `pnpm ts-lean verify --gate --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, 595/595 PROVEN, kernel replay 1697, digest unchanged; check-registries/links/ccr/dod-table → 0; check-plan → 0.
- Adversarial probes (reviewer harness: extract → emit → real Lean `#guard` vs FRESH Node, EL-COMP-009 comparator): 33 rows, all agree — locals `Option`/`List`/`Bool`/`Unit`/`Int`/`TsLean`, a parameter `TsLeanCorpus` next to a cross-module call, `v`/`o`/`k`/`x` next to the closed binders (nullish, `?.`, `map`), module functions `add`/`JsNum`/`Logic`/`failModel`/`TsLean`/`add_1`/`loop_2_st`, a module constant `pure`, a parameter `none`, a local `some`, a block-local shadowing a module function called after the block, `fact_1` in a recursive function, `$`/`a$b`, a `_` parameter, `abc`, `ϵ`, `α`/`β`. Control on main's translator: 12 of the 33 fail (the module constant `pure` breaks every `pure`; `noneParam(5)` returns the parameter: silent).
- Keyword spellings (148 rows: 65 spellings as local and parameter, 18 as module functions): 34 of the listed Lean keywords are escaped and agree; 31 spellings produce Lean that does not parse (`mut unless Type Prop Sort nomatch nofun λ Σ Π termination_by decreasing_by partial_fixpoint local opaque noncomputable using sorry omit include scoped initialize builtin_initialize meta nat_lit show_term dbg_trace haveI letI`, and Cyrillic/fullwidth letters, which `needsEscaping` passes bare): LOUD, never silent (every such name has a binding site that fails), pre-existing in `names.ts` (not in this diff). Filed T-P2-46 (derive the reserved set from the pinned toolchain's token table with `open TsLean` active).
- Decision: approved, merged.
