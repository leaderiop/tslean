---
id: T-P0-41
title: "E307 ignores opaque externals (and throwing library models) as throw sites: `b.n = 1; s.indexOf(x)` is accepted although the function summary says it throws"
phase: P0
lane: front
status: done
owner: omp-front-own
claimed_at: 2026-09-29T18:07Z
size: S
priority: critical-path
depends_on: [T-P0-39]
human_gate: null
touches:
  - "packages/front/src/ownership/params.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/test/fixtures/ownership-params/**"
  - ".plan/phases/P0-front-end/tasks/T-P0-50-throw-summary-function-values.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-41 — Throw sites of the R-ThrowPath rule: externals and library models

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-39 · **Blocks:** T-P3-08 (added to its `depends_on`)

## Goal

`throwAfterMutation` (`ownership/params.ts`) counts a `throw` statement and a `call` to a same-program throwing function. `refineThrowEffects` (`effects.ts`) also marks every function that calls an opaque `extCall` as `effects.throws: true` (externals are conservative throwers), but the E307 rule does not treat an `extCall` (or a registry `libCall` whose entry records `throws`, T-P0-18) after the first parameter mutation as a throw site. JS keeps the partial mutation when the external throws.

## Probe (verified 2026-09-29 by T-P0-39)

```ts
type Bag = { n: number }
export const extAfterMut = (b: Bag, s: string): number => { b.n = 1; return s.indexOf("x") }
// mutatesParams ["l:b"], effects.throws true, analyzeParamOwnership(owns b): no TSL-E307, backwardFns has it
```

## Deliverables

- decide (recommendation: an `x:es/` non-retaining pure read member of `String/Number/Math/JSON/Array/Map/Set` does not throw unless the registry entry says so; every other external is a throw site, exactly as `refineThrowEffects` assumes) and record the decision in the handoff log; reuse the retention table of `ownership/local.ts` (`externalRetainsArgs`) rather than a second list;
- E307 for an external/library throw site after the first mutation and, through T-P0-39's loop rule, anywhere in a loop that also mutates (position tables, both orders);
- negative controls: the same external BEFORE the first mutation, a pure ES read after it, a registry model without `throws`;
- `effects.ts` has `externThrows.set(id, external.throws !== null ? true : true)` (a tautology): fix or document it in the same change if the decision touches it.

