---
id: T-FLOW-15
title: "The flow enumeration never throws an internal error on valid TypeScript: a call of a narrowed optional function local lowers, and the internal-error sweep pins the class"
phase: FLOW
lane: front
status: claimed
owner: claude-impl-flow15
claimed_at: 2026-10-05T00:14Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/flows-call-sites.test.ts"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/front/test/fixtures/internal-error-sweep/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.11]
fulfils: []
relates: [T-FLOW-03, T-FLOW-04, T-FLOW-08, T-FLOW-11, T-CHK-04, T-FLOW-05]
---

# T-FLOW-15 — The flow enumeration never throws an internal error on valid TypeScript

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-05 reviewer's report (`[claude-filer8]`). Pre-existing on `main`; T-FLOW-05 is not changed by this task and is mid-fix (its task file and branch are not touched). Priority `critical-path` (soundness-bearing class): a crash on valid input is not a refusal, so the user gets no located diagnostic and the whole `extractProgram` call (every declaration of the program) is lost. The programme rule is "the front refuses or lowers, never throws on type-valid TypeScript" (ADR-EL-006 / spec decision 006).

## Goal
`extractProgram` returns on every type-valid TypeScript program in the supported surface. A call of a function-typed local whose declared type is an optional function (`const g = gs[0]` has type `((a: number, b: number) => number) | undefined`) after a narrowing (`g === undefined ? -1 : g(n, 1)`) either lowers with its parameter flow sites typed from the narrowed callee, or is refused with a located `TSL-E` code. Nothing of this shape throws `ts-lean internal error: call of local l:g, which is not a function value`. A sweep test pins the whole class (calls of narrowed locals, parameters and properties) so the next shape is found by a test, not by a user.

## Why
- Reproduced at filing on `main` (read-only, scratch project under the untracked `.tmp/`, nothing committed): `extractProgram` of a project holding the narrowed-optional shapes below throws `Error: ts-lean internal error: call of local l:g, which is not a function value`. The throw is `packages/tsir/src/flows.ts`, `ProgramFlowWalk#parameter` (`:552-565`, the `callee.startsWith("l:")` branch): it reads the local's **declared** type from `this.locals`, resolves aliases and requires `ty.k === "fn"`; for a local of type `Option<fn>` (the declared type, narrowed only in TS's checker, not in TSIR) the resolved kind is `option`, so `internal(...)` throws. The sibling branch (`call of unknown function ${callee}`) and the other `internal(...)` sites (`:276-287`, `:446`, `:557-600`, `:635-657`) share the property: each states "the front guarantees X" and is not pinned by a test that constructs the program shape the front actually produces.
- The first minimal shape tried (`const g = gs[0]; return g === undefined ? -1 : g(n, 1)` alone, with a number-only signature) did NOT reproduce in the one-function scratch project; a four-function project (the same shape, plus the `if (g === undefined) return -1; return g(n, 1)` form over a record-typed callback, a narrowed optional parameter `g: fn | undefined`, and a narrowed optional property `o.g`) did. The implementer bisects it first (Instructions 1) and records which shape(s) throw. The report from the T-FLOW-05 reviewer names `gs[0]` + ternary.
- D-02 made `flows.ts` the single owner of flow enumeration, which also made it the single place such a throw lives; the callee kinds (`l:` local, `f:` function, `x:`/`p:` external) are all reachable from valid TS in forms the walk's invariant text does not mention (narrowed optionals, unions of callables, generic callbacks).
- Not a duplicate: T-FLOW-08 (`lowerOpaqueCall`), T-FLOW-11 (total opaque relation) and T-CHK-04 (lowering through the adapter) work on the library/opaque side and the checker seam. The local-callee branch of `ProgramFlowWalk#parameter` belongs to no open task (`rg -ln "flows.ts" .tasks/epics/*/tasks` open tasks: none; T-FLOW-05 does not list it in `touches`). T-FLOW-05's `convert.ts` is downstream of this walk; it is not edited here.

