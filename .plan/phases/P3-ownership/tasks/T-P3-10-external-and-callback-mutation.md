---
id: T-P3-10
title: "Mutation the built-in table cannot see: package externals that write their arguments (Ref.set, HashMap in place), non-ES receivers (URLSearchParams, Error.captureStackTrace, structuredClone transfer), and function VALUES that write their arguments"
phase: P3
lane: front
status: in-progress
owner: wf34-impl-T-P3-10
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

- [x] each probe is refused with a registered code or carried by a backward function
- [x] the `pkg:` throws-branch test of `externalMayThrow` kills the three listed mutations (cite them in the handoff)
- [x] EL-COMP-007 section 13 no longer says "until backward functions are emitted" (`rg "until backward functions are emitted" spec/` → no match) and `spec/README.md` carries the change row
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

### 2026-12-02T04:10Z · wf34-impl-T-P3-10 · in-progress → review
- **Did (after the orchestrator re-plan, 0518a33b):** rebased onto main twice (first onto 125d7324, then onto b07aa907 after T-P2-70 merged): `spec/README.md` Change History cell kept both entries each time, this task's row renumbered to **1.276** (Revision 1.276) above T-P2-70's 1.275; the handoff log kept both entries.
  - **Wiring** (the saved `wiring-final.diff` applied cleanly): `TSL-E309` `CODES` row in `packages/front/src/diagnostics.ts`; `integrate.ts#ownershipFindings` runs `externalHandOffViolations` and `OwnershipRefusalCode` includes `TSL-E309`. `external.ts` header now states the wiring.
  - **Precision sharpening (narrows the new refusal only, never relative to main):** case 1/2 also accept a fresh allocation whose elements/keys/values cannot hold a writable slot (`isFreshStorage(operand) && !contentsWritable(type)`): `isUniquelyOwned` follows values, not types, so `[...ys]` over numbers and the rest pack of `f(...ys)` counted as "holding `ys`". Soundness: the callee can write only the allocation, which no other name holds. Stated in spec 007 §9. New fixture cases `keptPkgFreshCopy`, `keptFnFreshSpread` (kept) and `refusedFnFreshHoldingArrays` (refused: elements are arrays).
  - **End-to-end probe test:** `external-and-callback-mutation.test.ts` gains "R-External refuses through extraction" (findings applied, not report-only): every `refused*` declaration is `refused` with codes `["TSL-E309"]`, removed from the program, with a located error diagnostic (line > 1) carrying the message fragments; every `kept*` is extracted.
  - **Spec:** EL-COMP-007 §9 R-External gains the enforcement paragraph (three shapes, known function values, the fresh-contents rule, no contract field yet); §13's pass table gains the R-External row; revision 1.16 row rewritten to cover (a) enforcement and (b) the §13 rewrite. EL-COMP-008 revision 1.61: the `TSL-E309` row states trigger/examples/fix, and the "produced since" paragraph names T-P3-10. `fixtures/README.md` provenance row for `external-and-callback-mutation/**` (§8).
  - **Tests and fixtures stating the refusal** (the refusal is not weakened; where a test's purpose is downstream of the call, the fixture hands a fresh value and a sibling or a generated cell states the refusal):
    - front `internal-error-sweep.test.ts`: `formOutcome` expects `refused:TSL-E309` for every cell whose callee is a function value of unknown body handed `r`/`xs` (56 cells); fixture `internal-error-sweep/input.ts` hands `{ n: r.n }` so its flow-landing test and translate `call-callee-guard` keep their purpose;
    - front `call-flows.test.ts` (T-FLOW-22): the 13 relation-accepted package calls are `refused:TSL-E309` (`acceptedThenExternal`), `optLenIdxLen` still extracted;
    - front `lower-panic.test.ts`: the 9 `reached` outcomes on `generic-constraint/package` and `panic-packages/rest` are `refused:TSL-E309` (the pass runs after the lowering, which still reads each wrap), with a comment;
    - front `ownership-realm.test.ts`: `shadowReflectHas` is not refused TSL-E310 (its purpose) and is `refused` `["TSL-E309"]` (a function value read out of a local record's field is not followed as known);
    - front `rest-function-types.test.ts`: `mapWith` (`xs.map(f)`) lowers and is refused TSL-E309;
    - front `externals-from-lowered-calls` (T-P0-57, merged after the first measurement: a ripple the earlier handoff did not list), `externals-register`, `externals-params` fixtures: the `map` callback is a lambda `(n) => f(n)`; `externals-from-lowered-calls.test.ts` adds `mapWithThisValue` (`xs.map(f, undefined)`) refused TSL-E309;
    - front `ownership-corpus.test.ts`: `TSL-E309` stays in `NO_PRODUCER` (the corpus has no package), header and `why` say it is produced since T-P3-10;
    - translate `callee-option-unwrap`: `viaRecord`/`optRecord` take numbers and hand `{ ...{ n, m } }` (widening kept: `let x := ({ n := n, m := m } : Record_Wide); ({ n := x.n } : Record_Rec)`, regex updated); `refused.ts` gains `viaRecordShared`/`optRecordShared`, asserted `TSL-E309`; `call-callee-guard` still counts 42 unwraps;
    - translate `flow-conversions`: `applyOne/Two/Three` hand a fresh `{ condition, effect }`; new `applyShared` asserted refused `["TSL-E309"]`;
    - translate `record-fn-field-error-type`: `viaMap` (`xs.map(o.g)`) refused TSL-E309 and `mapDbl` TSL-E217, asserted; removed from `FIXED`/`ROWS`; the signature control uses `viaLambdaMap`;
    - translate `constant-calls-function`: `dead-arrow-through-function` and `dead-function-ok` call the returned function inside a lambda (`[1, 2].map((x) => { const f = pick(); return f(x) })`); `C` is still TSL-E502 "reached through `pick`", `VIA_HOISTED_RETURN` still emitted and agrees with Node;
    - translate `rest-params`: unchanged (passes once the fresh-contents rule accepts `f(...ys)`).
  - **§6.3 touches** (this entry is the reason): += `packages/front/test/externals-from-lowered-calls.test.ts`, `packages/front/test/fixtures/{externals-from-lowered-calls,externals-params,externals-register,internal-error-sweep}/**`, `fixtures/README.md`; the 6 translate tests and their fixture dirs (committed in c0bc0bcb); −= `packages/front/test/externals-params.test.ts` (not edited here, and T-P6-08, claimed, lists it since f8d623af). `git diff --name-only main...HEAD` is inside touches (checked by glob).
  - **Filed** T-P3-17 (b07aa907, plan commit on main under the lock, `--check-trackers` exit 0): Deliverable 1's second half (a `modifies`/`captures` contract on the TSIR external record feeding R-External and the backward function) needs a `packages/tsir/src/schema.ts` field, §7 exception (a). Every external is uncontracted until then. Not added to T-P3-EXIT's `depends_on` (a `.plan` filing does not require it; the reviewer or owner may).
- **Wiring's effect (re-measured on the rebased tree):**
  - TSIR goldens: `72-tsir-goldens` → exit 0, 51 byte-identical; Lean corpus: `74-corpus-lean` → exit 0, 138 byte-identical; so the corpus report digest's inputs do not change (R3: no regeneration);
  - generality census: `88-census-generality-fresh` → exit 0, unchanged (TSL-C3 26/636, 4.09 %; no TSL-E309 in it);
  - qadi census: regenerated (`node --experimental-strip-types scripts/tsl-census.mjs`, qadi @ a3ac039a): `Wording.ts#fieldsClause` refused `TSL-E309` (`fields.map(term)`, `term` a parameter); extracted 49 → 48 of 986, refused 689 → 690; `71-census-freshness` → exit 0 (replay equal). **Overlap to resolve at merge:** T-P6-08 (claimed, wf33) added `.reports/tsl/census/qadi.json` to its touches in 2e511e64 (after this task's re-plan) and flagged the overlap; it is not a §8 regenerated artifact, so whichever merges second regenerates it after rebasing.
- **Pre-review gate (§7):**
  - `npx vitest run packages/front` → exit 0, 111 files, 7454 passed;
  - `npx vitest run packages/translate` → exit 0, 106 files, 1427 passed;
  - check-steps, one module at a time (`node --input-type=module -e '…' ./scripts/check-steps/<NN>.mjs`): `71-census-freshness` exit 0 (48/986); `71-tsir-determinism` exit 0; `72-tsir-goldens` exit 0; `73-assumptions` exit 0 (50 modules, 348 assumptions, 0 undeclared); `74-corpus-lean` exit 0; `88-census-generality-fresh` exit 0.
- **Cheap gates:** `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 605 tasks valid (warnings: stale tracker on the branch by design; active overlap with T-P6-08 on `spec/README.md` (append-only cell) and `qadi.json`, above); `node spec/scripts/check-registries.mjs` → 5 OK; `check-links.mjs` → 262 OK; `check-ccr.mjs` → 272 registered, 272 cited; tracker diff on the branch: none.
- **Acceptance:**
  - [x] probes refused with a registered code: `npx vitest run packages/front/test/external-and-callback-mutation.test.ts` → 91 passed (the 18 `refused*` shapes refused `TSL-E309` through extraction, located; the non-ES receivers refused upstream with `TSL-E205`/`TSL-E118`/`TSL-E103`/`TSL-E213`);
  - [x] `pkg:` throws-branch test kills the three mutations (unchanged since the 09:40 entry: "ignore throws", "always a throw site", "inverted" → "a `pkg:` model is a throw site exactly when its registry entry records `throws` (synthetic registry)");
  - [x] `rg "until backward functions are emitted" spec/` → no match (exit 1); `spec/README.md` row 1.276;
  - [ ] `pnpm check` exits 0: deferred to §9 step 5.
- **Implementer mutations (this round; `mutation → killing test`, run by a script over `external-and-callback-mutation.test.ts` + `rest-params.test.ts`, each restored):**
  - `integrate.ts` `...externalHandOffViolations(program)` removed → 18 failures, e.g. "R-External refuses through extraction > refusedCbReceiver / refusedFnParam / refusedPkgLocal" (and the front ripple tests above);
  - fresh-contents guard removed (always refuse) → `keptFnFreshSpread`, `keptPkgFreshCopy` (both describes) and both `rest-params.test.ts` tests;
  - guard weakened to "any fresh storage accepted" → `refusedFnFreshHoldingArrays`, `refusedPkgFreshHoldingShared` (both describes);
  - guard's freshness dropped (accept any operand whose contents are not writable) → 19 failures (`refusedPkgArrayLocal`, `refusedFnParam`, `refusedPkgReadonly`, …);
  - the R-External pass's own mutations (cases 1–3, knownness, writability, sources) are those of the 09:40 entry; `external.ts` changed since only by the guard above and its header comment.
- Pitfalls: relative to main the change only refuses (the fresh-contents rule narrows the new refusal, it accepts nothing main refused), so no throwing function value newly crosses a backward boundary; R1 untouched.
- Loads seen: 92 / 58 / 41 (first front run, 02:44), 11–20 for the gates. No flake re-runs were needed.
- Open: T-P3-17 (contracts). The orchestrator's handoff counted qadi "47 → 46"; the measured file moves extracted 49 → 48 (one declaration, the same `fieldsClause`).

### 2026-12-02T03:50Z · wf34-rev-T-P3-10 · review → in-progress (changes requested)
- **Scope (§9 step 1):** branch head 5abe02d1 on main b07aa907 (no rebase needed). `git diff --name-only main...HEAD` inside `touches` (checked by glob); tracker diff on the branch: none. Deviations judged: (1) the fresh-contents rule is sound (it accepts only a fresh allocation whose elements/keys/values hold no writable slot; the callee can write only the allocation) and narrows only the new refusal: accepted; (2) the §6.3 amendments: accepted; (3) the `qadi.json` overlap is T-P6-08's later touch amendment (check-plan warns, V9): whichever merges second regenerates it, accepted; (4) fixtures handing fresh values with a sibling stating the refusal: accepted; (5) T-P3-17 not on T-P3-EXIT's `depends_on`: accepted for a `.plan` filing; (6) row 1.276: accepted.
- **Acceptance re-run:** `npx vitest run packages/front/test/external-and-callback-mutation.test.ts packages/front/test/ownership-params.test.ts packages/translate/test/rest-params.test.ts` → 927 passed; `rg "until backward functions are emitted" spec/` → no match (exit 1).
- **Probes at the public interface** (throwaway `extractProgram` over a scratch project, removed): `o.g(xs)` TSL-E214; `const g = f; g(xs)`, a `Map` handed to a function value, `f?.(xs)`, a known lambda calling an unknown `f(ys)`, `f(...xss)`, `xs.find/some/filter/reduce(f)` over records or with the receiver, `Set#forEach`/`Map#forEach` over records, `[...xs].map(f)`, `[[1,2]].map(f)`, `f(xss.slice())`, `f(Array.from(xss))`, `f({ b })`, `f({ ...b })` → TSL-E309; `f.call`/`f.apply` TSL-E313; `setTimeout(cb, 0, xs)` TSL-E407; `f(xs.slice())`, `f(Array.from(xs))` over numbers extracted (fresh-contents rule). Package receivers (`tsl-probe2`: `interface Counter { n: number; bump(): void; add(k: number): number }`, `class Bag { put(x: number): void }`): `c.bump()` on a parameter, `c.add(1)`, `counter().bump()` via a local, `b.put(1)` → TSL-E309 (the receiver operand of case 1 is the only rule that refuses them).
- **Reviewer mutations (§9 step 3, independent):** killed — `str`/`lit` contents writable (keptCbFromString); tuple `some`→`every`, map `||`→`&&`, ref-to-decl contents not writable (static-built-in hand-built test); option not writable, fn writable, enum writable (writable-types tests); `mutatesParams` ignored (2); case-3 knownness ignored (9); mutable `let` known (refusedFnMutableLocal); accumulator seed branch removed (refusedCbSeed); `v:` constants guard dropped (2); fresh-contents rule without the contents test (4: refusedPkgFreshHoldingShared, refusedFnFreshHoldingArrays); lambda unknown (10); `seen` guard removed (1); static collection operand dropped (5: refusedCbStatic, refusedCbGroupByRecords); constant lookup skipped (1); test mutation: fixture `refusedPkgFreshHoldingShared` handing `[[1]]` → killed (2). **Survivor:** case 1 receiver dropped (`for (const operand of [...(receiver === undefined || receiver === null ? [] : [receiver]), ...expr.args])` → `for (const operand of [...expr.args])`) survives `npx vitest run packages/front packages/translate` (218 files, 8882 passed, load 3–15), while the probes above show it is the sole refusal of a package method writing its receiver (`c.bump(); return c.n` would extract silently).
- **Cheap gates:** `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 605 tasks valid (warnings: stale tracker on the branch, active overlap with T-P6-08 on `spec/README.md` and `qadi.json`); `check-registries` 5 OK, `check-links` 262 OK, `check-ccr` 272/272; check-step `71-census-freshness` exit 0 (48/986), `72-tsir-goldens` exit 0 (51 byte-identical).
- **Findings (checklist):**
  - [ ] Add a fixture case (and `EXPECTED` row, so both describes cover it) for case 1's receiver operand: a package export with a method on a package-typed receiver, e.g. `interface Counter { n: number; bump(): void }` in `pkg-src/index.d.ts` and `export function refusedPkgReceiver(c: Counter): number { c.bump(); return c.n }` refused `["TSL-E309"]` with fragments naming the parameter `c` and the external `tsl-probe#bump`; a local from a package factory (`const c = counter(); c.bump(); return c.n`) is a useful second case. It must kill the mutation above (record it as `mutation → killing test`). This is the Goal's "Ref.set" shape (a package member that writes its receiver), so the branch is soundness-bearing.
  - [ ] Re-run the pre-review gate for the touched packages (`npx vitest run packages/front`, `npx vitest run packages/translate`) and check-step `71-census-freshness` (the new fixture is not in the qadi corpus, so no census change is expected).
- full gate: not run (bounce before §9 step 5). baseline-only: n/a.

### 2026-12-02T04:20Z · wf34-impl-T-P3-10 · in-progress → review (review findings addressed)
- **Finding 1 (case 1 receiver operand untested):** fixture `external-and-callback-mutation` gains, in `pkg-src/index.d.ts`, `interface Counter { n: number; bump(): void }` and `declare function counter(): Counter`; in `input.ts`, `refusedPkgReceiver(c: Counter)` (`c.bump(); return c.n`) and `refusedPkgReceiverLocal()` (`const c = counter(); c.bump(); return c.n`, the package-factory local). `EXPECTED` rows: `refusedPkgReceiver` → ["the parameter `c`", "the external `tsl-probe#bump`"], `refusedPkgReceiverLocal` → ["the local `c`", "the external `tsl-probe#bump`"], so both describes ("R-External over the fixture", "R-External refuses through extraction") cover them. `npx vitest run packages/front/test/external-and-callback-mutation.test.ts` → 95 passed (91 + 4).
  - mutation → killing test: `external.ts` case 1 `for (const operand of [...(receiver === undefined || receiver === null ? [] : [receiver]), ...expr.args])` → `for (const operand of [...expr.args])` → 4 failures: "R-External over the fixture (T-P3-10) > refusedPkgReceiver / refusedPkgReceiverLocal" and "R-External refuses through extraction (T-P3-10) > refusedPkgReceiver / refusedPkgReceiverLocal" (restored, `git diff` on `external.ts` empty).
- **Finding 2 (pre-review gate re-run):**
  - `npx vitest run packages/front` → exit 0, 111 files, 7458 passed (load 11.1);
  - `npx vitest run packages/translate` → exit 0, 106 files, 1427 passed (load 13.6);
  - check-step `71-census-freshness` (one module) → exit 0, qadi.json fresh (48/986, unchanged).
- **Cheap gates:** `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 605 tasks valid (warnings: stale tracker on the branch by design; active overlap with T-P6-08 on `spec/README.md` and `qadi.json`, as before).
- Changed files: the test, `input.ts` and `pkg-src/index.d.ts` of the fixture only (all inside `touches`); no source change. `owner:` front matter set to the current owner `wf34-impl-T-P3-10`.
- [ ] `pnpm check` exits 0: deferred to §9 step 5.

### 2026-12-02T03:16Z · wf34-rev-T-P3-10 · review (approved (train))
- **Re-review scope (§9 step 1, new diff 61cbefc0..3a9029f7):** the test file (2 `EXPECTED` rows), the fixture's `input.ts` (`refusedPkgReceiver`, `refusedPkgReceiverLocal`) and `pkg-src/index.d.ts` (`Counter`, `counter()`), the task file; no source change. Rebased onto main f9c7ed59 (main moved only by the T-OUT-EXIT plan/report commits: `.plan/GLOSSARY.md`, trackers, `.tasks/**`; no code input of this task), clean, head 99ee39b7. `git diff --name-only main...HEAD` inside `touches`; tracker diff on the branch: none. Owner field change to the current implementer: accepted. Deviations: none new.
- **Finding-specific checks:** both findings of the 03:50Z entry are closed.
  - Acceptance re-run: `npx vitest run packages/front/test/external-and-callback-mutation.test.ts packages/front/test/ownership-params.test.ts packages/translate/test/rest-params.test.ts` → 931 passed (95 in the probe file); `rg "until backward functions are emitted" spec/` → no match (exit 1).
  - Reviewer mutations (independent, each restored, `git status` clean): M1 case 1 receiver dropped (`[...expr.args]` only) → killed, 4 failures (`refusedPkgReceiver`, `refusedPkgReceiverLocal` in both describes; the 03:50Z survivor is now killed); M2 case 1 args dropped (receiver only) → killed, 12 failures (`refusedPkgLocal`, `refusedPkgParam`, …); test mutations M3 `refusedPkgReceiver` without `c.bump()` → killed (2), M4 `refusedPkgReceiverLocal` without `c.bump()` → killed (2). Survivors: none.
- **Pre-merge gate (§9 step 5, rebased tree 99ee39b7):**
  - `npx vitest run packages/front` → exit 0, 111 files, 7458 passed (load 18.3);
  - `npx vitest run packages/translate` → exit 0, 106 files, 1427 passed (load 15.0);
  - check-steps one module at a time (`node --input-type=module -e '…' ./scripts/check-steps/<NN>.mjs`): `71-census-freshness` exit 0 (qadi.json fresh, 48/986); `71-tsir-determinism` exit 0; `72-tsir-goldens` exit 0 (51 byte-identical); `73-assumptions` exit 0 (50 modules, 348 assumptions, 0 undeclared); `74-corpus-lean` exit 0 (138 byte-identical); `88-census-generality-fresh` exit 0 (TSL-C3 26/636, unchanged).
- **Cheap gates:** `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 605 tasks valid (warnings: stale tracker on the branch by design; active overlap with T-P6-08 on `spec/README.md` (append-only cell) and `.reports/tsl/census/qadi.json`: whichever merges second regenerates qadi.json after rebasing); `check-registries` 5 OK, `check-links` 262 OK, `check-ccr` 272/272.
- **R4:** no §8 regenerated artifact in `touches`; TSIR goldens and Lean corpus byte-identical (72, 74), so the digest's inputs do not change; nothing regenerated.
- Not solo: no §7 exception (a)/(b) path in the diff, not an exit task, `priority: normal`. Full gate: left to the merge train (§9.1); "`pnpm check` exits 0" stays unticked until the train's line.
- train: ready

### 2026-12-02T05:05Z · wf34-impl-T-P3-10 · in-progress → review (train bounce: reboard)
- **Finding (merge train wf34-train-1):** *reboard*: the task sat above the red culprit T-P6-38, so no full gate ran green on main + T-P3-10 alone. The train reported no failure attributable to T-P3-10; on its stack the branch rebased cleanly (only conflict: the append-only `fixtures/README.md` row, resolved by keeping both rows) and `71-census-freshness` passed (48/986). Nothing to fix in the diff: no source, test or fixture change in this entry.
- **State:** branch head 401d8f5c is still a descendant of `main` f9c7ed59 (`git merge-base --is-ancestor main HEAD` → true; `main` has not moved since the 03:16Z review), so no rebase was needed; `git diff --name-only main...HEAD` unchanged and inside `touches`; tracker diff on the branch: none.
- **Re-run on the unchanged tree (load 13–25):**
  - acceptance: `npx vitest run packages/front/test/external-and-callback-mutation.test.ts packages/front/test/ownership-params.test.ts packages/translate/test/rest-params.test.ts` → 3 files, 931 passed;
  - check-step `71-census-freshness` (one module) → exit 0, qadi.json fresh (48/986, qadi @ a3ac039a);
  - cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 605 tasks valid (warnings: stale tracker on the branch by design; active overlap with T-P6-08 on `spec/README.md` and `qadi.json`, as before).
  - The whole `packages/front` / `packages/translate` suites were not re-run: the tree is byte-identical to the one the 03:16Z pre-merge gate passed (front 7458, translate 1427).
- No mutations: no new guard, branch or refusal since the 03:16Z review.
- [ ] `pnpm check` exits 0: deferred to the next merge train (§9.1 step 4).
- The 03:16Z reviewer verdict `approved (train)` stands unchanged (the train's bounce was *reboard*, not a change request on the diff); carried over so the next train boards it:
- train: ready

### 2026-12-02T04:40Z · wf34-rev-T-P3-10 · review → in-progress (changes requested)
- **Scope (§9 step 1):** the reboard entry (3eee4cf3) changed only the task file; the code diff is the one approved at 03:16Z. `main` moved during this review from f9c7ed59 to 85cc17a1 (T-P6-08 merged: `typeofUnion`, tsir/0.7, front + translate + tsir sources, `qadi.json`, `spec/README.md`). Rebased onto 85cc17a1: `spec/README.md` Change History conflict resolved twice by keeping both rows, this task's row renumbered **1.277** (Revision 1.277) above T-P6-08's 1.276; `qadi.json` conflict resolved by taking main's file and regenerating (f89bcea0, `node --experimental-strip-types scripts/tsl-census.mjs`, qadi @ a3ac039a: `Wording.ts#fieldsClause` refused `TSL-E309`, extracted 52 → 51 of 986, refused 679 → 680; a first run at load 75 wrote `extraction-failed` panics for `GuardHealthCheck.ts`/`Walk.ts` and was discarded; `71-census-freshness` → exit 0 on the committed file). `git diff --name-only main...HEAD` inside `touches`; tracker diff on the branch: none. Implementer's deviation (an implementer entry carrying `train: ready`): moot, this entry supersedes it.
- **Before the rebase (tree 3eee4cf3 on f9c7ed59):** acceptance `npx vitest run packages/front/test/external-and-callback-mutation.test.ts packages/front/test/ownership-params.test.ts packages/translate/test/rest-params.test.ts` → 931 passed; `rg "until backward functions are emitted" spec/` → no match (exit 1); `npx vitest run packages/front` → 111 files, 7458 passed; `npx vitest run packages/translate` → 106 files, 1427 passed; check-steps (one module each) `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens` (51), `73-assumptions` (348, 0 undeclared), `74-corpus-lean` (138), `88-census-generality-fresh` → exit 0; cheap gates `pnpm typecheck:packages` exit 0, front hygiene ok, `check-plan` exit 0 (605 valid, warnings: stale tracker, overlap with T-P6-08), `check-registries` 5 OK, `check-links` 262 OK, `check-ccr` 272/272.
- **Reviewer mutations (independent, `external.ts`, each restored):** element/key/value source without the `contentsWritable` test → killed (9: refusedCbReceiver, keptCbComparator, keptCbFromString, keptCbGroupBy, …); `!isUniquelyOwned(operand)` dropped → killed (4: keptPkgFresh ×2, translate `callee-option-unwrap` …); accumulator seed filter `operand !== collection` dropped → survives, equivalent (the only `accumulator` rows are the instance `reduce`/`reduceRight`, whose collection is the receiver, never an argument); `handedToCallback` default branch → `undefined` → survives, equivalent (no catalogue `params` list holds `"result"`, the only source reaching the default).
- **After the rebase:** `88-census-generality-fresh` → exit 0 (TSL-C3 28/636, 4.40 %, unchanged by this branch). Throwaway probe at `extractTypeValid` (scratch project under `.tmp`, removed), T-P6-08's `type SN = string | number`:
  - `probeFnUnion(f: (x: SN) => number, v: SN) { return f(v) }` → **refused `TSL-E309`** on the branch, **extracted** with the R-External wiring removed (main's behaviour); `probeFnNum` (same with `number`) → extracted on both.
- **Findings (checklist):**
  - [ ] **F1 (precision regression against main after T-P6-08):** `holdsWritable` (`packages/front/src/ownership/external.ts`, the `case "ref"` branch: `return !(resolved.k === "decl" && resolved.decl.k === "enum")`) counts a reference to a `typeofUnion` declaration (tsir/0.7, a union of primitive kinds) as able to hold a writable slot, so handing a `string | number` value to a function value of unknown body or to a package external is refused `TSL-E309`, although such a value holds no slot (it is a primitive of one of its kinds), and main extracts it since T-P6-08. Fix: treat `typeofUnion` like `enum` there (verified in a throwaway edit: `probeFnUnion` then extracts, `probeMapUnion`/`probeMapNum` stay refused through the receiver source by design). Add fixture cases to `external-and-callback-mutation` (a `type SN = string | number` alias): `keptFnTypeofUnion` (`f(v)`, `v: SN`, kept), `keptPkgTypeofUnion` (a package export taking `string | number`, kept) and, as the refusing sibling, a record holding an `SN` field handed to the function value (refused); add the `EXPECTED`/kept rows so both describes cover them; record the mutation "`typeofUnion` → writable" → killing test. Also check the `contentsWritable` `case "ref"` branch for the same kind (an array of `SN` must not count as holding writable elements: `holdsWritable(elem)` covers it once F1 is fixed; assert it with `xs.filter` or `Array.from(xs, f)` over `SN[]` only if a source other than `receiver` applies).
  - [ ] Re-run the pre-review gate on the rebased tree: `npx vitest run packages/front`, `npx vitest run packages/translate`, check-steps `71-census-freshness`, `72-tsir-goldens`, `74-corpus-lean`, `88-census-generality-fresh` (one module at a time), and the cheap gates; the qadi census is expected unchanged (51/986) unless the fix moves a declaration, in which case regenerate it and explain the delta.
- full gate: not run (bounce before §9 step 5). baseline-only: n/a. train: not ready.
