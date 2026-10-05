---
id: T-FLOW-08
title: "lowerOpaqueCall: the one constructor of opaque call nodes always runs the resolved-signature relation"
phase: FLOW
lane: front
status: done
owner: claude-impl-FLOW08
claimed_at: 2026-10-05T04:13:27Z
size: S
priority: normal
depends_on: [T-CHK-05]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/opaque-call-guard.test.ts"
  - "packages/front/test/fixtures/opaque-call/**"
  - "packages/front/test/call-flows.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-10]
findings: [C01.8]
fulfils: []
relates: []
---

# T-FLOW-08 — lowerOpaqueCall: the one constructor of opaque call nodes always runs the resolved-signature relation

## Goal
Every library `libCall`, `extCall` and `new`, and every lowered Effect adapter call, is built by `lowerOpaqueCall`, which always runs the relation. The two hand-wired calls in `lower/expr.ts` go, and a source guard proves that no other file builds those node literals.

## Why
A library, external or adapter callee's parameters are not in TSIR. Only the checker's resolved signature knows them (ADR-EL-003), so the non-record relation for their arguments runs at lowering: `libraryCallFlowRefusal`, `lower/call-flows.ts:278`. But it is wired into `lowerCall` by hand, at two sites (C01.8):
- `lower/expr.ts:411`, after `lowerEffectCall`;
- `lower/expr.ts:439-442`, before the `new` / `lib` / `package` construction.

A new lowering path that builds a `libCall` or `extCall` can skip it, and T-P3-15's first review found exactly that class of miss (library, external and adapter arguments). There are eight other construction sites:
- `lower/expr.ts:449` (Map/Set constructors), `:497`, `:510`, `:514`;
- `lower/gen.ts:75`;
- `adapters/effect.ts:734, 822, 853, 942`.

D-02 Decision 7 makes one constructor the only way to build these nodes, so the relation cannot be bypassed.

## Findings addressed
- **C01.8**, fully. The relation runs by construction at every opaque call, and a source guard forbids building the node elsewhere.

## Decision
- **D-02 Decision 7:**
  - every `libCall`, `extCall` and `new` whose callee origin is `lib` or `package`, and every Effect adapter call that lowers, is built by a single function in `lower/call-flows.ts`, `lowerOpaqueCall(ctx, node, …)`;
  - it always runs the resolved-signature relation before it returns a node;
  - the two hand-wired calls in `lower/expr.ts` go;
  - the relation keeps its current coverage: unions, iterable-likes, strings, Maps, array-likes, tuple elements, call signatures, index signatures.
- **D-02 FLOW-08 row:** "a test that every construction path goes through it (source guard: `k: "libCall"` / `k: "extCall"` object literals appear only in `call-flows.ts`)".
- **D-10 §7:**
  - `lower/call-flows.ts` order: SRC-02 → CHK-02 → CHK-04 → **FLOW-08** → FLOW-11;
  - `lower/expr.ts`: BUG-05 → CHK-04 → **FLOW-08** → BLT-03 → BLT-05 → BLT-06 → BLT-08;
  - `adapters/effect.ts`: CHK-05 → **FLOW-08** → BLT-03.

  So this task builds on the adapter-migrated `call-flows.ts` (no raw checker, `mapTypeDetached` instead of `withScratch`).

## Read first
- `packages/front/src/lower/call-flows.ts`, as migrated by T-CHK-02 and T-CHK-04: `libraryCallFlowRefusal` and its relation helpers.
- `packages/front/src/lower/expr.ts`:
  - `lowerCall`, ~395–520 on `main` @ 87316129: the adapter branch at 411, the relation at 439–442, the Map/Set `new` at 444–456, the `libCall` at 497 and the `extCall`s at 510/514;
  - `lowerEffectCall`'s call site.
- `packages/front/src/lower/gen.ts:55-90`: the block-owner (`Effect.gen`) `libCall`. It has a source call node, and its argument is the program's own generator function.
- `packages/front/src/adapters/effect.ts`:
  - `portRead` (~725–740) is synthesized for `yield* Tag` and has **no source call arguments**;
  - 822, 853 and 942 are adapter calls with source arguments.
- `packages/front/src/lower/context.ts`: `refuseExpr`, `freshAssumption`, `LowerContext`.
- `packages/tsir/test/walk-guard.test.ts`: the source-scan helpers to copy for the guard.

