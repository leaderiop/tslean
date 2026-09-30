---
id: T-P2-40
title: "A translator temporary can take the name of a source local (`let add_1 ← …` shadows `const add_1`): a silent miscompilation"
phase: P2
lane: translate
status: claimed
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

- [ ] `tempClash(1)` = 102 in the emitted Lean (Node-checked test that fails on the current emitter)
- [ ] a local spelled like each kind of temporary agrees with Node
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · created
- Probe: reviewer harness (extract → `moduleText` → `lake env lean` with `#eval` rows) on the T-P0-58 branch; Node `tempClash(1)` = 102, Lean 4. The emission code (`emit.ts` `fresh`, `expr.ts` `bindMonadic`) is unchanged by T-P0-58, so `main` has the same defect.
