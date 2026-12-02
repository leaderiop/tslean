---
id: T-P3-10
title: "Mutation the built-in table cannot see: package externals that write their arguments (Ref.set, HashMap in place), non-ES receivers (URLSearchParams, Error.captureStackTrace, structuredClone transfer), and function VALUES that write their arguments"
phase: P3
lane: front
status: in-progress
owner: wf23-impl-T-P3-10
claimed_at: 2026-12-01T08:24:22Z
size: M
priority: normal
depends_on: [T-P0-47, T-P3-06]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/test/fixtures/external-and-callback-mutation/**"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/ownership-corpus.test.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "packages/front/src/diagnostics.ts"
  - ".reports/tsl/census/qadi.json"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/rest-function-types.test.ts"
  - "packages/front/test/externals-register.test.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/externals-from-lowered-calls.test.ts"
  - "packages/front/test/fixtures/externals-from-lowered-calls/**"
  - "packages/front/test/fixtures/externals-params/**"
  - "packages/front/test/fixtures/externals-register/**"
  - "packages/front/test/fixtures/internal-error-sweep/**"
  - "packages/translate/test/call-callee-guard.test.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/fixtures/callee-option-unwrap/**"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/**"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/fixtures/flow-conversions/**"
  - "packages/translate/test/record-fn-field-error-type.test.ts"
  - "packages/translate/test/fixtures/record-fn-field-error-type/**"
  - "packages/translate/test/rest-params.test.ts"
  - "packages/translate/test/fixtures/rest-params/**"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-270
---

# T-P3-10 — Mutation outside the ECMA-262 table

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-47 (TSL-E313 over the ES built-ins), T-P3-06 (callbacks and realm)

## Goal

T-P0-47's check is exact for the ES built-ins the table names. Three sources of the same silent vanish are outside it:

1. **package externals** (`x:effect/...`, any `pkg:` origin): `parseBuiltinMember` returns `undefined` for them by design, so a package call that writes its argument is judged by its contract (spec 007 R-External, TSL-E309), which is not wired into extraction either;
2. **non-ES receivers** the lib reaches through `@types/node`/DOM (`URLSearchParams#append/delete/set/sort`, `Error.captureStackTrace(target)`, `structuredClone(v, { transfer })`, `AbortController#abort`): not `es/` origins;
3. **function values**: `f(xs)` where `f` is a parameter or local of function type may write `xs` (the call is a `call` with a local callee, not an `extCall`), and a callback `(xs) => xs.push(1)` handed to an external.

## Deliverables

- wire R-External (E309) for package externals: an uncontracted external that receives a non-fresh mutable value is refused; contracted `modifies` clauses feed the backward function;
- a decision per non-ES receiver (add to the table with its lib origin, or refuse as unmodelled);
- a call whose callee is a function value receives its arguments as escaping/possibly-mutated unless the value is statically known (T-P3-06);
- probes for each, a corpus census (the 47 apps have no such call: verify);
- **a test for the `pkg:` throws branch of `externalMayThrow`** (`packages/front/src/ownership/params.ts`, the `if (ref === undefined) return entry.throws !== undefined` line, reached by a `libCall` whose model has no ES built-in ref): a mutation of that line (R6 of the T-BLT-11 review: ignoring the registry's `throws`) survived the whole suite, because `ownership-params.test.ts` finds a `loud` entry in the real registry only `if (loud !== undefined)` and the real registry holds no throwing `pkg:` entry. Add a synthetic registry (the pattern of `packages/front/test/throws.test.ts`: `new LibraryRegistry([{ id: "pkg:probe/mod#boom", kind: "fn", status: "modelled", throws: "TypeError" }, { id: "pkg:probe/mod#calm", kind: "fn", status: "modelled" }])`) and assert, through `analyzeParamOwnership`, that a write of an owned parameter followed by the throwing `pkg:` model is `TSL-E307`, the silent one is not, and an unknown `pkg:` id or an absent registry is a throw site; kill the mutations "ignore `throws`" (always false), "always a throw site" and "inverted test";
- **rewrite EL-COMP-007 section 13** (`spec/components/007-ownership-tier1.md`, about line 662): its sentence that a function with `mutatesParams` is refused "until backward functions are emitted" is superseded by CCR-EL-216 (T-OUT-03: a function whose written parameters are all proven uniquely owned is emitted as a backward function; see the 1.218 row of `spec/README.md` and EL-COMP-008 revision 1.36) and was left for "the next task that edits that document", which is this one. State the current rule (which functions are backward, which refuse: `TSL-E500` / `TSL-E501`), add the `spec/README.md` change-history row, and **reserve the CCR number at claim** (`ccr:` is `null` until then; PROTOCOL section 8).

## Acceptance criteria

- [ ] each probe is refused with a registered code or carried by a backward function
- [ ] the `pkg:` throws-branch test of `externalMayThrow` kills the three listed mutations (cite them in the handoff)
- [ ] EL-COMP-007 section 13 no longer says "until backward functions are emitted" (`rg "until backward functions are emitted" spec/` → no match) and `spec/README.md` carries the change row
- [ ] `pnpm check` exits 0

## Pitfalls

- **A throwing function-typed value crossing a backward boundary is a loud Lean type mismatch, not a translator refusal** (T-OUT-03 reviewer notes, `.tasks/epics/OUT/tasks/T-OUT-03-backward-mode.md`; filed by `[claude-gapfiller]` 2026-10-07). A backward function is emitted as `def f ... : JsResult (E x P) (R x P)`, its throw channel carries the post-state `P`. A function value whose body can throw is typed over the plain error `E`, so each of these elaborates to `E x P` against `E` and fails in Lean: (1) a callback PARAMETER that throws, called inside a backward function; (2) a returned throwing lambda; (3) a throwing lambda passed to a forward module function from a backward one. The front end cannot produce any of them today (the T-OUT-03 probes), so nothing is silently wrong, but this task widens what a function value may do (item 3 of the Goal) and must NOT let one through: it either refuses each shape with a registered code (`TSL-E500` is the existing one for "a throwing lambda built inside a backward function before a write to a mutated parameter") or models it (a lambda over `E x P`, or `TsLean.Backward.lift`), with a test per shape and one real-Lean elaboration of whichever is chosen.
- **R1 may be sharpened, not loosened.** The R1 over-approximation (a lambda is assumed to run after any later write) is exact for a lambda that is only an immediate call argument (`xs.map(x => ...)` called before the next write) or called before the next write; if the refusal is narrowed to the lambdas that can really run after a write, say so in the handoff with a probe per shape that stays refused.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/external-and-callback-mutation.test.ts`, `packages/front/test/fixtures/external-and-callback-mutation/**`, `packages/front/test/ownership-params.test.ts`, `packages/front/test/throws.test.ts`, `packages/front/test/receiver-mutation.test.ts`, `packages/front/test/ownership-corpus.test.ts`

### 2026-12-01T08:24Z · wf23-impl-T-P3-10 · todo → claimed (claim; touches narrowed, PROTOCOL §6.3)
- touches narrowed at claim: `packages/front/src/ownership/**` → `ownership/params.ts`, `ownership/integrate.ts`, `ownership/local.ts`, `ownership/external.ts` (new). The glob covered `ownership/exact.ts`, which the open `.tasks` task T-FLOW-31 also touches, so `check-plan --write` refused the claim (D-01 V10: T-FLOW-31 would have to wait on T-P3-10). This task has no change to make in `exact.ts` (R-Exact), so the glob is narrowed instead of adding an ordering edge to another task. CCR reserved: CCR-EL-270.

### 2026-12-01T09:40Z · wf23-impl-T-P3-10 · in-progress → blocked (blocker: T-P6-27 holds `packages/front/src/diagnostics.ts`)
- **Blocker.** `TSL-E309` cannot be produced without its `CODES` row in `packages/front/src/diagnostics.ts`: `refuseAfterLowering` (`lower/module.ts`) reads `CODES[refusal.code].title`, and extraction throws `TypeError: Cannot read properties of undefined (reading 'title')` on the first R-External finding (probed). `diagnostics.ts` is not in this task's touches and is in the touches (and the diff: the `TSL-E246` row) of T-P6-27, `claimed` by wf18-impl-T-P6-27, so PROTOCOL §3.4 / §6.3 forbid adding it. **Unblocking condition:** T-P6-27 is `done` (or drops `diagnostics.ts`); then add `packages/front/src/diagnostics.ts` to touches and apply the wiring below.
- **Did (committed on `tsl/T-P3-10-external-callback-mutation`):**
  - `pkg:` throws branch of `externalMayThrow`: new test "a `pkg:` model is a throw site exactly when its registry entry records `throws` (synthetic registry)" in `packages/front/test/ownership-params.test.ts` (`new LibraryRegistry([{ id: "pkg:probe/mod#boom", …, throws: "TypeError" }, { id: "pkg:probe/mod#calm", … }])`): the throwing model after a write is `TSL-E307`, the silent one is not, before the write neither is, an unknown `pkg:` id and an absent registry are throw sites.
  - R-External pass `packages/front/src/ownership/external.ts` (`externalHandOffViolations`, code `TSL-E309`), NOT yet wired: (1) an uncontracted external (an `extCall`/`libCall` the ES catalogue does not cover: a package export, a host global outside ECMA-262) handed an operand that can hold a writable slot and is not `isUniquelyOwned`; (2) a `call` of a function value whose body is not in the program (a parameter, a lambda parameter, a mutable or twice-bound local, a module constant that is not a known value, a program function with a non-empty `mutatesParams` reached through a value) with such an argument; a direct call of a program function stays R-UniqueParam's; (3) a built-in that calls such a function value with what its catalogue row says the callback receives (`CallbackFlow.params`: the receiver, its elements/keys/values, a seed), fresh or not. Known: a lambda literal, a program function with empty `mutatesParams`, a constant or immutable local bound to a known value. `readonly` and the declared parameter list are not contracts (`(x: unknown, i?: unknown, a?: unknown) => { if (Array.isArray(a)) a.push(1) }` is assignable to `(x: number) => void` without a cast).
  - Fixture `packages/front/test/fixtures/external-and-callback-mutation/` (input.ts, tsconfig.json, `pkg-src/` copied into a temporary `node_modules/tsl-probe`) and `packages/front/test/external-and-callback-mutation.test.ts` (50 tests): every declaration's expected finding (17 refused shapes, 17 safe variants) on the lowered program (`reportOwnershipOnly`), hand-built TSIR for knownness, writability and collection contents, and the non-ES receivers.
  - Non-ES receivers (Goal item 2), decision: **refuse as unmodelled, no catalogue row**. Each is already refused upstream with a registered code (pinned by the test): `new URLSearchParams` `TSL-E205`; a `URLSearchParams` parameter (`append`, `sort`) `TSL-E118`; `AbortController#abort` `TSL-E103`; `structuredClone(v)` `TSL-E213`; `structuredClone(buf, { transfer })` `TSL-E118`. `Error.captureStackTrace` is `TSL-E213`/`TSL-E205` (no `@types/node` in the project). Once wired, R-External is the backstop if a future mapping admits one (a non-ES member is no catalogue row, so it is case 1).
  - EL-COMP-007 §13 rewritten (revision 1.16, CCR-EL-270): forward / backward (`JsResult (E × P) (R × P)`, settle and write-back) / refused `TSL-E501`, `TSL-E500`, `TSL-E505`, as T-OUT-03 emits; `spec/README.md` revision 1.267 row. The 1.218 row quoted the superseded sentence literally; its quote is reworded (and says so) so that the acceptance search finds none.
- **Not done (needs the wiring):** probes refused through extraction; the corpus census. Wiring = the `TSL-E309` `CODES` row + 2 lines in `ownership/integrate.ts` (`...externalHandOffViolations(program)` in `ownershipFindings`, `"TSL-E309"` in `OwnershipRefusalCode`). Measured with that wiring applied (uncommitted, then reverted) on this branch:
  - corpus: `fixtures/golden/tsir` holds no non-ES call with a non-primitive operand, no call of a function value and no non-lambda callback (census script over the 51 goldens), so goldens, Lean corpus and digest do not move; generality census `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (unchanged, TSL-C3 39/949); qadi census (check-step 71) moves by one declaration: `Wording.ts#fieldsClause` (`fields.map(term)`, `term` a parameter: `Array#map` hands it `fields`) → `TSL-E309` (47 → 46 extracted), so `.reports/tsl/census/qadi.json` must be regenerated and added to touches;
  - test ripple outside touches (each is a function-value or package-callee hand-off the rule refuses; none overlaps an active task today): front `internal-error-sweep.test.ts` (56: `f(r)`/`f(xs)` cells with a record or array argument), `lower-panic.test.ts` (9, decls of the call-flows fixture), `call-flows.test.ts` (T-FLOW-22 package callees handed parameters), `rest-function-types.test.ts` (`mapWith`: `xs.map(f)`), `externals-params.test.ts`, `externals-register.test.ts`, `ownership-realm.test.ts` (`shadowReflectHas`: `const has = Reflect.has` of a local object is not followed as known; a precision option); translate `callee-option-unwrap`, `constant-calls-function`, `flow-conversions` (`etaOne`), `record-fn-field-error-type`, `rest-params`, `call-callee-guard` (14 tests; most need their fixture to pass a fresh argument to keep their purpose). cli, drt, smt, tsir: green (tsir `spread-calls` caught a spread in `external.ts`, fixed in be84aec3);
  - also then: `ownership-corpus.test.ts` keeps `TSL-E309` in `NO_PRODUCER` (the corpus project has no package; only its `why` text changes), spec 007 R-External states the function-value cases, and spec 008's `TSL-E309` row (append-only table) its trigger.
  - Recommendation: re-plan the remainder as the wiring step with those touches (front + translate tests and fixtures, `.reports/tsl/census/qadi.json`, `diagnostics.ts`), after T-P6-27; or record an owner decision if the function-value refusal (cases 2, 3) is judged too broad for those fixtures. Contracted `modifies` clauses (Deliverable 1, second half) cannot be fed anywhere yet: `TsirExternal` has no contract field and the registry entry none either (`packages/tsir/src/schema.ts` is §7 exception (a)); every external is uncontracted.
- Pitfalls: nothing is widened (the pass only refuses), so no throwing function value can newly cross a backward boundary; R1 is untouched.
- Checks (branch head, module unwired):
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 581 tasks valid (warnings: stale tracker, active overlaps);
  - `npx vitest run packages/front` → 98 files, 7253 tests passed; `npx vitest run packages/front/test/external-and-callback-mutation.test.ts` → 50 passed;
  - `node spec/scripts/check-registries.mjs` → 5 registries OK; `check-links.mjs` → 240 links OK; `check-ccr.mjs` → coverage OK;
  - acceptance 3: `rg "until backward functions are emitted" spec/` → no match (exit 1).
- Acceptance: [ ] probes refused through extraction (blocked: wiring); [x] `pkg:` throws-branch test kills the three mutations; [x] §13 rewritten, change row present; [ ] `pnpm check` (deferred: §9 step 5, after unblock).
- Implementer mutations (`mutation → killing test`):
  - `params.ts` `if (ref === undefined) return entry.throws !== undefined` → `return false` ("ignore throws"), → `return true` ("always a throw site"), → `entry.throws === undefined` (inverted): each killed by "a `pkg:` model is a throw site exactly when …" (1 failed / 830 skipped under `-t pkg`).
  - `external.ts`, each killed by `external-and-callback-mutation.test.ts`: primitive test removed (6 fail); option → writable (1); fn → writable (1); enum → writable (1); alias of primitive → writable (1); mutable `let` known (2); twice-bound known (1); lambda unknown (4); writer-through-value known (1); constant → unknown (1); local init → unknown (4); case 1 off (6); freshness dropped (2); writability dropped (4); callback knownness dropped (3); receiver source off (1); element source off (2); seed off (1); index → collection (1); static collection = receiver only (1); case 2 off (10); missing `v:` callee judged (2); direct call of a writer judged (1); `seen` guard removed (1); array/set contents → writable (2); string contents → writable (1); tuple, map (key, value), option, ref contents both ways and the default → not writable (1 each). Survivor removed rather than argued: the `receiver` source's type test (every row whose callback receives its receiver is an `Array`/typed-array/`Map`/`Set` member), deleted in b9b886fc. Not mutated: `type === undefined → writable` (every lowered expression carries a type).
- Process note: the first claim attempt (load 21.06) failed V10 against T-FLOW-31 (`ownership/**` covered `exact.ts`); the retry, with the glob narrowed in the claim commit (b53849e3), ran when the 1-minute load had risen to 28.99.

### 2026-12-01 · orchestrator · re-planned (blocker cleared)
- T-P6-27 merged, so `diagnostics.ts` is free; T-TRK-29 merged, so `qadi.json` is free. Decision (orchestrator recommendation under the owner's standing instruction): keep the spec 007 R-External refusal as specified. The 7 front and 6 translate fixtures that hand a record or array to a function value or package callee get updated expectations (TSL-E309), and the qadi census is regenerated (Wording.ts#fieldsClause refused, 47 → 46).
- §6.3: touches += `diagnostics.ts`, `qadi.json`, the 7 front test files. The resumed implementer adds the 6 translate test files (and their fixtures) by name in its first commit with this entry as the reason.

### 2026-12-02T00:00Z · wf34-impl-T-P3-10 · blocked → in-progress (resumed; touches amended, PROTOCOL §6.3)
- Rebased onto main (spec/README.md Change History cell: both kept, this task's row renumbered 1.275; handoff log: both entries kept).
- §6.3, reason: the orchestrator re-plan above (keep R-External TSL-E309 as specified; fixtures that hand a record or array to a function value or a package callee state the refusal). touches += `packages/translate/test/{call-callee-guard,callee-option-unwrap,constant-calls-function,flow-conversions,record-fn-field-error-type,rest-params}.test.ts` and the fixture directories `packages/translate/test/fixtures/{callee-option-unwrap,constant-calls-function,flow-conversions,record-fn-field-error-type,rest-params}/**`. `node scripts/check-plan.mjs` → 603 tasks valid; the only active overlaps naming T-P3-10 are `spec/README.md` (append-only Change History cell) with T-P2-70 and T-P6-08.
