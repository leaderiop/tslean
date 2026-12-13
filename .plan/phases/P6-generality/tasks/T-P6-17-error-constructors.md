---
id: T-P6-17
title: "`new Error(msg)` / `new TypeError(msg)` (the ECMA-262 Error constructors) build a modelled error value, and a function that throws several of them has one thrown type"
phase: P6
lane: front
status: in-progress
owner: wf54-impl-T-P6-17
claimed_at: 2026-12-13T03:40:49Z
size: M
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/throws.ts"
  - "packages/tsir/src/builtins/es/misc.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/builtins-catalogue.test.ts"
  - "packages/front/src/diagnostics.ts"
  - "spec/README.md"
  - "packages/translate/src/**"
  - "packages/front/test/error-constructors.test.ts"
  - "packages/front/test/fixtures/error-constructors/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/translate/test/error-constructors.test.ts"
  - "packages/translate/test/fixtures/error-constructors/**"
  - "lean/TsLean/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/012-jsstring-semantics.md"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/census/qadi.json"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-007]
evidence: []
ccr: CCR-EL-305
---

# T-P6-17 — `new Error(msg)` / `new TypeError(msg)` build a modelled error value, and a function that throws several of them has one thrown type

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from the end-to-end measurement of generality library A: `TSL-E205` *new TypeError* / *new Error* on the path to `compareVersions` (census rank 27: 2 declarations, compare-versions 2).
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`throw new Error(msg)` and `throw new TypeError(msg)` (and the other NativeError constructors `RangeError`, `SyntaxError`, `ReferenceError`, `EvalError`, `URIError`, called with zero or one string argument) are extracted: the constructor call is a catalogue row whose value is a modelled error record (`name`, `message`), and a function that throws a `TypeError` on one path and an `Error` on another has a single thrown type, so it is not refused `TSL-E240`.

## Why

The registry admits only `new Map`/`new Set` (spec 008 row `TSL-E205`, whose own example is `new Error("boom")`). Throwing an `Error` is the commonest way a TypeScript function rejects bad input; a generality library that validates its arguments cannot extract without it.

Evidence (`pnpm -s ts-lean verify --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json …`, and `ts-lean extract --project … --json`):

- `compare-versions@497a7e0` `v:src/utils.ts#validateAndParse` (L11): `TSL-E205` Constructor call is outside the registry: new TypeError: no facade row models this call. It throws `new TypeError(…)` and `new Error(…)`; every caller (`compareVersions`, `satisfies`) is blocked by it.
- `compare-versions@497a7e0` `v:src/compare.ts#assertValidOperator` (L45): the same, `new TypeError` then `new Error`.
- Probe (a scratch copy under `.tmp/`, not committed): `(x: number) => { if (x < 0) throw new Error('neg'); return x }` → `TSL-E205` new Error. A function throwing two string values of different literal types (`throw 'bad'` and ``throw `bad ${x}` ``) is refused `TSL-E240` "throws 2 distinct types — v0 requires a single thrown type (monomorphized throw sums land with T-P2-06)", so a function throwing `TypeError` and `Error` would hit `TSL-E240` next if the two are distinct types.

## Read first

- `packages/front/src/lower/expr.ts` (the constructor registry, the `TSL-E205` site, "no facade row models this call")
- `packages/front/src/throws.ts` (the thrown-type summary and the `TSL-E240` site; its message still names T-P2-06, which is done)
- `packages/tsir/src/builtins/es/misc.ts` and `members.ts` (where a constructor row is declared; D-03 §3 lists every lib member)
- [ADR-EL-007](../../../../spec/decisions/007-jsresult-carrier.md) (the `JsResult` carrier of thrown values) and the VAL epic's thrown-value codecs (`.tasks/epics/VAL/`)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- catalogue rows and a TSIR/Lean value for the NativeError constructors with a string (or absent) message
- the thrown-type rule: the NativeError family is one thrown type (an error record whose `name` says which constructor), so `TypeError` + `Error` throws unify
- tests (extraction, Lean output, Node agreement of `e.name`/`e.message` read in a `catch`)
- the regenerated census

## Instructions

1. Choose the model in the handoff: one Lean structure `JsError { name : JsString, message : JsString }` (the prototype chain is not modelled: `instanceof TypeError` stays refused, located) or a sum per constructor. One structure makes `TypeError` + `Error` one thrown type without throw sums; justify the choice against `catch (e)` reads the corpus makes (`e.message`, `e.name`).
2. Add the constructor rows (`placement: "constructor"`) for `Error` and the six NativeErrors; `new X()` and `new X(s)` with `s: string` are modelled; an `options` argument (`cause`), a non-string argument (ToString of an object runs user code), and `Error(…)` called without `new` stay refused with a located, registered detail.
3. Thrown-type summary: the NativeError family maps to the one error type, so a function throwing several of them has a single thrown type. Do not change the rule for other distinct thrown types here.
4. Tests: `validateAndParse`-shaped and `assertValidOperator`-shaped fixtures (written in the test, not copied from the library) extract; a `try`/`catch` reading `e.message` agrees with Node.
5. Re-measure compare-versions end to end and list, in the handoff, the next refusal of `validateAndParse` and `assertValidOperator` (expected: `TSL-E208` regex, T-P6-07; `TSL-E313` `Array#shift`, T-P2-31).

## Acceptance criteria

- [ ] `throw new Error("…")` and `throw new TypeError(\`…${s}\`)` extract and translate — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [ ] a function throwing a `TypeError` and an `Error` has one thrown type (no `TSL-E240`) — same test
- [ ] Node agreement of the caught `name`/`message` — `pnpm vitest run packages/translate/test/<the new test>` → exit 0
- [ ] `v:src/utils.ts#validateAndParse` and `v:src/compare.ts#assertValidOperator` no longer carry `TSL-E205` — `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t17` (codes listed in the handoff)
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] if spec 008 changes (the `TSL-E205` row narrows): `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- `new Error(x)` with a non-string `x` runs ToString (user `toString` on an object): only a string (or absent) message is modelled.
- `instanceof` against the Error classes needs the prototype chain: keep it refused, do not answer it from `name`.
- The error value is a fresh object: `===` on two errors stays `TSL-E303`.

## Out of scope

- Classes that `extends Error` (T-P6-06)
- The `TSL-E240` rule for distinct non-Error thrown types (a literal-typed string and a template string are "2 distinct types" today; noticed in the probe, not on library A's path, not filed)
- `Error.captureStackTrace`, `stack`, `cause`

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/error-constructors.test.ts`, `packages/front/test/fixtures/error-constructors/**`, `packages/front/test/lower-expr.test.ts`, `packages/front/test/throws.test.ts`; `packages/translate/test/**` → `packages/translate/test/error-constructors.test.ts`, `packages/translate/test/fixtures/error-constructors/**`

### 2026-12-01 · orchestrator · touches amended
- §6.3: added `packages/tsir/test/fixtures/mutation-catalogue/**`. T-P2-63's catalogue golden pins every built-in row; a catalogue change regenerates it with `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts` (byte-stable).
