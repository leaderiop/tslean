---
id: T-P6-262
title: "A module function that a type predicate claims gives another result is called with its result unchecked, and Lean rejects the module"
phase: P6
lane: translate
status: claimed
owner: obj-O1
claimed_at: 2026-12-27T02:50Z
size: S
priority: normal
depends_on: [T-P6-232, T-P6-259, T-P6-360, T-P6-372, T-P6-388]
human_gate: null
touches:
  - "fixtures/README.md"
  - "packages/front/src/types/map-type.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/expr/claims.ts"
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/expr/var.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/void-values.ts"
  - "packages/translate/test/claimed-module-function.test.ts"
  - "packages/translate/test/claimed-rest-parameter.test.ts"
  - "packages/translate/test/constant-false-tag-cast.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/fixtures/callee-option-unwrap/input.ts"
  - "packages/translate/test/fixtures/claimed-module-function/**"
  - "packages/translate/test/fixtures/claimed-rest-parameter/**"
  - "packages/translate/test/fixtures/constant-false-tag-cast/dropped.ts"
  - "packages/translate/test/fixtures/false-theorems/src/controls.ts"
  - "packages/translate/test/fixtures/false-theorems/theorems.ts"
  - "packages/translate/test/fixtures/false-theorems/tsconfig.json"
  - "packages/translate/test/fixtures/omitted-undefined-argument/**"
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "packages/translate/test/fixtures/unsound-programs/src/m01.ts"
  - "packages/translate/test/fixtures/void-element-reads/**"
  - "packages/translate/test/mutation-expr-s02.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/mutation-expr-s08.test.ts"
  - "packages/translate/test/mutation-expr-s09.test.ts"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/support/conversion-rows.ts"
  - "packages/translate/test/fixtures/mutation-model-run/harness.ts"
  - "packages/translate/test/omitted-undefined-argument.test.ts"
  - "packages/translate/test/recorded/0bc0840e06f5c7b7a8fc286b336524b3043201c6bf2e6c20e131b578679030c6.json.gz"
  - "packages/translate/test/recorded/0edb9b9195afd87aab2fe5f6d833858290b8ad5f6951e91a6229ac3012b70ac5.json.gz"
  - "packages/translate/test/recorded/1eff123e29f4f496b028cf5398b8d5bbb41d7d254f8915970dcf77c52d878d4f.json.gz"
  - "packages/translate/test/recorded/2356e73349ff0f0c1df791937582e81aca77e5d70bf6152110bd6774967a7c88.json.gz"
  - "packages/translate/test/recorded/32e185fc7661d911372a94d13042b40710d466fa701f81f0324c220b1f605e79.json.gz"
  - "packages/translate/test/recorded/3b48e2e5106c93e919f3482826e4ffa5330a2d4d942209b49a3163bbe127ea3d.json.gz"
  - "packages/translate/test/recorded/3e7f7cf14db8026a48139298e1dcc526990220221fecf923edce6ad2ab96bee4.json.gz"
  - "packages/translate/test/recorded/41a0956ee75cd6974d0be20fe66dd4578fe3f6f040773c94918ff515a7770a17.json.gz"
  - "packages/translate/test/recorded/44823b7bb93c99031cf94ba8c2cb059401cbd207b2c46dd5e71f1236c96bbb48.json.gz"
  - "packages/translate/test/recorded/6b1a60b981cc20587331f7887ab547484bbfd95b345e205cea6794a2dc6465b3.json.gz"
  - "packages/translate/test/recorded/a3272fe8c401b5f989895cca90fd66c8238d25e29272b7cce9dd17b79a810217.json.gz"
  - "packages/translate/test/recorded/acd398e09ec67c4fa839b63753a9863d2b8765bfeb6ce515f6ded41b59f007ed.json.gz"
  - "packages/translate/test/recorded/adb19a93427649eeb86fe2e68c8877e76bb8932103ef7492e39b13eeaca0892b.json.gz"
  - "packages/translate/test/recorded/b498f01fa8e1aa96f546b763ec0b8ea5bc2648a05958e9000687613477b95085.json.gz"
  - "packages/translate/test/recorded/f12ab02a51b4f4d9f78e6dde419421e415656b3f1da041f9d7c8bb41b27cb442.json.gz"
  - "packages/translate/test/recorded/fc46406867bb0b65682e02125a043cab8a05f2076abcbca83ea6b5af8c97ee27.json.gz"
  - "packages/translate/test/recorded/fde833aa0310cd972f89adc1861b9f2e7de75ee9e837693b71349fad531d49b6.json.gz"
  - "packages/translate/test/recorded/fe2a937b6f2b7555bec637d224b11ff4bbccc0ad91efadc03d7cd4f9086f9931.json.gz"
  - "packages/translate/test/recorded/ff746b5786bc4f5de6aeadf252e9fd0b15a10fbdbfb70aee4ac4a6ebbe22424a.json.gz"
  - "packages/translate/test/recorded/c25cdef63fd2c142dd5d4e17049208c6a95db048250c069b2cb147ce0fa8afa9.json.gz"
  - "packages/translate/test/recorded/requests/translate/claimed-module-function.json"
  - "packages/translate/test/void-discards-option-void.test.ts"
  - "packages/translate/test/void-element-reads.test.ts"
  - "spec/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "tests/import-layers-translate.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2, TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-435