## Deliverables
- **`packages/front/src/lower/call-flows.ts`:** `lowerOpaqueCall` (Interface).
  - `libraryCallFlowRefusal` becomes a private helper used only by it.
  - For a synthesized node (no source call, no source arguments: `portRead`), the constructor takes the explicit `{ synthesized: "<reason>" }` form. The relation is vacuous there, since there is no argument, and the reason is recorded in the call.
- **`packages/front/src/lower/expr.ts`:** every `libCall`/`extCall`/library-`new` literal is replaced by `lowerOpaqueCall`, and the hand-wired relation calls at 411 and 439–442 are removed.
- **`packages/front/src/lower/gen.ts`:** the block-owner `libCall` is built by `lowerOpaqueCall` with its source call node.
- **`packages/front/src/adapters/effect.ts`:**
  - the four literals are built by `lowerOpaqueCall`: `portRead` with `{ synthesized: "yield* Tag port read" }`, the others with their source call node;
  - `lowerEffectCall` returns what `lowerOpaqueCall` returns, and `expr.ts` stops wrapping it.
- **`packages/front/test/opaque-call-guard.test.ts`** (new):
  - **(a) Source guard.** Over `packages/front/src/**/*.ts` with comments blanked, the object-literal openings `k: "libCall"` and `k: "extCall"` occur only in `lower/call-flows.ts`. Type positions such as `Extract<TsirExpr, { k: "libCall" | "extCall" }>` are not constructions: the regex matches the value form `{ k: "libCall",`, not `{ k: "libCall" |`.
  - **(b) Behaviour.**
    - The T-P3-15 probes that go through each path are still refused with a located TSL-E305: the library method, the library `new` (`new Map<string, Len>(m)`), the external, and the adapter call (`fixtures/ownership-exact/effect/`).
    - A synthesized `portRead` node carries no relation finding.
  - **(c) Non-vacuity.** The detector flags a synthetic source with a second construction.

## Interface
```ts
// packages/front/src/lower/call-flows.ts
export type OpaqueCallSite =
  | { readonly call: Node }                         // a CallExpression / NewExpression / adapter call node with source arguments
  | { readonly synthesized: string }                // no source call (yield* Tag): the relation is vacuous; the reason is required
export type OpaqueCallNode =
  | Omit<Extract<TsirExpr, { k: "libCall" }>, "span">
  | Omit<Extract<TsirExpr, { k: "extCall" }>, "span">
/** The only constructor of `libCall` / `extCall` nodes. Runs the non-record relation between every source argument
 *  and the checker-resolved parameter type; returns the node (with its span) or a located TSL-E305 refusal. */
export function lowerOpaqueCall(ctx: LowerContext, site: OpaqueCallSite, node: OpaqueCallNode, at: Node, describe: string): Lowered
```
- **Invariant:** no `libCall`/`extCall` node is created anywhere else in `packages/front/src`.
- **Error mode:** the relation's finding is returned as the refusal. It is never thrown and never ignored.

## Instructions
1. **Check prerequisites.** Check that T-CHK-05 is `done`, and therefore T-CHK-04 and T-CHK-02: `call-flows.ts` is on the adapter and `withScratch` is gone. Re-read `lowerCall` as merged, since line numbers moved.
2. **Write `lowerOpaqueCall`** around the existing relation. Keep the relation's messages byte-identical (goldens and tests match them).
3. **Replace the constructions one path at a time.** Run `pnpm vitest run packages/front/test/ownership-exact.test.ts packages/front/test/adapter-effect.test.ts` after each. Order:
   1. `expr.ts:497`, `510`, `514`;
   2. the Map/Set `new` at `449`;
   3. `gen.ts:75`;
   4. `effect.ts`;
   5. last, remove the two hand-wired calls.
4. **Write `opaque-call-guard.test.ts`** (a)–(c), red first. Before step 3 completes, the guard must list the remaining literal sites; record that output in the handoff.
5. **Gates:**
   - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, expected byte-identical: the relation now also runs on `gen.ts`'s block owner and on adapter paths where it may not have run before. Any new refusal is either a real flow (justify it with a Node witness) or a relation bug (fix it).
   - `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/front/test/opaque-call-guard.test.ts`.
- **Deleted:** none. The relation's behavioural tests (T-P3-15 probes in `ownership-exact.test.ts`, and `call-flows.test.ts` from T-CHK-04) stay.
- **Kept unchanged (regression guards):**
  - `packages/front/test/ownership-exact.test.ts` (the library, external and adapter probes);
  - `packages/front/test/call-flows.test.ts` (T-CHK-04);
  - `packages/front/test/adapter-effect.test.ts`.

