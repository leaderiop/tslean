---
id: T-P6-17
title: "`new Error(msg)` / `new TypeError(msg)` (the ECMA-262 Error constructors) build a modelled error value, and a function that throws several of them has one thrown type"
phase: P6
lane: front
status: done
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

- [x] `throw new Error("…")` and `throw new TypeError(\`…${s}\`)` extract and translate — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [x] a function throwing a `TypeError` and an `Error` has one thrown type (no `TSL-E240`) — same test
- [x] Node agreement of the caught `name`/`message` — `pnpm vitest run packages/translate/test/<the new test>` → exit 0
- [x] `v:src/utils.ts#validateAndParse` and `v:src/compare.ts#assertValidOperator` no longer carry `TSL-E205` — `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t17` (codes listed in the handoff)
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [x] if spec 008 changes (the `TSL-E205` row narrows): `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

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

### 2026-12-13T05:45Z · wf54-impl-T-P6-17 · in-progress → review
- Model (Instruction 1): ONE error record for the whole family, `TsLean.JsError { name : JsString, message : JsString }` (`lean/TsLean/Value.lean`), not a sum per constructor. TSIR type: the single `ERROR_VALUE_TYPE = { k: "opaque", origin: { k: "lib", name: "es/Error" } }` (`packages/tsir/src/builtins/forms.ts`), the type every `new X(m)` of the family is lowered at, whatever TypeScript names it (the lib's `Error` interface maps to a record with `cause: unknown`, refused TSL-E101, and `TypeError` vs `Error` would be two types). Because it is one type, a function throwing a `TypeError` and an `Error` dedupes to one thrown type with no throw sum and no change to the TSL-E240 rule. The translator carries the opaque type as `TsLean.TslValue`, so the value is the record's `tsl-value/0` view `.recV [("name", .str n), ("message", .str m)]` (`JsError.construct` / `constructEmpty`), and it travels under the existing opaque error carrier (no new carrier, no codec change, `codec.form` = raw). Against the corpus's catch reads: the generality corpus has no `catch (e)` reading `e.message`/`e.name` (only binding-free catches: zod `types.ts:821`, tempo `parse.ts:70`); a catch binding is refused today in `unknown-uses.ts` ("a caught value is `unknown`", outside touches), so the record's `name` and `message` are observed where the function throws, which is what the Node-agreement test compares (Node's `catch (e)` → `{ name: e.name, message: e.message }` vs the Lean thrown record). A later typed catch binding reads both fields straight off the one record. `instanceof` stays refused (TSL-E213, the prototype chain is not modelled); `===` on two errors stays TSL-E303.
- Did: the form `Error.new` (0-2 args: none or one string message; an `options` argument, a non-string message, a receiver and a result that is not the error type are refused with their reason) and constructor rows for `Error` + the six NativeErrors in `es/misc.ts` (lib members `name message cause stack` and `Error.isError` listed, conservative row facts); the front lowers `new X(m)` of the family to `libCall { model: lib:es/<X>#constructor, form: Error.new, type: ERROR_VALUE_TYPE }`, and refuses a member read of the error value (`new Error(m).message`, `e["name"]`) TSL-E214, located (the translator would otherwise project a field off a `TslValue`); the facade row `Error.new` names the constructor from the call's model (`FacadeCall.model`, new optional field); `throws.ts` documents the rule (the family is one type; a built-in's own `es/SyntaxError` from `JSON.parse` stays its own type, since its message is the engine's) and the TSL-E240 message now names each distinct thrown type instead of promising throw sums from T-P2-06; E205/E240 hints in `diagnostics.ts`; spec 008 rows E205/E214/E240 and spec 012 §6 (the `Error.new` FormId, check-step 83); CCR-EL-305 in spec/README.md, spec 008 rev 1.75, spec 012 rev 1.7.
- Other flows of the error value, probed: `const e = new Error(..)` is refused by the mapper (TSL-E101, the lib `Error` type); `return new Error()` at an `unknown` result, passing it as an `unknown` argument, `const e: unknown = new Error()`, `[new Error()]` are refused by the translator TSL-E512 (located: "an opaque type has no conversion"); `` `${new Error()}` `` is TSL-E219; `throw c ? new TypeError(a) : new Error(b)` translates; `Error(..)` without `new` stays TSL-E213; `AggregateError` stays TSL-E205 ("no facade row models this call").
- Touches amended (§6.3; no claimed/in-progress/review task touches any of them, checked against main at 73abbcefa): `packages/tsir/src/builtins/forms.ts` (the form id and its `accepts`: a constructor row needs a form, and `FormId` is a closed union there), `packages/tsir/test/builtins-catalogue.test.ts` (its fail-closed constructor judgement table must name the seven new constructor owners), `packages/front/src/diagnostics.ts` (the E205/E240 hints were stale), `spec/README.md` (the CCR register entry), `spec/components/012-jsstring-semantics.md` (check-step 83 requires every FormId to be named in a semantics spec), `.reports/tsl/census/qadi.json` (check-step 71: qadi's `makeDecisionLog` moved TSL-E205 → TSL-E401 because of this change; regenerated twice, byte-identical). `vitest.config.ts`: a `SPAWNING_TESTS` entry only (the translate test runs Lean), inside touches by the §8 rule.
- Acceptance:
  - `npx vitest run packages/front/test/error-constructors.test.ts` → exit 0, 14 passed (`validateShape`/`assertShape` extract with throws = ERROR_VALUE_TYPE and one TypeError + one Error libCall each; `family` = all seven constructors one type; refusals located: withOptions E205, maybeMessage E205, withoutNew E213, aggregate E205, readMessage/readName E214, isTypeError E213, sameError E303, stringAndError E240, errorAndExternal E240)
  - one thrown type (no TSL-E240) → same test; the only E240s in the fixture are `stringAndError` (a string beside an error) and `errorAndExternal` (an error beside an opaque `join`)
  - `npx vitest run packages/translate/test/error-constructors.test.ts` → exit 0, 3 passed: 20 Node runs (14 throws) agree in real Lean on the caught `{ name, message }` and returned values; every declaration emitted; the facade row refuses an unnamed or non-family model
  - `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t17` → `v:src/utils.ts#validateAndParse` refused TSL-E305 (the `String#match` parameter type `{ [Symbol.match]… }`, i.e. the regex path: TSL-E208 for the `semver` regex itself is the constant's, T-P6-07); `v:src/compare.ts#assertValidOperator` refused TSL-E240 "throws 2 distinct types (an error built by `new Error(...)` or a NativeError; an unknown value (an opaque external call may throw anything))": the external is `allowedOperators.indexOf(op)` / `.join('|')` on `Object.keys(...)` (no `Array.indexOf` form for strings, no `join` form). Neither carries TSL-E205. (`compareVersions` is TSL-E313, T-P2-31's `Array#shift` path, unchanged.)
  - census: `node scripts/tsl-census.mjs --corpus generality` then `--check` → exit 0. TSL-C3 10.11 % (53/524) → 10.50 % (55/524). Per library: std-semver 23/89 = 25.84 % → 25/89 = 28.09 % (`_shared.ts#compareNumber` and `#parseNumber` now end to end); tempo and zod unchanged. Groups: `TSL-E205 new TypeError` 2 (std-semver 2) → 0; `TSL-E205 new Error` 1 (std-semver 1) → 0; `TSL-E305 the parameter type { [Symbol.match](string` 4 (std-semver 2, tempo 2) → 5 (std-semver 3, tempo 2): `semver/parse.ts#parse` moved there. No other group moved (ranks below 21 shift by one). Controls unchanged in counts (compare-versions 2/21 extracted; luxon refused at the project).
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (CCR-EL-305 reserved at claim, 73abbcefa)
  - `pnpm check` → deferred to §9 step 5 (§7 amended: no exception (a)/(b): no `scripts/**`, `package.json`, lockfile, `lakefile.toml`, `lean-toolchain`, `schema.ts`; `vitest.config.ts` is a SPAWNING_TESTS membership change only)
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; check-step 88 → passed
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 684 tasks valid (2 stale-tracker warnings, by design on a branch); `node scripts/check-lean-axioms.mjs TsLean` → clean; `node scripts/check-builtin-ids.mjs` → ok; `npx vitest run tests/vitest-projects.test.ts` → passed; catalogue golden regenerated with `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts`, then passes without it.
- Pre-review gate (§7): `npx vitest run packages/tsir` → 31 files, 1972 passed; `npx vitest run packages/front` → 133 files, 1 failure (`lower-expr.test.ts` used `new Error("boom")` as the unregistered `new`: now asserts the `Error.new` libCall, and `new Date(0)` as the TSL-E205 case) → re-run of lower-expr + throws + error-constructors: 596 passed; `npx vitest run packages/translate` → 174 files, 3183 passed. Check-steps, one per command with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step`: 71-census-freshness (failed first: qadi.json stale, regenerated, then passed), 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 88-census-generality-fresh, 83-builtin-ids (failed first: the FormId unnamed in a spec, fixed in spec 012 §6, then passed), 70-front-hygiene, 11-dod-table, 50-lake-tslean, 51-lake-tslean-tests, 52-lake-tslean-examples → all passed. No TSIR golden, Lean corpus or digest changed (no corpus program constructs an error).
- Implementer mutations (mutation → killing test):
  - forms `Error.new`: receiver guard removed → front error-constructors "the form judges the call"; result-type guard removed → same; options guard (`> 1` → `> 2`) → withOptions + form test; string-message guard removed → maybeMessage + form test; `URIError` left out of `NATIVE_ERROR_CONSTRUCTORS` → "every NativeError constructor…"; `isErrorValueType` ignoring the origin name → front `unknown-inspection.test.ts` (getByPath/getByPathAt: an `unknown` member read refused)
  - misc rows without `forms: ["Error.new"]` → validateShape/assertShape + family tests
  - expr: fixed type replaced by the checker type → validateShape/family tests (TSL-E101); error libCall branch removed → same; member-read refusal removed → readMessage/readName tests
  - facade: owner check removed → translate "the facade row names the constructor…"; no-message branch inverted → translate emission + Lean agreement tests
  - throws `thrownTypeText`: each branch (error record, unknown, built-in's own, literal, ref) removed → throws.test "TSL-E240 names each distinct thrown type"
  - Lean: `toValue` fields swapped → translate Lean agreement test; `constructEmpty` message `""` → `"x"` → same
  - all 19 killed, no survivor
- Filed (plan commit 3a7c37b2f on main, under the lock): T-P6-43, the DRT compares a Node-thrown `Error` with the Lean error record. Today `classify` (`packages/drt/src/compare.ts`) buckets every Node `Error` throw as a divergence ("the model has no Error value"), so a DRT run over a function this task now translates reports a spurious `error/throw` divergence; no `pnpm check` gate runs the DRT on such a function (no corpus program constructs an error).
- Open: reading a caught error (`catch (e) { (e as Error).message }`) stays refused by `unknown-uses.ts` ("a caught value is `unknown`"), outside this task; not filed (no corpus use). Next refusals: `validateAndParse` TSL-E305 (`String#match`, the regex path, T-P6-07); `assertValidOperator` TSL-E240 (the error beside an opaque `indexOf`/`join` on a `string[]`); std-semver `parse.ts#parse` TSL-E305 (the same `match`).


### 2026-12-13T06:05Z · wf54-rev-T-P6-17 · review (reviewer, approved (train))
- §9 step 1: diff read against Goal, Deliverables, Instructions, Pitfalls and Out of scope. One record type (`TsLean.JsError`, TSIR `ERROR_VALUE_TYPE` opaque `es/Error`) for the family; no collision with built-in thrown errors (`BuiltinError` = `TypeError | RangeError | SyntaxError`, never `Error`, so a form's own `es/SyntaxError` stays distinct: probed, `throw new Error(s)` + `JSON.parse(s)` → TSL-E240 naming both). `instanceof` TSL-E213, `===` TSL-E303, options/non-string TSL-E205, `Error()` without `new` TSL-E213 confirmed by the fixture. Tracker diff on the branch: empty. Files outside touches: none (`vitest.config.ts` is a SPAWNING_TESTS membership line only, §8). Deviations judged: the touches amendments are each needed (forms.ts FormId union, catalogue judgement table, stale hints, CCR register, check-step 83, check-step 71 qadi) and check-plan reports no V9/V10 conflict; Node agreement through the thrown record instead of an in-program `catch (e)` read is accepted (a catch binding is refused in `unknown-uses.ts`, outside touches; Node's side does read `e.name`/`e.message` in a `catch`); the TSL-E240 message change and the TSL-E214 member-read refusal are both fail-closed. Instruction 5's expected next refusals differ (E305/E240, not E208/E313); reproduced, recorded below. T-P6-43 (the DRT's spurious divergence on a Node-thrown Error) is filed on main (3a7c37b2f).
- §9 step 2, acceptance (re-run on the branch, then on the rebased tree):
  - `npx vitest run packages/front/test/error-constructors.test.ts packages/translate/test/error-constructors.test.ts packages/front/test/throws.test.ts packages/front/test/lower-expr.test.ts packages/tsir/test/builtins-catalogue.test.ts packages/tsir/test/mutation-catalogue.test.ts` → 6 files, 630 passed (real-Lean Node agreement included)
  - `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t17` → manifest: `validateAndParse` codes [TSL-E305], `assertValidOperator` codes [TSL-E240]; neither TSL-E205 (exit 1 = refusals present, as on main)
  - `node scripts/tsl-census.mjs --corpus generality` → output byte-identical to the committed files; `--check` → exit 0. TSL-C3 10.11 % (53/524) → 10.50 % (55/524), std-semver 23/89 → 25/89; E205 `new TypeError` (2) and `new Error` (1) groups gone; E305 `Symbol.match` 4 → 5. Matches the implementer's report.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (301 registered, 301 cited)
  - `pnpm check` → not run by the reviewer: merge train (§9.1), ticked by the train's full gate
- §9 step 3, independent probes (mutation → result):
  - facade `name` always `"Error"` → killed (translate error-constructors: emission + Lean agreement)
  - facade owner check reduced to `owner === undefined` → killed (facade row test)
  - facade `construct` args `[message, message]` → killed (Lean `#guard` failure in the agreement test)
  - expr.ts: per-constructor type `es/<Owner>` in place of `ERROR_VALUE_TYPE` → killed (front: one thrown type, family)
  - expr.ts: member-read refusal removed from element access → killed (readName)
  - forms.ts: string-message guard disabled → killed (maybeMessage, form test)
  - forms.ts: `AggregateError` added to `NATIVE_ERROR_CONSTRUCTORS` → killed (aggregate, catalogue constructor judgement)
  - throws.ts: error-record branch of `thrownTypeText` removed → killed (throws.test, stringAndError/errorAndExternal)
  - Lean `construct` with `message := name` → killed (by the `construct_eq` rfl theorem at build; the Lean guard path is covered by the facade-args mutation above)
  - 9 run, 0 survivors.
  - Throwaway probes at the front/translate interface (`.tmp/probe`, not committed): `new Error(s).toString()` → an opaque external `x:es/Object#prototype.toString` (fail-closed); `String(e)` E219; `JSON.stringify(e)` E305; `[e]`, `{ e }`, `Object.freeze(e)` E101; `==` E200; `typeof`/truthiness/`&&` translator E500; `void` E203; `new globalThis.Error` and `new (c ? Error : TypeError)` E205; `new Error(s, undefined)` E205; `e?.message` E214; `Object.is` E207; a module-local `class RangeError` is not the lib row (E205); a literal-union message translates; `try { throw new Error(s) } catch { throw new TypeError("x") }` translates. Pre-existing, not this task's: `new Error` with no parentheses is TSL-E241 ("view.arguments is not iterable"), exactly as `new Map<..>` without parentheses on main (fail-closed lowering crash, not filed here).
- §9 step 4, cheap gates (rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 685 tasks valid (2 stale-tracker warnings, by design on a branch); `node scripts/check-lean-axioms.mjs TsLean` → clean; `node scripts/check-builtin-ids.mjs` → ok.
- §9 step 5, pre-merge gate on the tree rebased onto main 3a7c37b2f (then re-rebased onto dc32dbfd9, a plan-only claim commit touching T-P2-144's task file and `.plan/TRACKER.md`, nothing this task reads; check-plan re-run → 685 valid): `npx vitest run packages/tsir tests/vitest-projects.test.ts` → 32 files, 1979 passed; `npx vitest run packages/front` → 133 files, 8148 passed; `npx vitest run packages/translate` → 174 files, 3183 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one per command, for 50-lake-tslean, 51-lake-tslean-tests, 52-lake-tslean-examples, 70-front-hygiene, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 83-builtin-ids, 88-census-generality-fresh → each "all steps passed". Load during the gate 6-15.
- R4: the only listed regenerated artifact is `.reports/tsl/census/generality/**`; regenerated after the rebase, byte-identical, no commit needed. No TSIR golden, Lean corpus or digest is listed or changed (steps 72, 74, 77 pass).
- baseline-only: n/a (no full gate run by the reviewer; the train runs it).
- Note for the orchestrator (not a bounce): reading a caught error (`catch (e) { (e as Error).message }`) stays refused in `unknown-uses.ts`; the implementer did not file it (no corpus use). Consider filing it when a corpus program needs it.
- Verdict: approved (train)
train: ready

### 2026-12-13T07:40Z · wf54-train-8 · review → done (merge train, PROTOCOL §9.1)
- Train wf54-train-8 carried T-P6-17 alone. The stack is the branch head 9465f635b, already based on main dc32dbfd9, so no rebase was needed.
- R4: `node scripts/tsl-census.mjs --corpus generality` re-run on the stack → byte-identical, nothing to commit. No TSIR golden, Lean corpus or digest is listed.
- full gate: train wf54-train-8, `pnpm check` exit 0 ("run-check: all steps passed"; vitest 483 files, 15992 passed, 3 failed = the 3 KNOWN-FAILURE evaluate-decision.differential tests, baseline-only). Load 7-34 during the gate. Main did not move during the gate.
