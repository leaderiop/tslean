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
  - "packages/front/src/diagnostics.ts"
  - ".reports/tsl/census/qadi.json"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/rest-function-types.test.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/externals-register.test.ts"
  - "packages/front/test/ownership-realm.test.ts"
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

### 2026-12-01 · orchestrator · re-planned (blocker cleared)
- T-P6-27 merged, so `diagnostics.ts` is free; T-TRK-29 merged, so `qadi.json` is free. Decision (orchestrator recommendation under the owner's standing instruction): keep the spec 007 R-External refusal as specified. The 7 front and 6 translate fixtures that hand a record or array to a function value or package callee get updated expectations (TSL-E309), and the qadi census is regenerated (Wording.ts#fieldsClause refused, 47 → 46).
- §6.3: touches += `diagnostics.ts`, `qadi.json`, the 7 front test files. The resumed implementer adds the 6 translate test files (and their fixtures) by name in its first commit with this entry as the reason.
