---
id: T-P0-36
title: "Extracted constructs whose Lean does not elaborate: parameter assignment, thrown string literal, zero-parameter external callback, return inside try"
phase: P0
lane: front
status: in-progress
owner: wf36-impl-T-P0-36
claimed_at: 2026-12-02T13:28:30Z
size: M
priority: normal
depends_on: [T-P0-30]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/scoped-names.ts"
  - "packages/translate/src/externals.ts"
  - "packages/front/test/loud-emission-failures.test.ts"
  - "packages/front/test/fixtures/loud-emission-failures/**"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/translate/test/loud-emission-failures.test.ts"
  - "packages/translate/test/fixtures/loud-emission-failures/**"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/funs.test.ts"
  - "packages/translate/test/externals.test.ts"
  - "spec/components/016-construct-coverage.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-278
---

# T-P0-36 — Extracted constructs whose Lean does not elaborate: parameter assignment, thrown string literal, zero-parameter external callback, return inside try

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-30

## Goal

Turn four constructs that today extract and then fail to elaborate in Lean into either correct code or a located refusal, so the front-end never hands the translator a program whose Lean does not compile.

## Why (probed 2026-09-29 by the T-P0-30 reviewer; all LOUD, none silent)

1. **Assignment to a parameter of a function** (`(x: number) => { x = x + 1; return x }`) is emitted as `x := add_1` on an immutable binder: `error: Variable x cannot be mutated`. Lambda parameters are refused (TSL-E230/E302); the function level is not. Fix: a mutable shadow local (`let mut x := x`) or TSL-E230.
2. **`throw "neg"` in a function whose thrown type is `TslValue`** emits `throwJs (JsString.ofUtf16 "neg")`: `Application type mismatch ... expected TslValue`. Needs the `TslValue` string wrap. No corpus function throws a literal.
3. **A zero-parameter callback in the opaque-external form** (`xs.map(() => 1)` outside a recursive function) emits `fun () => ...`, which does not match the external's `JsNum -> ...` callback type. The facade path was fixed in T-P0-30; the external path still emits it.
4. **A `return` inside a `try` body** emits `TsLean.tryCatch (do ... return ...) (fun e => ...)` followed by `failModel`, and the `return` values are checked against `Unit`: `Type mismatch JsNum.int 1 has type JsNum but is expected to have type Unit`. try/catch whose body returns has no working emission.

## Deliverables

- one fix or refusal per item with a negative/positive test using the real-Lean probe (`packages/translate/test/support/lean-probe.ts`); item 4 may be a TSL-E2xx refusal until the emission exists, with a note in spec 016.

## Acceptance criteria

- [ ] each of the four probes either elaborates in Lean and `#guard`-evaluates to the ECMAScript value, or is refused with a registered TSL code (front-end test)
- [ ] `lake build TsLeanCorpus`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`, `pnpm check` exit 0

## Pitfalls

- Check that no merged corpus declaration changes status (census before/after); if one does, it was already wrong and must be listed.

## Out of scope

- The thrown-type analysis walk (T-P0-33).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (findings of the T-P0-30 review)
- Items 1 and 2 were reported by the T-P0-30 implementer; 3 and 4 were found by the reviewer's probes.

### 2026-09-29T21:15Z · omp-reviewer · addendum (found in the T-P0-41 review)
- A fifth loud shape: a `catch` HANDLER whose body assigns or binds is emitted as a bare lambda body, `(fun e => r := (TsLean.JsNum.int 7))` / `(fun e => let neg_4 ← … ; r := neg_4)`, which does not parse ("unexpected token ':='", "unexpected token '←'"). Probe: `let r = 0; try { r = f() } catch { r = -1 } return r` (reviewer scratchpad `rv-50`, `rv-50b`). No corpus module uses `tryCatch` today. T-P0-50's catch probes depend on this being fixed.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/translate/src/**` → `packages/translate/src/expr.ts`, `packages/translate/src/stmt.ts`, `packages/translate/src/funs.ts`, `packages/translate/src/scoped-names.ts`; `packages/front/test/**` → `packages/front/test/loud-emission-failures.test.ts`, `packages/front/test/fixtures/loud-emission-failures/**`, `packages/front/test/lower-stmt.test.ts`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/loud-emission-failures.test.ts`, `packages/translate/test/fixtures/loud-emission-failures/**`, `packages/translate/test/expr.test.ts`, `packages/translate/test/stmt.test.ts`, `packages/translate/test/funs.test.ts`

### 2026-12-02T14:40Z · wf36-impl-T-P0-36 · claimed (plan amendment, PROTOCOL §6.3)
- touches amended: + `packages/translate/src/externals.ts`, + `packages/translate/test/externals.test.ts`. Item 3 (zero-parameter callback passed to an opaque external) fails because the External.lean signature generator (`externalSignature`, `generalisedType` case `fn`) renders a zero-parameter function type as a bare `TsLean.JsResult ε R`, while `leanType` (types.ts, T-P2-38) and the emitted lambda use `Unit → TsLean.JsResult ε R`. The fix is in the generator; no claimed/in-progress/review task touches either file (T-P2-76 only measures externals.ts under Stryker, its touches are its own test files). The corpus External.lean has no zero-parameter callback, so it stays byte-identical.
