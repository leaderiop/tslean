---
id: T-P0-68
title: "A property of a function value (`f.v`, a TypeScript expando assignment) is read by extracted code and the emitted Lean does not elaborate; a top-level write to it is not module state for T-P2-56"
phase: P0
lane: front
status: review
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

> **Status:** `review` · **Size:** S · **Lane:** front · **Priority:** normal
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
- [ ] `pnpm check` exits 0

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
