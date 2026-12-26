---
id: T-P6-258
title: "The callback of an Effect row that declares another parameter type than it is given emits Lean that does not elaborate"
phase: P6
lane: translate
status: done
owner: wf190-impl-T-P6-258
claimed_at: 2026-12-26T15:38:12+01:00
size: S
priority: normal
depends_on: [T-P6-225]
human_gate: null
touches:
  - "packages/translate/src/effect.ts"
  - "packages/translate/test/effect-callback-parameter.test.ts"
  - "packages/translate/test/fixtures/effect-callback-parameter/**"
  - "fixtures/README.md"
  - "packages/translate/test/effect-gen-emission.test.ts"
  - "packages/translate/test/fixtures/effect-gen-emission/refused.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-417                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-258 — parameter of an Effect callback

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf183-impl-T-P6-225, from the review of that task. Older than it: no type predicate is needed. The whole module is lost, never a wrong value.

## Goal
The value an Effect row hands to its callback is converted to the parameter the callback declares, as the argument of any other call is.

## Why
```ts
interface L { readonly v: number | undefined; readonly n: number }
interface V { readonly v: number | undefined }
export function mapped(l: L): Effect.Effect<number> { return Effect.map(Effect.succeed(l), (x: V) => x.v ?? 0) }
export function flatMapped(l: L): Effect.Effect<number> { return Effect.flatMap(Effect.succeed(l), (x: V) => Effect.succeed(x.v ?? 0)) }
export function optional(n: number): Effect.Effect<number> { return Effect.map(Effect.succeed(n), (x: number | undefined) => x ?? 0) }
export function caught(l: L): Effect.Effect<number> { return Effect.catch(Effect.map(Effect.fail(l), () => 1), (x: V) => Effect.succeed(x.v ?? 0)) }
```

`mapped` is emitted as `mapM (fun (x : Record_V) => …) (succeed l : EffM Unit Empty Record_L)`: the function takes a `Record_V` and the computation gives a `Record_L`, so Lean rejects the module. `effect.ts#callback` writes the binder at the declared type and never compares it with `param`, the type of the value the row hands over. The argument of a row is at no flow site, so nothing converts it.

## Read first
- `packages/translate/src/effect.ts`: `callback`, `atSuccess`, the check of the handler in `Effect#catchTag`
- `packages/translate/src/convert.ts`: `conversion`, `etaFunction` (the same case for a callback of `map`); `packages/tsir/src/flows.ts`: `operationParameter` (T-P6-240 gave the arguments of a port operation their flow site)
- `packages/translate/src/held-types.ts`: `#lackedByCallback`, which refuses a parameter that asks for a field only a claim gives

## Instructions
1. Red first: the four functions above, a list, a variant into its union, a parameter with a default, a destructured one, `Effect.catchTag`, and each row under `yield*`.
2. Convert the value once, in `callback`, for every row, with the one conversion point. If the flow site has to be in `flows.ts`, amend `touches` first, as the front end reads that file too.
3. Where no conversion exists, refuse the function (`TSL-E512`), so that the module elaborates.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/effect-callback-parameter.test.ts` → exit 0, red before the fix; each function gives Node's value in real Lean, or is refused and the rest of the module elaborates
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A field that only a type predicate gives the value (T-P6-225: refused).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T15:27Z · wf190-impl-T-P6-258 · in-progress → review
- Did: `effect.ts#parameterOf` converts the value a row hands over to the parameter its callback declares, by `convert.ts#conversion`, once, for `map`, `flatMap`, `catch` and `catchTag`. The callback is `fun (p : S) => let x : T := c p; b`; where the types are one Lean type the text is as before. A rest parameter is the list of the one value. No conversion, or one that fills a field with `none`, is `TSL-E512` at the function. The check of the handler in `catchTag` (`TSL-E500`) is gone: a handler over a union of interfaces is emitted. Spec: EL-COMP-011 §10 (CCR-EL-417).
- No flow site was added to `flows.ts`: the value handed over is no expression of the TSIR. The front end therefore looks for no excess key there, which is why a conversion that fills an optional field is refused and not emitted (T-P6-342).
- Neighbouring forms covered: a record of fewer fields, an option of either nil and of both, `undefined`, `x?`, a variant and a union into a wider union, a union of kinds, a list, a tuple, a map, an Effect, a function of fewer parameters, a computation that never fails, a rest parameter (same type, converted, by an alias), a program name `p`, nested rows, each row under `yield*`. `Object.keys`, `===` and a write through the converted value are refused by the front end (`TSL-E305`, `TSL-E303`, `TSL-E313`); each is pinned in `refused.ts`.
- Acceptance:
  - `npx vitest run packages/translate/test/effect-callback-parameter.test.ts` → exit 0, 2 passed (46 guards in real Lean against Node, and a control). Red with `effect.ts` reverted: 2 of 2.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0; `gen-loop-examples.mjs --check` → exit 0
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates on the rebased tree, exit 0 each: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-258`; `check-registries`, `check-links`, `check-ccr`; `run-check.mjs --step` with the static steps of §9.2 rule 3 (60 and 70 by their own commands) and 71-census-freshness, 88-census-generality-fresh.
- Affected tests: 48 files (every `effect-*` and `mutation-expr-s*` of translate, the source guards, the claimed-record and flow tests, `effect-oracle-drt`, `effect-gate-corpus`, `scale-bound`, `pipeline` of cli) → exit 0, 755 passed; `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0, digest unchanged.
- Tree: 951fbeb58f2f6abb47ab918878ac923049734104 before this entry; base 92b264b9e
- Baseline-only: no full check run (§9.2)
- Probes: 19 mutants by hand on the final tree, 19 killed by `effect-callback-parameter.test.ts`: the conversion, its refusal, the refusal of a filled field and its path, the rest parameter (4 forms), `calling`, the binder (`_` never, always), the fresh name, the type of the `let`, the landing in each of the 4 shapes of a callback, the local, the value `catchTag` hands on. The test `landed.k !== "term"` is no mutant: `conversion` gives an unwrap or a projection only with `assumed`, which this site never sets; it is there for the type.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this branch
- Deviations: 1. touches amended on main: `effect-gen-emission.test.ts` and its `refused.ts` (they pinned `catchTagNamed` as refused; it is emitted now), `conversion-point-guard.test.ts` (its list of the callers of `conversion` names `effect.ts#parameterOf`, with the reason), `spec/README.md`, `011-effect-adapter.md` (after T-P6-301, which held it, merged). 2. A default and a pattern stay refused `TSL-E500`: the front end puts them in a block body, which no row emits (T-P6-343).
- Open: T-P6-342 (the value given to a row is at no flow site: a filled optional field, a channel of `succeed` / `fail`), T-P6-343 (a callback with a block body, a default, a pattern or a name).
- Next: every export of `input.ts` must have a row in `CASES` (the test checks it).