## Acceptance criteria
- [ ] Single constructor — `pnpm vitest run packages/front/test/opaque-call-guard.test.ts` → all pass, and its non-vacuity case flags a synthetic second construction
- [ ] No hand wiring — `rg -n "libraryCallFlowRefusal" packages/front/src` → only its definition and its call inside `lowerOpaqueCall`
- [ ] Probes unchanged — `pnpm vitest run packages/front/test/ownership-exact.test.ts packages/front/test/adapter-effect.test.ts packages/front/test/call-flows.test.ts` → all pass
- [ ] Goldens — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → byte-identical, or each change justified with a Node witness
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **Block owner (`Effect.gen`).** Its argument is a lowered generator of the program. The relation runs on it for uniformity, and must accept it: the generator function's type against `Effect.gen`'s parameter is not a non-record-into-record flow. If the relation reports something there, it is a relation bug; fix it, do not bypass.
- **`portRead` has no source arguments.** Use the `synthesized` form, never a dummy node.
- **Later tasks must keep using the constructor.**
  - T-BLT-03 (lowering from the catalogue) and T-BLT-06 (`libCall.form`, `tsir/0.3`) edit these same paths after this task. `lowerOpaqueCall`'s `node` parameter must accept the new `form` field when T-BLT-06 adds it: the `Omit<…, "span">` type follows the schema automatically.
  - The guard stops them from reintroducing a literal.
- **Messages are golden.** The relation's message text appears in goldens and tests. Moving code must not change it.

## Out of scope
- Making the relation total, so that no residual parameter goes unrelated: T-FLOW-11.
- Library argument sites in TSIR (exactness and translator): T-FLOW-04, T-FLOW-06.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T04:40Z · claude-impl-FLOW08 · in-progress → review
- Did: `lowerOpaqueCall(ctx, site, node, at, describe)` in `lower/call-flows.ts` is the only constructor of `libCall`/`extCall` nodes; `libraryCallFlowRefusal` is now private (called once, inside it). All 9 construction sites go through it (expr.ts: Map/Set `new`, facade libCall, two extCalls; gen.ts block owner; effect.ts: portRead with `{ synthesized: "yield* Tag port read" }`, Tag.use/useSync, port operation, Effect rows). The two hand-wired relation calls in `lowerCall` are gone; `lowerEffectCall` returns what the constructor returns. New `test/opaque-call-guard.test.ts` (a) source guard, (b) behaviour per path, (c) non-vacuity; new fixture `test/fixtures/opaque-call/` (facade `push`/`includes`/`filter` probes + record controls). `call-flows.test.ts` now reaches the relation through a local helper over `lowerOpaqueCall` (import-only change; every case unchanged). `qualifiedText` exported from expr.ts for the adapter's callee name. Relation messages untouched; no new `adapter` read, so the lower-panic scan/sweep needed no change.
- Acceptance:
  - red first: before the migration the guard listed the sites `adapters/effect.ts:724,812,843,932`, `lower/expr.ts:467,515,528,532` (+ `:449` Map/Set literal), `lower/gen.ts:74` (9 literals)
  - `pnpm vitest run packages/front/test/opaque-call-guard.test.ts` -> exit 0, 17 passed
  - `rg -n libraryCallFlowRefusal packages/front/src` -> only the definition and its call in `lowerOpaqueCall`
  - `pnpm vitest run packages/front packages/tsir` -> exit 0, 77 files, 5702 passed (includes ownership-exact, adapter-effect, call-flows, lower-panic)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` -> exit 0, 48 goldens byte-identical
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0
  - `node scripts/check-plan.mjs` -> exit 0 (only the by-design stale-tracker warnings on a branch); `node .tasks/tracker.mjs` exits 1 for the same stale-tracker reason on the branch (PROTOCOL §2), to be regenerated on main at merge
  - census: `node scripts/tsl-census.mjs` on the branch vs a clean main worktree -> `.reports/tsl/census/qadi.json` cmp identical (read-only ../qadi)
  - full `pnpm check` not run: the diff touches none of scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain, packages/tsir/src/schema.ts (PROTOCOL §7)
- Tree: `git rev-parse HEAD^{tree}` of the final commit; base 298eea58 (claim commit)
- Baseline-only: yes (no failures at all)
- Probes (mutations against opaque-call-guard.test.ts): M1 relation disabled in the constructor: killed (7 tests). M4 `Effect.*` row built with `synthesized`: killed. M5 raw `extCall` literal in expr.ts: killed (guard (a) and a probe). M6 facade libCall built with `synthesized`: killed (only after adding the facade fixture; the first draft let it survive). M8 Map/Set constructor with `synthesized`: killed. SURVIVOR M7: gen.ts block owner built with `synthesized` (relation skipped): survives. The relation is vacuous on a program's own generator by design (nothing to refuse; a finding there would be a relation bug), so there is no observable witness; the call still goes through the constructor and the guard proves it. Likewise `Tag.use` and the port operation have no reachable flow witness (not mutated).
- Regenerated artifacts: unchanged (TSIR goldens byte-identical; no corpus/digest input changed; census identical).
- Flakes: none (load < 11)
- Evidence: commits on tsl/T-FLOW-08-lower-opaque-call
- Deviations:
  1. Interface: `node` is `{ libCall: Omit<libCall,"k"|"span"> } | { extCall: ... }` (fields without the tag), not `Omit<TsirExpr,"span">`. With the specified shape every caller writes `{ k: "libCall", ... }`, so the D-02 source guard ("literals only in call-flows.ts") could not hold. Accepted: the constructor adds `k` and `span`, and T-BLT-06's `form` field still flows through `Omit` automatically.
  2. `call-flows.test.ts` (listed "kept unchanged") needed an import change because the helper is now private; cases unchanged. Added it and the new fixture dir to `touches`.
  3. Order of refusals: the relation now runs at construction, after receiver lowering and after the `new` shape decision. A `new X(args)` on a non-Map/Set library constructor now refuses with TSL-E205 without the relation's TSL-E305 first (both refused); census and 5702 tests show no outcome change. The `call` node of a service-class static accessor (adapter, user declaration) no longer runs the library relation (it is not an opaque node; its parameters are TSIR's and R-Exact's).
  4. T-FLOW-13 not dropped: the stale `structuralFlows` comment in call-flows.ts is untouched because `exact.ts#structuralFlows` is still alive and T-FLOW-13 also depends on T-FLOW-04/11.