### 2026-09-29T20:05Z · omp-front-own · todo → review
- Branch: `tsl/T-P0-41-external-throw-sites`, STACKED on `tsl/T-P0-40-mutates-params` (itself on T-P0-49; none merged yet; `main` merged in for the claim). `check-plan` overlap warnings are the stacking only.
- Decision (recorded as required): the recommendation, made sound. JavaScript loses a partial mutation only on a path JavaScript can take, so a throw site is a call that CAN THROW IN JAVASCRIPT after the first mutation; the model's conservative extern (every `extCall` is `JsResult` and `effects.throws: true`) adds paths JavaScript never takes, which carry no JavaScript mutation to lose. Throw sites (`params.ts` `isThrowingCall`): (1) a call to a same-program throwing function (by id; the summaries closed by a fixpoint in `analyzeParamOwnership` over the sites below, since the extraction-time summaries miss them, see T-P0-50); (2) a call through a function VALUE (`l:` callee: its body is unknown); (3) an `extCall` unless it is a member of a known non-retaining ES owner (`externalRetainsArgs`, the retention table of `ownership/local.ts`, reused as asked, now exported) that is not on `THROWING_READS`: the members of those owners whose ECMA-262 algorithm throws on well-typed operands under the realm assumptions (`String` `localeCompare` `match` `matchAll` `normalize` `repeat` `replaceAll` `search` `toLocale*Case`, `String.fromCodePoint`, `Number` `toExponential` `toFixed` `toPrecision` `toString` `toLocaleString`, `BigInt` `toString` `toLocaleString`, `BigInt.asIntN`/`asUintN`, `JSON.parse`/`stringify`, `Array` `reduce`/`reduceRight` without an initial value, `with`, `toLocaleString`, `Array.fromAsync`, the `Set` set methods (GetSetRecord of a user set-like), every constructor `new`), each with its section in the doc comment; a retaining member (every mutating member, `Object.assign`, …), a package export or a global is a throw site; (4) a `libCall` whose registry entry records `throws` (T-P0-18), or any `libCall` when no registry is passed (`ParamOwnershipOptions.registry`, new) or the model is unknown; (5) a non-throwing built-in handed a function VALUE that may throw (`xs.map(check)`; a lambda literal's own body is walked in place). A lambda body is a repeated region like a loop body (a callback runs per element; any function value may be called again). Allocation-size RangeErrors (`padStart(1e10)`, `concat`, `join`) are outside the model exactly as for `strConcat` and array literals, which no analysis treats as throw sites. `ownership-params.test.ts` checks against the TypeScript lib that EVERY member of every non-retaining owner is classified (throwing / not / retaining), so a new lib member fails until somebody reads its algorithm.
- `effects.ts` tautology `external.throws !== null ? true : true`: removed (the map was dead); every external stays throwing in `refineThrowEffects`, documented: `TsirExternal.throws` is the thrown TYPE a contract records, never "does not throw". Output identical.
- Probes (`$S/probe41`: the task probe plus `JSON.parse` / function-value / callback shapes): main, extraction: all refused at lowering (TSL-E314 ×3, TSL-E302 for the callback that writes a captured field). main, pass level: `extAfterMut` (the probe) no E307 (E301 only, exported); `fnValueAfterMut` no E307. Branch, extraction: unchanged. Branch, pass level: `extAfterMut` still accepted, BY DECISION (`String#indexOf` cannot throw on a string receiver and a string argument, §22.1.3.9); `fnValueAfterMut` → TSL-E307. With `//@ owns b` for both: `extAfterMut` in `backwardFns`, `fnValueAfterMut` TSL-E307. The new fixture `packages/front/test/fixtures/ownership-params/` (extracted, analyzed with the registry): `repeatAfterMut`, `fnValueAfterMut`, `callbackValueAfterMut` (`xs.map(check)`), `callbackRegion` (throw before the mutating callee inside a `map` callback) → TSL-E307; controls `extAfterMut`, `repeatBeforeMut`, `pureReadsAfterMut` (`trim`, `Math.max`, `indexOf`, `reduce` with an initial value), `safeCallbackAfterMut` → accepted.
- Tests (failing first): `ownership-params.test.ts` "throw sites: externals, library models, function values (T-P0-41)" (every `THROWING_READS` member after / before the mutation, every non-throwing member as a control, `reduce` arity, a mutating built-in, library models with / without registry `throws`, unknown model, no registry, calls through function values, function values handed to built-ins (throwing, unknown, non-throwing, lambda literals), a callee that calls through a function value (the fixpoint), the lambda-body region, every statement / expression position after the mutation, every statement position before it inside a loop, the extracted fixture) and "throw classification vs the TypeScript lib". Before (params.ts at HEAD, empty `THROWING_READS` stub so the file loads): 91 failed / 560 passed.
- Acceptance: `pnpm check` → exit 0 (vitest 3400 tests; load ≈ 18). `pnpm tsc -p packages/tsconfig.json` → 0. `node scripts/check-plan.mjs` → 211 tasks valid (3 warnings: stacking overlaps). `gen-tsir-goldens.mjs --check` twice → 48 byte-identical; `gen-corpus-lean.mjs --check` twice → 97 byte-identical.
- Deviations: `touches` gained `ownership/local.ts` (export `externalRetainsArgs`), `effects.ts` (the tautology, as the task allows), the new fixture, and the T-P0-50 task file. The listed negative control "a pure ES read after it" holds; the recommendation's owner list alone (`String/Number/Math/JSON/Array/Map/Set` reads) would have admitted `JSON.parse`, `toFixed`, `repeat`, `reduce` without init: those are refused via `THROWING_READS`.
- Open: T-P0-50 (new, todo): the extraction-time throw summaries (`effects.throws`, `TsirFunction.throws`) treat a call through a function value and a throwing function passed as a value to a library model as non-throwing (`fnValueAfterMut`, `callbackValueAfterMut` both `throws: false`). E307 is closed here by the pass's own fixpoint; the other consumers (the translator's `isPureBody` / error type, the TSL-E239 catch policy) must be probed there. Emission wraps every lambda in `JsResult ε` and binds every call monadically, so it is expected loud-or-correct; not added to T-P3-08's `depends_on` (the ownership pass no longer depends on it); T-P0-50 says to add it to the owning phase exit if its probes show a silent wrong meaning.
- Next: T-P0-42 (local.ts containers), stacked on this branch.