### 2026-12-26T15:43Z · wf190-rev-T-P6-258 · review → done
- Verdict: approved, merged at once under PROTOCOL §9.2. No finding.
- Diff: inside the touches on main (`check-plan.mjs --touches-diff T-P6-258` → exit 0), no tracker edited.
- Deviations judged: 1. `conversion-point-guard.test.ts` names `effect.ts#parameterOf` as a caller of `conversion`: accepted. The value handed over is no TSIR expression, so `emitExpr` cannot convert it, and the catalogue stays the only one. 2. A default and a pattern stay `TSL-E500` (T-P6-343): another cause, the body with statements. 3. A filled optional field is refused (T-P6-342): needed for soundness, since no check for an excess key stands behind it.
- Rebased onto ffeb83b91. One conflict, in the append-only Change History of `spec/README.md`: both entries kept, this one renumbered to revision 1.418. `check-registries`, `check-links`, `check-ccr` → exit 0. R4: no regenerated artifact changes.
- Acceptance: `npx vitest run packages/translate/test/effect-callback-parameter.test.ts` → exit 0, 2 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files; `gen-loop-examples.mjs --check` → exit 0.
- Mutations: 16 by hand on `parameterOf`, `callback` and the `catchTag` branch, 16 killed, 0 survivors: the refusal, the filled field, the rest parameter (5), `calling`, the fresh name, `_`, the binder's type, the landing in the 4 shapes, the variant `catchTag` hands on.
- Probes (thrown away): about 60 functions, with every emitted one accepted by Lean. The front end refuses what would see that the value has more keys or another identity (`JSON.stringify`, `Object.keys`, a spread that is not first, a landing at an optional field, `in`, `===`, `includes`), a list or a string at `{ length }`, and a list that is written later. A field that only a claim gives is refused, also through a rest parameter; a nested record, both nils, a bigint union, nested rows and names `p`, `p_1`, a shadowed `x` are emitted right.
- Pre-merge gate on the rebased tree: `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4563 passed (record a9904a25a3ab9ec8); the static steps of §9.2 rule 3 → exit 3 (their pass); 53-loop-examples, 71-census-freshness, 88-census-generality-fresh, 75-lake-corpus → exit 3 (pass); every source guard → exit 0, 267 passed; the named files of the wave → exit 0, 312 passed; `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0, digest unchanged; `scale-bound`, `pipeline`, `effect-oracle-drt` of cli → exit 0, 71 passed; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` → exit 0.
- main moved after the gate by plan commits only: nothing to run again.
- Tree: a6759216939a338d3db80059bb66eebed3605eb9 before this entry
- Baseline-only: no full check run, deferred to the sentinel (§9.2)
- Flakes: none
