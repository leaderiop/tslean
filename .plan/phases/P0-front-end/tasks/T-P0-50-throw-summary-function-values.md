---
id: T-P0-50
title: "The throw summaries treat a call through a function value (and a function value handed to a library model) as non-throwing"
phase: P0
lane: front
status: in-progress
owner: wf9-impl-T-P0-50
claimed_at: 2026-11-30T02:52:51Z
size: S
priority: normal
depends_on: [T-P0-41]
human_gate: null
touches:
  - "packages/front/src/effects.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/front/test/throws.test.ts"
  - "fixtures/golden/tsir/*.tsir.json"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-50 — Throw summaries through function values

> **Status:** `in-progress` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-41 (found there)

## Goal

`refineThrowEffects` (`effects.ts`) and the thrown-type analysis (`throws.ts`) count a `throw`, a call to a same-program function that throws, an `extCall`, and a `libCall` whose registry entry records `throws`. They do not count (1) a `call` whose callee is a function VALUE (`l:` callee: a parameter, a local lambda), because `types.ts` maps every function type with `throws: null`, and (2) a same-program throwing function passed as a VALUE to a library model (`xs.map(check)` is a `libCall` whose argument is `var v:…#check`, not a call). Both can throw in JavaScript.

T-P0-41 closed the throw-path rule itself: `analyzeParamOwnership` closes its own throwing set over these sites. What remains is the summaries every other consumer reads: `effects.throws` / `TsirFunction.throws` feed the translator's `isPureBody` and error type, and `throws.ts`'s catch policy (TSL-E239: a catch over an unknown-thrown union is refused; a union that misses the function value's throw is not "unknown").

## Probes (verified 2026-09-29 by T-P0-41, `extractProgram` with `keepReceiverMutation`, `effects` printed)

```ts
type Bag = { n: number; items: number[] }
const check = (x: number): number => { if (x < 0) { throw "neg" } return x }
export const fnValueAfterMut = (b: Bag, f: () => number): number => { b.n = 1; return f() }      // effects.throws false
export const callbackValueAfterMut = (b: Bag, xs: number[]): number[] => { b.n = 1; return xs.map(check) } // effects.throws false
export const guarded = (f: () => number): number => { try { return f() } catch { return 0 } }   // to probe: E239 / emitted catch
```

## Deliverables

- first establish, with the probes, whether any consumer is silently wrong (the emitted Lean of `guarded` and of a caller of `fnValueAfterMut`: does it build, and does it mean the JS); record the result; if a silent wrong meaning is found, add this task to the `depends_on` of the phase exit that owns the consumer;
- count both shapes as throwing an unknown value in both summaries (a function value's thrown type is unknown), through the total visitor; tests over every position; census and regenerated goldens with the changed functions listed (goldens will change for every function that calls a function value).

## Reviewer probe results (T-P0-41 review, omp-reviewer, 2026-09-29)

The first deliverable was probed (extract → `translateProgram` → `lake env lean`, fixtures under the reviewer scratchpad `rv-50`, `rv-50b`, `rv-50c`): **loud or correct today, no silent wrong meaning.** A function whose summary is non-throwing is emitted generic in `{ε : Type}`; calling a function value, or handing a throwing function to `mapM`, forces its error type, so the definition does not elaborate (`useApply`, `mapCheck`, `guardedUse`, `guardedLocal`, `g7 = (x) => apply(check, x)`: "Application type mismatch … JsResult Record_RecordCode JsNum … expected JsResult ε JsNum"). When the enclosing function itself throws the same declared type, it elaborates and propagates the error exactly as Node does (`g5 = apply(check, -1)`, `g6 = [1, -1].map(check).length`: Lean `.error`, Node throws `{ code: 1 }`). The catch consumer cannot be assessed yet: every `try … catch` probed fails to elaborate for unrelated reasons (a catch handler is emitted as `fun e => r := …` / `fun e => let x ← …` without `do`: a parse error; T-P0-36 item 4 covers `return` inside `try`, the reviewer appended the handler case there). Re-run the `guarded` / `g1` / `g3` probes when T-P0-36 lands: once a catch elaborates, a catch over `apply(check, x)` whose union omits `check`'s thrown type is the shape to check against Node.
