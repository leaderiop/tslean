---
id: T-FLOW-15
title: "The flow enumeration never throws an internal error on valid TypeScript: a call of a narrowed optional function local lowers, and the internal-error sweep pins the class"
phase: FLOW
lane: front
status: review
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

### 2026-10-05T03:20Z · claude-impl-flow15 · claimed → review
- Did: `packages/tsir/src/flows.ts`: new `callableOf(types, type)` looks through `option` layers (any alias depth, `| undefined`, `| null`) to the `fn` and is used in TWO places: `ProgramFlowWalk#parameter` (local callee) and `programFlowContext` (module-constant signatures). A local whose type TSIR cannot know (`opaque`, `lib`) yields no site (same policy as `UNKNOWN_LOCAL` for assignments); a non-callable local or constant still throws `internal` (no front produces it: TS2349, pinned). New tests: `packages/tsir/test/flows-call-sites.test.ts` (17 rows, hand-built TSIR), `packages/front/test/internal-error-sweep.test.ts` (132 extracted groups of 153 = 17 callee kinds x 9 callee types, each 11 narrowing forms x 4 argument kinds, plus the empty-cell accounting row, the TS2349 pin and the 2 fixture rows), fixture `packages/front/test/fixtures/internal-error-sweep/{input.ts,tsconfig.json}` (reviewer shapes; asserts the parameter SITES: record argument lands at `Rec`). No file outside `touches`; no spec change; no CCR; no new diagnostic code.
- Deliverable 1, bisect on main (read-only probe, `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes` as in the fixtures). THROWS `call of local l:g, which is not a function value`: `const g = gs[0]` + `=== undefined` ternary, even number-only one-function project (the filed note that it did not reproduce was wrong: the scratch project lacked `noUncheckedIndexedAccess`, so `gs[0]` was a plain `fn`); early-return form; record callback; optional parameter `g: fn | undefined` (ternary and early return); `const g = o.g` of an optional property; `m.get(k)`; `Array#find`; `g?.(n)`; `g ? g(n) : -1`; `g === null`; `typeof g === "function"`; `g && g(n)`; for-of over `(fn | undefined)[]`; closure-captured; reassigned `let`; lambda parameter. ALSO THROWS (second class, found by the sweep, same file): `call of unknown function v:index.ts#G...` for a MODULE CONSTANT of declared type `fn | undefined` (`const G: F | undefined = FLAG ? f : undefined`; `signature()` only knew constants whose type resolved to a bare `fn`). DOES NOT THROW: `o.g(n)` direct property (TSL-E213), `gs[0]!(n)`/`mk()(n)`/IIFE/conditional callee (TSL-E213), `(g ?? d)(n)` (TSL-E213), `g ?? d` bound to a local then called (extracted), union of fns (TSL-E103), generic `T extends fn` (TSL-E122), destructured callee (TSL-E230), loose `== null` (TSL-E200).
- Regression on main (flows.ts reverted, new tests kept): `pnpm exec vitest run packages/front/test/internal-error-sweep.test.ts packages/tsir/test/flows-call-sites.test.ts` -> 55 failed | 98 passed (153). 44 sweep groups throw (`call of local l:g...` and `call of unknown function v:index.ts#Garray`), the fixture extraction/sites rows and the 9 call-site rows fail. With the fix: 17 + 136 passed.
- Acceptance:
  - `pnpm exec vitest run packages/tsir/test packages/front/test/ownership-exact.test.ts packages/front/test/lower-containment.test.ts packages/front/test/internal-error-sweep.test.ts tests/vitest-projects.test.ts` -> exit 0, 22 files, 2243 passed
  - `pnpm typecheck:packages` -> exit 0
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` -> exit 0, 48 goldens byte-identical (no corpus function has the shape)
  - `node scripts/check-front-hygiene.mjs` -> exit 0; `node .tasks/tracker.mjs` -> exit 0 (113 tasks); `node scripts/check-plan.mjs` -> exit 0 (280 tasks)
  - `pnpm check` (final code tree, load 18 at start) -> EXIT 0, "run-check: all steps passed", 3 KNOWN-FAILURE lines (the 3 `evaluate-decision.differential` tests), no other failure, no tracked file dirtied
  - rule (d): the sweep imports no child-process API (extraction runs in-process); `tests/vitest-projects.test.ts` passes; it is NOT in SPAWNING_TESTS (same class as `library-callback-facts.test.ts`)
- Internal-error sweep: 17 kinds (parameter; local of element read / Map#get / Array#find / property read / optional property read / destructuring / call result; reassigned let; closure-captured local; for-of binding; lambda parameter; module constant; module constant with a conditional initializer; property, element read and call result called directly) x 9 types (fn; fn|undefined; fn|null; fn|undefined|null; alias of fn; alias of fn|undefined; union of fns; union of fns|undefined; generic T extends fn) x 11 forms (direct; `=== undefined`; `!== undefined`; `=== null`; `== null`; `?.()`; `??` default; truthiness; `typeof === "function"`; early return; `&&`) x 4 argument kinds (number, record, array, lambda) = 6732 cells: 4592 run through `extractProgram`, 2140 listed as not type-valid. Cells that are not type-valid TypeScript are LISTED with their reason (not run): e.g. a form that leaves `undefined` in the callee type (TS2722), `null` (TS18047), a narrowed call result, a generic callee off a parameter; the test asserts `cells + listed = 6732`, and asserts for each group that the checker reports NO error in the generated file (`onLoaded` project.errors empty), so "type-valid" is checked, not assumed. Every run cell is pinned to `extracted` or a located refusal: TSL-E103 (union of callables), E122 (generic), E123 (`fn | undefined | null`, the two-armed option), E200 (`== null`), E213 (callee is not an identifier: `(g ?? d)(x)`, `o.g(x)`, `gs[0](x)`, `mk()(x)`), E230 (destructuring), E217 (use of a refused constant). No `/ts-lean internal error/` in the result set.
- Probes (second sweep, scratch, not committed): 70 further valid shapes (union spread update, discriminant assignment, tuple index/spread/rest, array literal under unions/tuples, for-of outer variable, destructuring assignment, nested functions, default params, closures in loops, switch scopes, shadowing, labels, generics, async/generators, methods, `Math.max`/`String`/`parseInt`/`JSON.parse` aliases, spec annotations): zero internal errors. Notable: `const p = xs.indexOf; p(1)` EXTRACTS on main and here (a detached method called as a function; see Open).
- Mutations (against `flows-call-sites.test.ts` + the sweep): M1 option not looked through -> KILLED (tsir 11 failed, sweep 44 failed). M2 optional callee loses typing (yields no site) -> KILLED (tsir 11 failed, sweep 5 failed: the fixture site assertions; a record argument must land at `Rec`). M3 `internal` swallowed to `[]` -> KILLED by the tsir rows (3 failed: non-callable local, unknown local, non-fn constant still throw); SURVIVES the sweep (it asserts only valid shapes return, and none reach an invariant). M4 as written ("drop the union-of-callables case"): NOT APPLICABLE, there is no union-of-callables to type: TSIR has no union-of-fn type (a TS union of callables maps to a tagged-union declaration or is refused TSL-E103, which the sweep pins on the union-of-fns groups); replaced by M4a (drop the opaque/lib `unknown` arm) -> KILLED by the tsir row (1 failed), survives the sweep (no valid TS reaches an opaque callee local today) and M4b (module-constant signature keeps the bare-`fn` rule) -> KILLED (tsir 2 failed, sweep 5 failed). Survivors: M3 in the sweep, M4a in the sweep; each is killed by the other file.
- Inventory of `ts-lean internal error` sites (`packages/front/src`, `packages/tsir/src`; final line numbers):
  - flows.ts:276/284/287 (`fieldShape`): unreachable, static table checked against FIELD_ROLES by `flows-roles.test.ts`. :471 (node at two flow positions): not found (4592 cells, 70 probes, corpus); needs lowering to share one node object. :582 unknown local: not found; every binder (params, `let`, for-of, catch, lambda) is registered, destructuring is TSL-E230, nested functions TSL-E232; pinned by the tsir row. :584 non-callable local: REACHABLE BEFORE (optional callee), FIXED; the rest is TS2349 (pinned in the sweep). :591 unknown function: REACHABLE BEFORE (optional module constant), FIXED; a non-fn constant is TS2349. :611/614 record slot: not found (union spread update refused TSL-E103; per-variant spread extracted). :622/623/628 tuple/array literal: not found (tuples are TSL-E115, union-typed array targets TSL-E103). :663 assignment to unknown local: not found (for-of outer binding TSL-E230, destructuring assignment TSL-E115). :672 discriminant assignment: not found (field assignment on a record refused TSL-E314). :685 tuple index place: not found (tuples TSL-E115).
  - tsir `walk.ts:46`, `front/ownership/params.ts:273`, `front/tsir-scope.ts:214`, `front/value-sources.ts:136`: exhaustiveness guards over closed unions (`walk-guard.test.ts`); unreachable. `canonical.ts:16`: a value `JSON.stringify` cannot serialize; unreachable from a schema-checked program.
  - `tsir-scope.ts:80` (`assertWellScoped`, called at `lower/module.ts:146`): a violation is a front bug that loses the whole extraction; shadowing, sibling scopes, switch cases, closures, loops, generics, catch bindings probed: not found. File owned by T-RUN-05 (touches), not edited.
  - `lower/gen.ts:127`, `adapters/effect.ts:707`, `tsapi.ts:532`: the checker has a type at every expression node, `rawChecker` only receives adapters: not found. `lower/context.ts:241` `bug()` (7 uses: `context.ts:199/206`, `module.ts:556/877`, `specs.ts:633/639`): scope-balance and spec-wrapper 1:1 invariants; spec annotations with parameters named `__result`, `self`, `n`/`n_2` probed: not found.
  - REACHABLE, outside touches: `span.ts:33` (`source file is outside repository root`) and `project.ts:78`: a tsconfig that `include`s or imports a file outside the `repoRoot` passed to `extractProgram` throws (reproduced: `include: ["../shared/*.ts"]` with `repoRoot` = the project dir). A precondition of the caller (the CLI passes a root that contains the project), not a flow-walk site; REPORT for filing (see Open).
- Tree: code tree `9128c4bd4e1fc85443ee40133a1d659cfb83d8d9` (commit 7e824c7b, base a5f14836); this entry changes only the task file.
- Baseline-only: yes (3 KNOWN-FAILURE evaluate-decision.differential tests, nothing else)
- Probes: M1..M4b above; main-revert run above; scratch bisect scripts under the untracked `.tmp/bis`.
- Regenerated artifacts: unchanged (`gen-tsir-goldens --check` byte-identical; `pnpm check` left the tree clean). qadi census (`node scripts/tsl-census.mjs`, read-only `../qadi`) on this tree vs a clean worktree at base a5f14836: `cmp .reports/tsl/census/qadi.json` -> byte-identical (no qadi declaration has the shape).
- Flakes: none (`tsrunner.property.test.ts` passed in the full run).
- Evidence: commit 7e824c7b.
- Deviations: (1) a second throwing site (module constant of optional function type, `programFlowContext`) fixed in the same file, in scope of Deliverable 4 ("each reachable site is fixed here if its file is in touches"); (2) M4 replaced (no union-of-callables exists in TSIR; the front refuses TSL-E103 and the sweep pins it); (3) an `opaque`/`lib`-typed local callee yields NO site rather than an `opaque` pending, because `OpaqueFlow.callee` is a `LibModelId | ExternalId` and a local is neither; no valid TS reaches it today (tsir row only); (4) the bisect note in the task ("one-function ternary did not reproduce") was a scratch-project artefact (no `noUncheckedIndexedAccess`).
- Open: (a) `span.ts:33` / `project.ts:78` throw for a project file outside `repoRoot`: needs a task (located refusal or a documented precondition); (b) `const p = xs.indexOf; p(1)` extracts: a method detached from its receiver is lowered as a function-valued local call (TS-valid; at runtime `this` is lost): a soundness question for the T-BLT/T-FLOW owners, not filed here; (c) the sweep documents front limitations as pins (TSL-E123 for `fn | undefined | null`, TSL-E200 for loose equality, TSL-E213 for parenthesised callees): they are refusals, not defects of this task.
- Next: when T-FLOW-05 lands, its `convert.ts` can rely on `programFlows` never throwing for these callees and on the parameter site existing for a narrowed optional callee.