### 2026-09-29T21:15Z · omp-reviewer · review → done (with a reviewer amendment)
- Rebased onto `main` after the T-P0-40 merge.
- Failing first: `params.ts` at `main` (+ an empty `THROWING_READS` stub) → `ownership-params.test.ts` 91 failed / 560 passed, as claimed.
- Decision audit (non-retaining ES members are not throw sites) against ECMA-262, with the reviewer's probes (pass level, registry passed, `//@ owns b`, `b.n = 1` then the call): excluded BY THE FRONT-END (refused at lowering, so justified): `String(r)` / `Number(r)` / `Number(s)` / `BigInt(x)` / `Array(n)` / `structuredClone` (TSL-E213), BigInt `/` `%` `**` (TSL-E212: RangeError on `0n`), `<<` `>>>` / `Math.max(...xs)` (TSL-E214), `Object.fromEntries` (TSL-E115/E106), generator functions (TSL-E238); Symbols are not admitted. Justified as outside the model (engine allocation limit, not a spec-level throw, the same posture as `strConcat`): `padStart(Infinity)`, `concat` / `push` beyond 2^53 − 1. Justified by the argument types TS admits: `indexOf` / `includes` / `startsWith` (a RegExp argument, the only TypeError, is not assignable to `string`), `slice`, `at`, `split(",")`, `toLowerCase`, `String.fromCharCode`, `Object.keys` (non-null operand), `Map.groupBy` / `findLast` (callbacks walked), `flat`, `includes`. **Found and fixed (reviewer amendment, commit "reviewer amendment: element-stringifying Array members …")**: `join`, `toString` and `toSorted()` without a comparator run ToString on EVERY element (§23.1.3.18, §23.1.3.36, SortCompare §23.1.3.30.2), i.e. an object element's own `toString`; the front-end extracts a record whose `toString` field throws (`{ n: k, toString: () => { if (k > 0) { throw "boom" } return "custom" } }`), Node: `[r].join()`, `[r, r].toSorted()`, `[r].toString()`, `[[r]].join()` all throw "boom"; these were accepted after a mutation (silent at pass level). Now a throw site unless every element is (recursively) primitive (`ELEMENT_TO_STRING`, `stringifiesWithoutUserCode`): `xs.join(",")` on `number[]` stays accepted. And `Array.from` (array-like source: `new Array(len)`, RangeError "Invalid array length" for `{ length: 2 ** 32 }`, verified in Node) moved to `THROWING_READS`. Tests: 6 new position cases (record / nested / option-of-record / unknown receiver → E307; before the mutation, primitive / option / nested-array / tuple elements, `toSorted(compare)` → accepted) + `Array.from`; failing first with the amendment reverted: 8 failed (including the lib-classification test). The NON_THROWING controls lost `join` / `toSorted` / `toString` / `from` (now classified as throw sites, checked by the new cases: a strengthening).
- Language-level ToString (template literal / string `+` of a record) is admitted and not a throw site; LOUD today (the emitted Lean does not elaborate): filed **T-P0-51** (normal).
- T-P0-50 (function values in the extraction-time throw summaries): probed end to end (extract → translate → `lake env lean` → `#eval` vs Node), result recorded in T-P0-50: loud or correct today (a non-throwing summary is emitted generic in `ε`, which does not unify with a thrower's error type; when it elaborates, `.error` matches Node). Not a silent wrong meaning → stays normal, not added to T-P2-EXIT / T-P3-08. The catch consumer cannot be assessed until catch handlers elaborate: reviewer addendum to T-P0-36 (a handler with an assignment is emitted without `do`: parse error).
- Function values: `f()` through a parameter, `xs.map(check)`, `s.replace("a", f)`, a lambda body as a repeated region → E307 (probed); `setOf` (`new Set(xs)`, unknown `lib:es/Set#constructor` model) → E307 (conservative).
- Tests: `git diff main -- packages/front/test` removes one import line (widened) and, in the amendment, four NON_THROWING control names reclassified as above; no T-P0-33/38/39/47 test changed.
- Gates (branch with the amendment): `pnpm check` → exit 0 (151 s, vitest 3401 passed; load 4–5); `pnpm tsc -p packages/tsconfig.json` → 0; `check-plan` → valid; `gen-tsir-goldens --check` ×2 → 48 byte-identical; `gen-corpus-lean --check` ×2 → 97 byte-identical; census → 90 functions, 0 violations, 0 backward.
- Decision: approved with the amendment, merged fast-forward. Follow-ups: T-P0-51 (new, normal); T-P0-50 result recorded; T-P0-36 addendum. Ids checked free on `main`, every `tsl/*` branch and worktree.