## Findings addressed
- **C01.11** (new, `.tasks/FINDINGS.md`): closed in full by Deliverables 1 to 4.

## Decision
- **D-02 Decision 1/3 (`programFlows` is the one enumeration, total over TSIR):** the walk is total or its failure is a located refusal. Totality over *programs the front produces* is the contract; an internal-invariant throw is allowed only where a test proves the front cannot produce the shape.
- Spec 007/005 flow-position rules unchanged (this task adds no flow rule; it types a callee that the rules already cover).

## Read first
- `packages/tsir/src/flows.ts`: `ProgramFlowWalk#parameter`, `this.locals`, `this.context.types.resolve`, `this.context.signature`, the `Pending`/`opaque` mechanism (an argument whose callee type is unknown is an `opaque` pending that the lowering-time relation T-FLOW-08/11 resolves) and every `internal(` call.
- `packages/front/src/lower/expr.ts` call lowering (`lowerCall`, how the callee `l:`/`f:` id is chosen for a narrowed local) and `packages/front/src/lower/stmt.ts` local declarations (what type a `const g = gs[0]` local records in TSIR).
- `packages/front/src/ownership/exact.ts` (`analyzeExactness`: the only caller that reaches `programFlows` during extraction) and `packages/front/src/extract.ts`.
- `packages/tsir/test/flows*.test.ts`, `packages/front/test/ownership-exact.test.ts`, `lower-containment.test.ts` (the existing "never throws" pins, if any).
- `spec/decisions/006-type-valid-input-only.md` (type-valid input only: the contract the sweep tests).

## Deliverables
1. **Bisect and record** which narrowed-callee shapes throw on `main` (table in the handoff): narrowed optional local from an index read / `Map#get` / `find`, narrowed optional parameter, narrowed optional property (`o.g`), a `??`-defaulted callee, a union of two callables (`f | g`), a generic callback parameter, an immediately-invoked narrowed arrow, a callee that is a conditional expression.
2. **`packages/tsir/src/flows.ts#parameter`:** the local-callee branch types the callee's parameters from what the call can actually reach:
   - an optional function local (`Option<fn>`, any alias depth) contributes the `fn` arm's parameters (the call is only valid on the narrowed arm; the optional wrapper is not a flow position);
   - a union of callables whose parameter lists agree contributes that list; where they differ, the sites are `opaque` pendings (resolved by the lowering-time relation), never a throw;
   - a local whose resolved type is not callable at all remains an internal error ONLY if a test constructs it from valid TS and shows the front refuses it earlier (otherwise it is `opaque`/refused, not a throw).
   Where the right answer is a located refusal rather than a typing, the refusal code is chosen from the existing front block (spec 008); a new code needs a CCR reserved at claim.
3. **Internal-error sweep** (`packages/front/test/internal-error-sweep.test.ts` + `fixtures/internal-error-sweep/`): a generated table of valid-TS call shapes, each extracted through `extractProgram` with an assertion that it returns (an outcome list, possibly with a located refusal) and that no thrown message matches `/ts-lean internal error/`. Axes: callee kind (local, parameter, property, element read, call result, `new` target is out of scope) x narrowing form (`=== undefined`, `!== undefined`, `?.`, `??`, truthiness, `typeof g === "function"`, early return, ternary, `&&`) x callee type (`fn`, `fn | undefined`, `fn | null`, union of fns, alias of `fn`, generic `T extends fn`) x argument kind (number, record, array, lambda). Every cell is either a pass (returns) or an explicit `REFUSED` row with its code; no cell is skipped (a skipped cell is listed with a reason).
4. **Static inventory of the other internal-error throws reachable from `extractProgram`** (`rg -n "ts-lean internal error" packages/front/src packages/tsir/src`): a table in the handoff, one row per site: reachable from valid TS (cell of the sweep that hits it, or "not found, reason") or provably unreachable (the front pass that excludes it). Each reachable site is fixed here if its file is in `touches`; otherwise a new task is filed before this task's review under PROTOCOL §6.5 (the files in other tasks' `touches` today: `value-sources.ts` T-SRC-04, `tsir-scope.ts` T-RUN-05, `exact.ts` T-FLOW-06) and cited in the handoff.
5. **Tests at the interface:** `packages/tsir/test/flows-call-sites.test.ts` (a hand-built TSIR program with a call of an `Option<fn>` local, of a union-of-fn local, of an alias-of-fn local: each yields sites or an `opaque`, never throws), and the front sweep above.