---

# T-P6-262 — the claimed result of a module function

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf182-rev-T-P6-232, from its review probes. Loud (the module does not elaborate), never a wrong value seen.

## Goal
The result a type predicate claims of a function is checked where it is called, whether the function is a local, a constant that holds one, or a module function (a constant whose initialiser is the arrow itself).

## Why
```ts
const numOf = (n: number): number | undefined => (n === 1 ? undefined : n)
const makesNum = (f: (n: number) => number | undefined): f is (n: number) => number => true
export function b(n: number): number { return makesNum(numOf) ? numOf(n) + 1 : 0 }
```

`b` is emitted as `let numOf_7 ← numOf n; TsLean.JsNum.add numOf_7 …`, and Lean rejects it: `numOf_7` is an `Option`. The same for a function that gives a record and is claimed to give a variant (`tagR(ofQ(1))`), and for the module constants that call either. `expr.ts#claimedResult` reads the declared type of the callee from `localType`, which knows the locals and the constants, not the functions of the program. A local or a constant (`const held: (n: number) => … = numOf`) is checked.

Added 2026-12-26 by wf185-impl-T-P6-255, also loud: a constant whose initialiser takes fewer parameters than its type says. With `const f: (xs: readonly unknown[]) => number = () => 3`, `takes(f)` is emitted as `takes f`, and Lean rejects the module, as `f` is a value and no function there. `mutation-expr-s02.test.ts` ("is not a thunk when the read's own function type takes a parameter") pins that text. The call `f([1])` is rejected in the same way.

## Read first
- `packages/translate/src/expr.ts`: `claimedResult`, `checksResult`, `localType`, `calleeParams`, the `call` case
- `packages/translate/src/model-run.ts`: `Run.callExpr`, which judges the result by `checksResult`, so it follows the fix
- `packages/translate/test/constant-false-tag-cast.test.ts`: `heldQ`, `resultClaim`

## Instructions
1. Red first: the function above in a function, in a constant and in a callback; a nil, a kind, a record that is claimed a variant, a list; a function of another module; a true claim beside each false one.
2. Take the declared result of the callee from its declaration, whatever kind of callee it is. A generic function's result is the instantiated one: a call whose type only instantiates it is not claimed.
3. Also probe the claimed parameters of a module function.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/claimed-module-function.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A claimed function passed on or named again, which is refused (`TSL-E500`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, `expr/claims.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T02:50Z · obj-O1 · claimed (slice of O1)
- The slice is this task and the `void` half of T-P6-303: a value of type `void` may be any value, and the model took it for `undefined` (`log(n) === undefined` is proved for a `log` that gives `n + 1`). The other half of T-P6-303 (`xs.map(g)` ignores the index) stays there.
- `depends_on` += T-P6-372 (merged: the layers of the translator), T-P6-388 (it rewrites `Holder.#heldRecord` of `held-types.ts`, where this task adds one line; this task goes to review after it).
- Shared: `held-types.ts` with T-P6-388 (here `passedTo`, `isVariant`, `#declared`, the cases `call` and `var`, and that line), `expr/type-relations.ts` with T-P6-388 and T-P6-279 (here `moduleFunction`, before `claimedFunction`), `convert.ts` with T-P6-279 and T-P6-398 (here the first lines of `plan`), `types/map-type.ts` with T-P6-279 and T-P6-349 (here the nil case of `mapUnion`), and the append-only tables.