- Open: none new. T-BLT-03/06 must keep using `lowerOpaqueCall` (the guard enforces it).
- Next: reviewer: run the three mutation families above; no generator rerun needed beyond `--check`.

### 2026-10-05T07:00Z · claude-reviewer-FLOW08 · review → in-progress (changes requested)
- Did: reviewed a75ef86f against Deliverables/Out of scope/Pitfalls; re-ran every acceptance command; clean-base comparison; 19 mutations. Verdict: CHANGES REQUESTED, two findings (F1, F2), both about the guard and its tests; the production change itself is sound (see Soundness).
- Acceptance (re-run in the worktree, real exit codes):
  - `pnpm vitest run packages/front/test/opaque-call-guard.test.ts` exit 0, 17 passed
  - `pnpm vitest run packages/front packages/tsir` exit 0, 77 files, 5702 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (48 byte-identical); `gen-corpus-lean.mjs --check` exit 0 (129 byte-identical)
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (stale-tracker warnings only, by design on a branch)
  - `rg -n libraryCallFlowRefusal packages/front/src` -> definition (call-flows.ts:184) and its one call inside lowerOpaqueCall (:229)
  - census: `node scripts/tsl-census.mjs` on the branch vs a clean detached worktree of 298eea58 (read-only ../qadi): `.reports/tsl/census/qadi.json` cmp IDENTICAL
  - full `pnpm check` NOT run: bounce (PROTOCOL §9 step 5 runs it only for an approve)
- Soundness (old vs new, same inputs in base 298eea58 and branch): 89 tsconfigs (every packages/**/test/fixtures project, fixtures/ corpus, generality) x keepEffectComputations false/true = 178 lowering runs; outcomes AND all diagnostics (code, line, message) byte-identical except the new opaque-call fixture. Hand probes (effect service class with accessors, Tag.use, port op, rows, explicit and contextual Effect.gen, user calls) old vs new, both through lowering and through ownershipFindings: the only differing lowering result is the service-class static accessor call (deviation 3), see below.
  - Deviation 3a (`new X(args)` on a non-Map/Set library constructor: E205 without the preceding E305): both refuse; sound. Accepted.
  - Deviation 3b (accessor `call` node no longer runs the library relation): lowering used to refuse `Store.put(xs)` (xs: number[], param Len) with E305 and now lowers it, but the same program is refused E305 afterwards by the T-FLOW-04 programFlows parameter site in analyzeExactness (probe: `accessorFlow`, `accessorFlowNested` appear in exactness findings on the branch); net outcome identical. Accepted. (Only the lowering-level result differs, so any test that asserts the lowering-level E305 on an accessor call would see it; none exists.)
  - Newly checked path: the Effect.gen block owner now runs the relation. Tried explicit type args (`Effect.gen<never, Len>(function* () { return xs })`), contextual return, user call inside the body, inner flows: no new refusal, no over-refusal. The relation sees the generator function against `(resume) => Generator<...>`, whose type arguments it does not look into; the types are inferred from the argument, so no finding is reachable. M7 (block owner built as `synthesized`) is therefore truly unobservable today: accepted as a survivor. Pre-existing, not caused by this task and identical in base: `Effect.gen<never, Len>(function* () { return xs })` (array returned as an explicit `Len` result) is checked by neither the relation nor exactness; file under T-FLOW-11 / a new task if not already covered.
  - No previously-checked opaque path skips the relation: every lib/package origin in lowerCall ends in a lowerOpaqueCall (facade libCall, both extCalls, Map/Set new); the adapter libCalls (rows, Tag.use/useSync, port op) keep it; portRead has no source arguments.