## Interface
```ts
// packages/tsir/src/flows.ts (no exported signature change)
// programFlows(program, facts): for every call node of a type-valid program the front produces,
// returns the call's parameter flow sites or `opaque` pendings; it never throws
// "ts-lean internal error" for a callee whose declared type is an optional/union/alias of a function.
```

## Instructions
1. Reproduce and bisect (Deliverable 1) on `main`. Write the sweep and the tsir unit test first; they must FAIL on `main` (record the failing cells).
2. Fix `ProgramFlowWalk#parameter`. Re-run the sweep; resolve every other throwing cell (Deliverable 4).
3. `pnpm exec vitest run packages/tsir/test packages/front/test/internal-error-sweep.test.ts packages/front/test/ownership-exact.test.ts`; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` (expected byte-identical: no corpus function has this shape; list any change); `pnpm check` once on the final tree.

## Tests replaced (deleted / moved)
- **New at the interface:** `flows-call-sites.test.ts`, `internal-error-sweep.test.ts` and its fixtures.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `ownership-exact.test.ts`, `lower-containment.test.ts`, the T-FLOW-03/04 pins, the TSIR golden and corpus freshness gates.

## Acceptance criteria
- [ ] The reviewer-reported shape (`gs[0]` narrowed by `=== undefined` and called) extracts without throwing: `pnpm exec vitest run packages/front/test/internal-error-sweep.test.ts` passes; on `main` it fails (cells and message recorded in the handoff).
- [ ] The sweep has no skipped cell without a reason, and no `/ts-lean internal error/` anywhere in its result set.
- [ ] Mutation proof, each run against the two new test files and recorded KILLED/SURVIVED: (M1) restore the `ty.k !== "fn"` internal throw for `Option<fn>` -> KILLED by the call-site test and the sweep; (M2) make an optional callee `opaque` for every call (lose typing) -> KILLED by an assertion that a record argument to a narrowed callee still gets its parameter flow site (the site list is asserted, not only "returns"); (M3) swallow every `internal(...)` in `flows.ts` into `[]` -> KILLED by a row asserting the located refusal/opaque shape; (M4) drop the union-of-callables case -> KILLED by the union row.
- [ ] Inventory (Deliverable 4) in the handoff: every `ts-lean internal error` site of `packages/front/src` and `packages/tsir/src`, classified, with the follow-up task ids for any reachable site outside `touches`.
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` -> byte-identical, or each change justified
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **Do not "fix" by catching.** A `try/catch` around `programFlows` in `exact.ts` turns the crash into silence; the missing site would then be an unchecked flow (a soundness hole, C01.9's class). The fix types the callee or refuses.
- **The narrowing lives in the checker, not in TSIR.** The recorded local type is the declared one. Do not add a checker call in `flows.ts` (tsir has no checker; `check-front-hygiene` forbids it in the front outside the adapter). Read the structure of the recorded type.
- **Optional functions are `Option<fn>`, and the `none` arm is no flow.** A call is only valid on the `some` arm; do not type the argument against the option.
- **Shared file.** `exact.ts`, `lower/expr.ts` and `value-sources.ts` are in other open tasks' `touches` (V8). If the fix needs an edit there, order by `depends_on` through a plan commit first; do not edit unordered.

## Out of scope
- The library/opaque relation (T-FLOW-08, T-FLOW-11) and the conversion point (T-FLOW-05, T-FLOW-06).
- `throw new Error` in `packages/translate` (T-OUT-08).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