- Probes (mutations; 19 run). Killed: M1 relation disabled (39 tests); M4 Effect row synthesized; M5 raw extCall literal in expr.ts (guard (a) + 12 probes); M6 facade libCall synthesized; M8 Map/Set synthesized; N7 relation skipped for extCall only (19); N8 refusal code E305->E304 (38); N9 span dropped (136); N5 literal in a .tsx file under packages/front/src; N6 literal in a new subdirectory of packages/front/src. SURVIVORS: M7 gen.ts block owner synthesized (accepted, unobservable, above); M9 port operation synthesized and M10 Tag.use/useSync synthesized (both survive the 4 relevant test files, and BOTH HAVE A WITNESS, F1); N1 `{ ...x, k: "libCall" }`, N2 `{ ["k"]: "libCall" }`, N3 `const KIND = "extCall"; { k: KIND }`, N4 `Object.assign({}, { k: "lib" + "Call" })`, N11 `k: "libCall" satisfies string`, N11b `{ model: "m", k: "extCall" }` (k last, no comma): the guard passes all six, F2 (N1, N11, N11b are realistic; N2-N4 are deliberate evasion); N7' literal in another package (packages/translate/src) survives by design (the deliverable scopes the guard to packages/front/src).
- Findings (changes requested):
  - [ ] F1 (tests): the handoff says Tag.use and the port operation have "no reachable flow witness". They do, at the lowering level (keepEffectComputations: true, as in the guard's own block-owner case), so M9/M10 must be killed. Witnesses (probe saved by the reviewer at tsl-T-FLOW-08/.tmp/review-probe-FLOW08.ts):
    - port operation: `interface Len { readonly length: number }; interface StoreShape { readonly put: (l: Len) => Effect.Effect<number> }; class Store extends Context.Service<Store, StoreShape>()("app/Store") {}; export const portOpFlow = (xs: ReadonlyArray<number>) => Effect.gen(function* () { const s = yield* Store; return yield* s.put(xs) })` is refused TSL-E305 at the argument ("argument 1 of s.put (number[]) into its parameter type Len"); with the port operation built as `synthesized` it lowers (status extracted) and the flow is NOT caught afterwards (portOpFlow is absent from analyzeExactness' findings).
    - Tag.use: `class Arr extends Context.Service<Arr, ReadonlyArray<number>>()("app/Arr") {}; export const arrUse = Arr.use((s: Len) => Effect.succeed(s.length)); export const arrUseSync = Arr.useSync((s: Len) => s.length)` is refused TSL-E305 ("argument 1 of Arr.use ((Len) => lib) into its parameter type Len at ...").
    Add these (plus a record control each) to fixtures/opaque-call/ and to guard (b), and re-run M9 and M10 (they must be killed). The portRead `synthesized` form and the block owner stay as argued.
  - [ ] F2 (guard): the regex `k\s*:\s*"libCall"\s*(?:,|as\b)` misses a literal whose `k` is the last property or is followed by `satisfies`/a closing brace (`{ ...base, k: "libCall" }`, N11b), and everything computed or indirect. Replace the regex with an AST scan (the typescript package is already in packages/front/node_modules): flag every ObjectLiteralExpression with a property named `k` (identifier, string literal, or a computed key that is a string literal) whose initializer, after unwrapping parentheses / `as` / `satisfies` / non-null, is the string literal `libCall` or `extCall`; keep the non-vacuity case and add the evasions N1, N11, N11b, N2 to it as must-flag samples. If AST scanning is judged out of scope, at minimum drop the `(?:,|as\b)` suffix and exclude type positions by a preceding `readonly`/`Extract<` context and say so in the handoff; the indirect forms (N3, N4) are then recorded as a known limit, with a one-line comment in the test.
  - [ ] F3 (nit, optional): the guard imports `withoutComments` from `packages/tsir/test/walk-guard.test.ts`, a test file, so vitest re-registers that file's 4 tests inside the guard (17 passed = 13 + 4). Move the helper to a non-test module or copy it (the task said "copy").
- Tree: 07af1795831aa1cea13c3ae24e374c73c526ca3b (HEAD a75ef86f); base 298eea58 (claim). main has moved (13750d4f): the approve path rebases and runs the full gate once.
- Baseline-only: yes (no failures)
- Regenerated artifacts: unchanged (goldens, corpus, census cmp identical)
- Flakes: none (load < 10)
- Evidence: commit of this handoff on tsl/T-FLOW-08-lower-opaque-call; probe .tmp/review-probe-FLOW08.ts in the worktree (untracked)
- Deviations: (1) accepted (node shape without the tag: needed for the guard to hold; T-BLT-06's form field flows through the Omit); (2) accepted; (3) accepted, see Soundness; (4) accepted.
- Open: pre-existing, outside this task: explicit-type-argument `Effect.gen<never, Len>` result flow unchecked (see Soundness); user-call/lowering-level asymmetry for accessor calls (only observable below exactness).
- Next: implementer: F1 and F2 (F3 optional), re-run the mutations M9, M10, N1, N11, N11b, then set status review. The reviewer re-runs steps 1-4 on the new diff, then rebases, runs the full gate once, and merges.

### 2026-10-05T08:30Z · claude-impl-FLOW08 · in-progress → review
- Did: F1 closed: new fixture `fixtures/opaque-call/effect/` (port operation `portOpFlow`, `arrUse`, `arrUseSync`, with record controls `portOpRecord`, `rulesUse`, `rulesUseSync`) and a guard (b) case (keepEffectComputations: true) asserting located E305 and the messages `argument 1 of s.put (number[]) …`, `Arr.use`, `Arr.useSync`. F2 closed: the regex is replaced by a comment-blanked token scan (key `k` as identifier, quoted or literal computed key; value `libCall`/`extCall` through parentheses and any continuation: `,` `}` `as` `satisfies`; string interiors ignored; type positions exempt: after `readonly`, followed by `|` or `;`, or inside a generic-argument `{ … }`). Deviation from the requested AST scan: the workspace's `typescript` is 7.0.2 (native), which exposes no JavaScript AST API (`ts.createSourceFile` is undefined), and a parser dependency would touch package.json/lockfile. Residual limits N3 (indirect tag) and N4 (`"lib"+"Call"`) are recorded in the test header. Non-vacuity now flags: plain, multi-line, `as const`, N1 spread-then-k-last, N2 computed key, N11 satisfies, N11b k last without comma, quoted key with parentheses; and ignores type positions, comments, strings, other tags. F3 closed: `withoutComments` is copied, no import of a test file (22 tests, no re-registered walk-guard tests). Rebased onto main 13750d4f (no tracker edits).
- Acceptance:
  - `pnpm vitest run packages/front/test/opaque-call-guard.test.ts` exit 0, 22 passed
  - `pnpm vitest run packages/front packages/tsir` exit 0, 77 files, 5707 passed
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0
  - `gen-tsir-goldens.mjs --check` exit 0; `gen-corpus-lean.mjs --check` exit 0
  - census: branch vs clean main worktree, `.reports/tsl/census/qadi.json` cmp IDENTICAL
  - full `pnpm check` not run (diff outside the §7 trigger list)
- Tree: `git rev-parse HEAD^{tree}` of the final commit; base main 13750d4f
- Baseline-only: yes
- Probes: killed: M1 (9 tests), M4, M5 (2), M6, M8 (2), M9 port operation as synthesized (1), M10 Tag.use/useSync as synthesized (1), and literals added to expr.ts in the forms N1 `{ ...x, k: "libCall" }`, N2 `{ ["k"]: "libCall" }`, N11 `satisfies`, N11b `{ model: "m", k: "extCall" }` (each by guard (a)). Survivor: M7 block owner as synthesized (accepted by review, unobservable). N5-N9 (production-side relation/span/code mutations) were not re-run because the production files are unchanged since the reviewed commit; the rebase did not touch them.
- Regenerated artifacts: unchanged
- Flakes: none (load < 8)
- Evidence: commits on tsl/T-FLOW-08-lower-opaque-call
- Deviations: 5. The guard is a token scan, not an AST scan (reason above); accepted limits N3/N4.
- Open: the pre-existing `Effect.gen<never, Len>(function* () { return xs })` hole noted by the reviewer is untouched (to be filed separately).
- Next: reviewer: re-run steps 1-4 and the full gate once after the final rebase.

### 2026-10-05T08:00Z · claude-reviewer-FLOW08 · review → in-progress (changes requested, round 2)
- Did: reviewed 93bd221f (rebased on main 13750d4f). F1 and F3 verified closed; F2 NOT closed: the token scan still has a silent blind spot found in the tree as it is today (G1).
- Verified: M9 and M10 now killed by guard (b) (1 test each); M1 (9 failed), M4, M6, M8, M5, N7, N8 killed; N1, N2, N11, N11b now killed (guard (a)); N9 killed by the broader set (survives only with the guard file alone); M7 survives as before (accepted, unobservable). Guard file alone: 22 passed.
- Findings:
  - [ ] G1 (guard, blocking): the scan's string tracking (`withoutComments`, `stringInteriors`) has no notion of regex literals. packages/front/src/lower/module-init.ts:1167 has `/^[^=()[\]`{};]*$/`; the backtick opens a template literal to the scanner, which blanks code until the next backtick. Mutation N12: `export const stray12 = { k: "libCall", model: 1 }` placed right after that function in module-init.ts: guard passes (22 passed). So the guard is already degraded on a real file, and a regex with a quote (`/"/`, `/'/`) does the same (probe: a construction after `const r = /"/` is missed). Fix: replace the two ad-hoc passes with one small tokenizer that handles line/block comments, '/" strings, template literals with nested `${ … }`, and regex literals (a `/` starts a regex when the previous significant token is not an identifier, number, `)` or `]`), then match on the token stream; and make the test fail loudly if the tokenizer ends a file inside a string/template/regex or with unbalanced `${`. Add must-flag samples: a construction after `/``/`, after `/"/`, inside a template interpolation (`\`a ${ ({ k: "libCall", m }) }\``), and the N12 shape.
  - [ ] G2 (guard, should fix with G1, cheap): `k: c ? "libCall" : "extCall"` is not flagged (any value expression containing the tag string before the next `,`/`}` at depth 0 should be). Shorthand `{ k }` / `k: KIND` (N3) stay documented limits.
  - Judgment on the deviation: a hand-written scan is acceptable in principle. No parser is usable: workspace typescript is 7.0.2 native (createSourceFile undefined), no acorn/@babel/parser/esbuild/tsx is a declared dependency anywhere (only rolldown/oxc as vite-transitive packages, undeclared and not resolvable under pnpm strictness), and nothing in scripts/ or packages/ imports a JS parser. So the scan stays, but only with a real tokenizer (G1).
  - Observed and accepted (loud, not silent): the type-position exemption over-flags a single-property type `{ k: "libCall" }` in a parameter/return type or a property type without a trailing `;` (e.g. `interface A { k: "extCall"\n ext: string }`); this fails the guard loudly, so it cannot hide a construction. Not blocking.
- Tree: 0eedcd078c62dec2d497a3cd8a05298ff17eea1d (HEAD 93bd221f); base main 13750d4f. Full `pnpm check` not run (bounce).
- Baseline-only: yes. Regenerated artifacts: unchanged. Flakes: none.
- Next: implementer: G1 (+G2), re-run N12 and the new samples, set status review. The reviewer then re-runs steps 1-4, runs the full gate once, and merges.

### 2026-10-05T10:00Z · claude-impl-FLOW08 · in-progress → review
- Did: G1: the guard's scan now runs over a real tokenizer `lex` (comments, quoted strings, templates with recursive `${ … }`, regex literals with classes; `/` is a regex unless the previous significant token is a non-keyword identifier, number, string, template, regex, `)` or `]`, or a `!` that follows one of those (non-null assertion); after `}` it is read as a regex, and a wrong guess on a division hits a newline inside the "regex" and throws; a `${` token is emitted so a regex right after an interpolation start is recognised). `lex` THROWS on a file that ends inside a string, template, regex, block comment or interpolation. New test: the tokenizer follows every `packages/*/src` .ts file to its end. G2: the value expression of `k:` is scanned up to its `,`/`;`/closer, so `c ? "libCall" : "extCall"`, `as`, `satisfies` and parentheses all count; shorthand `{ k }`, `k: KIND` and built tags are documented limits in the header, as are the over-flagged single-property object type in a parameter/return position and an interface member with k last and no `;` (not cheap to exempt without types). Samples that must flag: plain, multi-line, as const, N1, N2, N11, N11b, quoted+parens, conditional, after a backtick regex (N12 shape), after `/"/`, after `/'/`, inside a template interpolation, after a nested template, after a division. Must ignore: divisions, `a / b / c`, `v[0]! / v[1]!`, regex with a class, regex right after `${`, templates with quoted tags, type positions, comments, other tags. Unterminated sources throw.
- Acceptance:
  - `pnpm vitest run packages/front/test/opaque-call-guard.test.ts` exit 0, 32 passed
  - gates below (second block)
- Tree: `git rev-parse HEAD^{tree}` of the final commit; base current main
- Baseline-only: yes
- Probes: killed: N12 in situ (a construction placed right after the backtick-regex function in `lower/module-init.ts`), M1 (9), M4, M5 (2), M6, M8 (2), M9, M10, and literals in expr.ts: N1, N2, N11, N11b and the conditional `k: c ? "libCall" : "extCall"`. Survivor: M7 (block owner as synthesized; unobservable, accepted).
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commits on tsl/T-FLOW-08-lower-opaque-call
- Deviations: guard is a hand-written tokenizer scan, not an AST scan (accepted in principle by the reviewer).
- Open: the `Effect.gen<never, Len>` hole stays to be filed separately.
- Next: reviewer: re-run steps 1-4 and the full gate once.

### 2026-10-05T07:30Z · claude-reviewer-FLOW08 · review → done
- Did: round 3 review of 9e0d8d98 (G1 real tokenizer, G2 whole-value scan), rebased onto main 7565f69d (T-CHK-07 landed: same package), merged ff-only.
- Acceptance (real exit codes, before and after the rebase):
  - guard `opaque-call-guard.test.ts` 32 passed; `pnpm vitest run packages/front packages/tsir` exit 0, 77 files, 5717 passed (pre-rebase); post-rebase guard + call-flows + front-hygiene exit 0
  - `gen-tsir-goldens --check` exit 0 (48); `gen-corpus-lean --check` exit 0 (129); `pnpm typecheck:packages` exit 0; `check-front-hygiene.mjs` exit 0; `check-plan.mjs` exit 0; `rg libraryCallFlowRefusal packages/front/src` -> definition + one call in call-flows.ts
  - census `qadi.json` cmp identical to a clean base worktree (read-only ../qadi)
  - full `pnpm check` on the rebased tree (HEAD tree 612f5a1442762399d43ac0fce60d04977208f4a4): exit 0, "all steps passed", exactly 3 KNOWN-FAILURE lines (tests/differential/evaluate-decision.differential.test.ts, INV-QD-018 x3); load < 10. An earlier full run on the pre-rebase tree also exit 0 with the same 3.
- Tokenizer judgment: accepted. 27 hand probes (division after `}`, `)`, `a++ / b`, chained division, regex after return/typeof/case/=>/${, template in a regex class, `/*` in string and regex, `<!--`, unicode escapes, #private, numeric separators, `?.[`, nested templates, JSX text) all behave (a wrong regex guess on a division throws loudly at the newline; same-line wrong guesses lex benignly). I lexed 611 files (packages, scripts, tests, src; .ts/.tsx/.mjs/.js) with the guard's `lex`: 0 failures, so extending the all-files test beyond packages/*/src .ts is not needed. Residual limits (documented): `{ k }`, `k: KIND`, built tags; loud over-flagging of single-property object types.
- Probes (mutations): killed M1, M4, M5, M6, M8, M9, M10, N1, N2, N8, N9, N11, N11b, N12 (in situ after the backtick-regex function), N13 (ternary tag). Survivor: M7 (gen.ts block owner as synthesized; unobservable by inference, accepted). Round 1/2 N5/N6/N7 killed earlier; translate-package literal survives by design.
- Tree: 612f5a1442762399d43ac0fce60d04977208f4a4. Baseline-only: yes. Regenerated artifacts: unchanged. Flakes: none.
- Deviations: all accepted (node shape, call-flows.test import, refusal-order 3a/3b sound via programFlows, T-FLOW-13 kept, token scan instead of AST, justified: no usable parser). Pre-existing Effect.gen explicit-type-argument hole is filed by the coordinator as T-FLOW-18.
- Open: none new.
