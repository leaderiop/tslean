---
id: T-FLOW-06
title: "Library flow facts from the built-in catalogue: library callbacks are converted and checked on both sides"
phase: FLOW
lane: front
status: review
owner: impl-T-FLOW-06
claimed_at: 2026-10-05T12:17:47Z
size: M
priority: normal
depends_on: [T-FLOW-04, T-FLOW-05, T-BLT-01, T-BLT-05, T-CHK-06, T-P2-55, T-BLT-17]
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/tsir/src/builtins/flow-facts.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/es/**"
  - "packages/tsir/test/builtins-flow-facts.test.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/library-args.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "packages/front/test/library-callback-facts.test.ts"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "vitest.config.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/library-callback-flows.test.ts"
  - "packages/translate/test/fixtures/library-callback-flows/**"
  - "lean/TsLeanCorpus/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-03, D-10, D-11]
findings: [C01.4, C01.6]
fulfils: [T-P2-57]
relates: []
---

# T-FLOW-06 — Library flow facts from the built-in catalogue: library callbacks are converted and checked on both sides

## Goal
`packages/tsir/src/builtins/flow-facts.ts` implements `LibraryFlowFacts.parameterTypes` from the catalogue's callback facts. Front exactness drops the interim provider, and the translator converts library callbacks. T-P2-57's library probes (`pMapTyped`, `pFnValue`, `qReduce`) convert and agree with Node, which completes T-P2-57.

For each probe, the outcome is one of two:
- it converts, builds and agrees with Node;
- it is refused with a located TSL-E305 where the flow widens a non-exact value, which is the sound outcome ADR-EL-012 requires.

## Why
After T-FLOW-04 and T-FLOW-05, library calls are the last place where exactness and the translator see different things (C01.4, C01.6):
- **Exactness** uses `interimLibraryFlowFacts`. T-FLOW-04 moved it from `libraryFlows` into `exact.ts`, and T-BLT-02 re-keyed it on catalogue callback facts.
- **The translator** uses `NO_LIBRARY_FACTS`: every library argument is opaque and never converted.

So T-P2-57's three library shapes still emit ill-typed Lean:
- `rs.map<NotedRule>((r) => r)[0]?.note`;
- `rs.map(hFn)` with `hFn: (n: NotedRule) => …`;
- `rs.reduce<NotedRule>((acc, r) => r, seed)`.

D-02 Decision 4 names the production adapter: one `LibraryFlowFacts` built from D-03's rows, importable by both packages.

## Findings addressed
- **C01.4** (rest): library argument flows have one typing, the catalogue's, read by both exactness and the translator.
- **C01.6** (rest): the library shapes of T-P2-57 convert or are refused with a located code; the whole of T-P2-57 is delivered (`fulfils`).

## Decision
- **D-02 Decision 4:**
  - production `LibraryFlowFacts` = rows;
  - a callback argument's parameter type is a `fn` calling type (`rs.map<NotedRule>(r => r)` on `rs: readonly Rule[]` gives `[fn(Rule, num, readonly Rule[]) → NotedRule]`);
  - it is reachable from both `front` and `translate`.
- **D-10 §2:** `packages/tsir/src/builtins/flow-facts.ts` is the production `LibraryFlowFacts`, owned by T-FLOW-06, under the `@ts-lean/tsir/builtins` subpath (no `node:` import).
- **D-03 "The D-02 contract":** `CallbackFlow`/`FlowSource` are defined by the catalogue. A fact D-02 needs that is not listed "is added as a catalogue fact … never a new side table".
- **D-10 §10:** T-FLOW-06 is the single owner of T-P2-57 (paired claim and paired merge, D-01 §3).
- **D-10 §6:** the translator column is … T-BLT-07 → **T-FLOW-06** → T-BLT-08 ….

## Read first
- `packages/tsir/src/builtins/catalogue.ts` and `es/*.ts` (T-BLT-01):
  - `BuiltinFacts.callbacks: readonly CallbackFlow[]` (`{ arg, params: FlowSource[], result: "result" | "resultElement" | "accumulator" | null }`);
  - `FlowSource` (`element`, `index`, `receiver`, `accumulator`, `key`, `value`, `result`);
  - `builtinCallOf(expr)`, `builtinRow`, `builtinRef`.
- `packages/front/src/ownership/exact.ts`: `interimLibraryFlowFacts` (T-FLOW-04, as re-keyed by T-BLT-02). It includes the **value-argument** flows `libraryFlows` had: the `reduce`/`reduceRight` seed goes to the accumulator; `concat` arguments go to the result array or its element.
- `packages/translate/src/convert.ts` (T-FLOW-05): the `fn` eta case, and the `parameter` rule.
- `packages/translate/src/translation.ts` (T-FLOW-05): the `programFlows({ modules }, NO_LIBRARY_FACTS)` call.
- `packages/translate/src/facade.ts` (T-BLT-07): the `FACADE` table. The facade's argument order is what a converted callback is passed in.
- `.plan/phases/P2-translator/tasks/T-P2-57-unconverted-record-flows-ill-typed.md`: the probes table and the acceptance ("refused with a located diagnostic or emits Lean that builds, with a test").
- `packages/translate/test/array-index-callbacks.test.ts` and its fixture: the Node-vs-Lean e2e pattern for callbacks (`mapIdxM`, `filterIdxM`, …).

## Deliverables
- **`packages/tsir/src/builtins/flow-facts.ts`** (new): `BUILTIN_FLOW_FACTS: LibraryFlowFacts`.
  - It resolves the call's row (`builtinCallOf`).
  - For each `CallbackFlow`, it builds the calling type `fn(params…) → result`. A `FlowSource` maps to a type as follows:

    | `FlowSource` | Type |
    |---|---|
    | `element` | receiver element (array `elem`; a homogeneous tuple's element; set `elem`; map `value`) |
    | `index` | `{ k: "num" }` |
    | `receiver` | the receiver's type |
    | `accumulator` | the call's `type` |
    | `key` / `value` | map key / value |
    | `result` | the call's `type` |

  - For the callback's result, `resultElement` maps to the call type's element, `result` and `accumulator` to the call's type, and `null` to the callback argument's **own** declared result (no result site).
  - Value arguments use the value-argument fact (below). Everything else is `undefined` (opaque).
- **Value-argument flows as a catalogue fact.** D-03's sketch had no fact for non-callback arguments; at the planner's request T-BLT-01 now carries `valueArgs` (the `reduce`/`reduceRight` seed, `concat`, `push`/`unshift`/`fill`/`splice` items, `Map#set`, `Set#add`, constructor iterables). This task consumes it. Only if T-BLT-01's `valueArgs` misses a member that `interimLibraryFlowFacts` types (a parity-test difference), extend the fact here rather than adding a side table:
  - add `valueArgs: readonly { readonly arg: number; readonly to: "accumulator" | "element" | "resultArrayOrElement" }[]` to `BuiltinFacts` in `catalogue.ts`;
  - fill it in `es/*.ts` for exactly the members `interimLibraryFlowFacts` types today;
  - extend it to every catalogued member whose non-callback argument lands in a slot of the receiver's or result's element type (the list, each with its ECMA-262 section, in the handoff).
- **`packages/tsir/test/builtins-flow-facts.test.ts`** (new):
  - parity: for every catalogued member and a synthetic call over array, tuple (homogeneous and not), map and set receivers, `BUILTIN_FLOW_FACTS.parameterTypes` equals `interimLibraryFlowFacts.parameterTypes`, except rows listed as intended differences, each with a reason (for example owner-aware behaviour after C03.4);
  - plus direct rows per `FlowSource`.
- **`packages/front/src/ownership/exact.ts`:** `interimLibraryFlowFacts` **deleted**; `analyzeExactness` uses `BUILTIN_FLOW_FACTS`.
- **`packages/front/test/ownership-exact.test.ts`:** tests that targeted the interim provider re-pointed at the production facts. Any outcome change is justified.
- **`packages/translate/src/translation.ts`:** `programFlows({ modules }, BUILTIN_FLOW_FACTS)`.
- **`packages/translate/src/convert.ts`:** any missing case the library sites need (for example a callback's calling type with an `index`/`receiver` parameter the value does not declare; see the arity pitfall).
- **Library `parameter` sites do not expand arity (extended 2026-10-05 under PROTOCOL §6.5 from the T-FLOW-05 review, `[claude-filer8]`).** T-FLOW-05's `convert.ts` applies `calling: true` at every flow site through `emitExpr`'s single `targetOf` application. That is right for a same-program call (the callee's declared parameter type is the callee's own calling type), and wrong for a library callback parameter: a 1-parameter callback `(n) => …` passed where the facts give the 3-parameter calling type `fn(element, num, receiver) → R` would be eta-expanded to three parameters, and Lean's facade (`mapM` versus `mapIdxM`, T-P2-30; the form fixed by `libCall.form`, T-BLT-06) then receives a function of the wrong type. Rule, to be implemented in `convert.ts` / `translation.ts` and pinned in `convert.test.ts`:
  - a `parameter` site of a `libCall` (or `extCall`) passes `calling: false` (the value is converted to the **value type** of the parameter, never padded to the calling type), or `emitExpr` derives `calling` from the callee kind (`libCall`/`extCall` false, `call`/`dynCall` true). The implementer picks one and records why; both are a single point, not a per-call-site flag;
  - a function value with **more** parameters than the target (an optional-parameter callback, `(a: number, b?: number) => …` passed where the target is `fn(number) → R`, or a 2-parameter callback against a 1-parameter library slot) is **refused TSL-E512** (conservative: it was ill-typed Lean before this task, and padding it silently would change the callee's arity; TS accepts it only through the optional-parameter rule, which the model does not represent). The refusal is located at the argument; no Lean is emitted for the declaration;
  - fewer parameters than the target is **not** eta-expanded to the calling type: the facade applies the callback to what the chosen form passes (Pitfalls, first bullet), so the callback keeps its own arity and only its parameter and result types are converted.
- **`packages/translate/test/convert.test.ts`:** rows for library callback conversions, and parity rows with `missingOnWidening`; plus the arity rows above (`calling: false` at a library `parameter` site; 1-parameter callback against the 3-parameter target stays 1-parameter; a callback with more parameters than the target is refused TSL-E512).
- **`packages/translate/test/library-callback-flows.test.ts`** + **`test/fixtures/library-callback-flows/**`** (new): the T-P2-57 library probes and their controls, end to end (extract → `translate()` → `lake env lean` → Node vs Lean).
- **`lean/TsLeanCorpus/**`:** regenerated; the diff classes are listed in the handoff.

## Interface
```ts
// packages/tsir/src/builtins/flow-facts.ts  (exported from "@ts-lean/tsir/builtins")
export const BUILTIN_FLOW_FACTS: LibraryFlowFacts
// parameterTypes(call): undefined when the id is not an ES built-in with a row (package / Effect adapter ids: opaque);
// per argument: a callback's `fn` calling type, a value argument's slot type, or undefined (opaque argument).
// Pure over TSIR types; no checker, no node: imports.
```

## Instructions
1. **Check prerequisites and the pairing.**
   - Check that T-FLOW-04, T-FLOW-05, T-BLT-01, T-BLT-05, T-CHK-06 and T-P2-55 are `done`, and that T-P2-57 is `todo`.
   - The claim commit sets **both** this task and `.plan/phases/P2-translator/tasks/T-P2-57-*.md` to `claimed` with the same owner (D-01 §3, PROTOCOL §5 paired claim).
   - If a `.plan` agent has claimed T-P2-57 meanwhile, a plan commit converts the edge to `depends_on` (D-01 §3).
2. **Value-argument fact.** Read `valueArgs` from T-BLT-01's catalogue. Write the parity test first; if it shows a member `interimLibraryFlowFacts` types that `valueArgs` misses, extend the catalogue fact (Deliverables): it is a catalogue fact, so no side table goes in `flow-facts.ts`.
3. **Implement `BUILTIN_FLOW_FACTS`.** Write the parity test against `interimLibraryFlowFacts` (import it from `../../front/src/ownership/exact.ts` in the tsir test only, before deleting it). Resolve every difference: either the new facts are right (owner-aware, for example `Map#forEach` versus `Array#forEach`, or a homogeneous tuple now typed) and the difference is listed, or the facts are fixed.
4. **Switch front exactness** to `BUILTIN_FLOW_FACTS` and delete `interimLibraryFlowFacts`. Run `pnpm vitest run packages/front/test/ownership-exact.test.ts`. The census gate is `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`; it must be byte-identical, or each change justified (expected: none; the interim and production facts agree on the corpus).
5. **Switch the translator** to `BUILTIN_FLOW_FACTS` in `translation.ts`.
   - Library callback arguments now carry sites. `emitExpr`'s single application converts them through `convert.ts`.
   - Check that the converted callback reaches the facade in the facade's argument order (`facade.ts`, T-BLT-07). A callback that needs no conversion stays byte-identical in the corpus.
6. **Probes** (`library-callback-flows/input.ts`). Record each actual outcome. Expected:

   | Probe | Shape | Expected outcome |
   |---|---|---|
   | `pMapTyped` | `rs.map<NotedRule>((r) => r)[0]?.note`, `rs: readonly Rule[]` | **refused TSL-E305**: the callback's result (`Rule`) widens to the result element `NotedRule`, and the lambda is not an exact value |
   | control | `ns.map<Rule>((n) => n)`, `ns: readonly NotedRule[]` | converts (narrowing, no absent field), builds, agrees with Node |
   | `pFnValue` | `rs.map(hFn)`, `hFn = (n: NotedRule) => n.note ?? "-"` | **refused TSL-E305**: the element `Rule` flows contravariantly into `NotedRule` |
   | control | `ns.map(hRule)`, `hRule = (r: Rule) => r.condition` | the 1-parameter value keeps its arity (library `parameter` site, `calling: false`: NOT expanded to the 3-parameter calling type), its parameter and result are converted, builds, agrees |
   | arity-1 (extended §6.5) | `xs.map((n) => n + 1)` and `xs.filter(isPos)` with `isPos = (n: number) => n > 0` against the 3-parameter callback slot | converts with the callbacks left 1-parameter (assert the emitted lambda/reference has one binder), builds, agrees with Node. Pre-fix control: the callback is expanded to `fun n _ _ => …` and Lean fails to elaborate against `mapM`/`filterM`; record the failure. |
   | arity-more (extended §6.5) | `xs.sort(cmp3)` with `cmp3 = (a: number, b: number, k?: number) => a - b` (a value with MORE declared parameters than the 2-parameter comparator slot; TS accepts it only through the optional-parameter rule), and the same shape for a 1-parameter-form slot (`xs.forEach`-style callback `(n: number, k?: number, extra?: number, more?: number) => …` against the 3-parameter calling type) | **refused TSL-E512**, located at the argument, no Lean emitted; code and path recorded. Conservative: the model has no optional parameters, the shape was ill-typed Lean before, and padding a default would differ from Node whenever the library supplies the extra argument. |
   | Node-vs-Lean (extended §6.5) | `arity-1` with several inputs, and the callback-with-fewer-parameters control `xs.map((n, i) => n + i)` (2-parameter value, 3-parameter target: keeps its own arity, the form is `mapIdxM`) | each converting row agrees with Node on every input; the refused `arity-more` row has no Lean (a refused declaration, never a divergent one) |
   | `qReduce` | `rs.reduce<NotedRule>((acc, r) => r, { condition: "a", effect: "b" })` | **refused TSL-E305** at the callback result. The seed literal alone would be exact. |
   | control | `ns.reduce<Rule>((acc, n) => n, { condition: "a", effect: "b" })` | converts, builds, agrees |
   | index callbacks | `mapIdxM` and `filterIdxM` rows with 2-parameter callbacks whose parameter types differ by declaration | convert, build, agree |

   A refusal is the sound outcome for a non-exact widening; converting instead would make Lean give `none` where Node returns the excess key. **If any probe converts where a refusal is predicted, stop:** that is a soundness bug in `missingOnWidening`'s `fn` variance or in the facts.
7. **Corpus and gates.**
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs`: list the diff classes (expected: none on today's corpus, whose callbacks already match the facade's types). Then `--check`.
   - DRT `pr`: 0 divergences.
   - `pnpm check`.
8. **Paired merge.** The reviewer re-runs T-P2-57's own acceptance commands (each of its five probes either refused with a located diagnostic or building under `lake env lean`, with a test). The merge sets both tasks `done`, with a handoff entry in each pointing at the other. T-P2-57's non-library probes are covered by T-FLOW-05's `flow-conversions.test.ts`: cite it.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/tsir/test/builtins-flow-facts.test.ts` (the facts per `FlowSource`; parity with the interim provider until its deletion, after which the parity cases are converted into direct expectations and the interim import removed);
  - `packages/translate/test/library-callback-flows.test.ts`;
  - new `convert.test.ts` rows.
- **Deleted (waste):**
  - the interim provider and every test that exercised it by name;
  - the parity scaffolding against the interim, once converted.
- **Kept unchanged (regression guards):**
  - `array-index-callbacks.test.ts`, `array-sort.test.ts`, `set-has.test.ts`, `callback-recursion.test.ts`;
  - the ownership-exact fixture probes;
  - `flow-conversions.test.ts` (T-FLOW-05);
  - `widening-flows.test.ts`, if T-FLOW-07 has not landed yet: it must stay green.

## Acceptance criteria
- [x] Paired claim — the claim commit sets T-FLOW-06 and T-P2-57 to `claimed` with the same owner (`git show <claim> --stat` lists both files)
- [x] Facts — `pnpm vitest run packages/tsir/test/builtins-flow-facts.test.ts` → all pass
- [x] Interim gone — `rg -n "interimLibraryFlowFacts|NO_LIBRARY_FACTS" packages/front/src packages/translate/src` → no match (`NO_LIBRARY_FACTS` stays exported from tsir for tests)
- [x] Probes — `pnpm vitest run packages/translate/test/library-callback-flows.test.ts` → all pass; the handoff lists each probe's actual outcome (refused with code and path, or converted and agreeing with Node)
- [x] Library callback arity (extended §6.5) — `pnpm vitest run packages/translate/test/convert.test.ts packages/translate/test/library-callback-flows.test.ts` includes: a library `parameter` site passes `calling: false` (or `emitExpr` derives it from the callee kind), a 1-parameter callback against the 3-parameter target is NOT expanded (the `arity-1` probe builds and agrees with Node), and a callback with more parameters than the target is refused TSL-E512 (the `arity-more` probe, with code and path in the handoff). Mutation: (A1) restore `calling: true` at library `parameter` sites -> KILLED by `arity-1`; (A2) pad the extra parameter with a default instead of refusing -> KILLED by `arity-more`; (A3) refuse a same-or-fewer-parameter callback -> KILLED by the controls. Each run and failing assertion recorded.
- [x] T-P2-57's acceptance — its five probes each refused with a located diagnostic or building under `lake env lean`, with a test (cite the test names)
- [x] Exactness unchanged on the corpus — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → byte-identical, or each change justified
- [x] Corpus — `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical after regeneration; diff classes listed
- [x] DRT — `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out "$(mktemp -d)"` → 0 divergences, 0 harness errors
- [x] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **Callback arity versus calling type.** The calling type lists everything the member passes (`element, index, array`). A callback value declaring one parameter must not be eta-expanded to three. The facade applies it to what it passes, and Lean needs the callback's type to match the facade's parameter type (`mapM` versus `mapIdxM`, T-P2-30). Check the chosen facade form (`libCall.form`, T-BLT-06) before converting: the form fixes which calling type applies.
- **`calling` is a property of the site, not of the value (§6.5 extension).** `convert.ts` is shared with T-FLOW-05, where `calling: true` is correct for same-program calls. Do not fix the library case by special-casing `fn` values inside `conversion`; the decision belongs at the `parameter` site's rule (library vs program callee), so a future library site cannot forget it.
- **Tuple receivers.** Since T-CHK-06 admits fixed tuples, a heterogeneous tuple has no single element type. `parameterTypes` returns `undefined` for its callbacks (opaque). The lowering relation (T-FLOW-08/T-FLOW-11) checks them against the resolved signature, and the translator does not convert them, so a type mismatch is a located refusal. Pin both in tests.
- **Effect and package ids are opaque here.** `pkg:effect/…` calls stay under the adapter (ADR-EL-016); `BUILTIN_FLOW_FACTS` returns `undefined` for them.
- **No side table.** A missing fact goes into the catalogue (D-03), never into `flow-facts.ts`. `flow-facts.ts` only maps catalogue facts to TSIR types.
- **Paired merge discipline.** T-P2-57 touches `packages/translate/test/**`, `exact.ts` and fixture paths. The paired claim makes this task the only writer. Never leave T-P2-57 claimed without this task.

## Out of scope
- Constructor forms (`new Map(m)`, `new Set(s)`) and their argument flows: T-BLT-08.
- The lowering-time relation's totality for opaque arguments: T-FLOW-11.
- Owner-aware callback facts themselves (C03.4): T-BLT-02. This task consumes them.

## Amendment (2026-10-05, `[claude-filer21]`): name tuples in `describeType`
- `describeType` in `packages/front/src/ownership/exact.ts` falls to `default: return type.k` and prints `tuple` for a tuple type. Add a `tuple` case printing `[A, B?, ...]` (members through `describeType`, optional element marked, `readonly` prefix) so exactness refusals name the type. Cosmetic: only refusal message text changes; update the message substrings of any test that asserts `tuple`, and add one case with a tuple-typed flow refused by exactness. No finding.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T15:10Z · impl-T-FLOW-06 · claimed → review (paired with T-P2-57)
- Did:
  - `packages/tsir/src/builtins/flow-facts.ts` (new, exported from `@ts-lean/tsir/builtins`): `BUILTIN_FLOW_FACTS`. It maps the catalogue row's `callbacks` and `valueArgs` to TSIR types and holds no fact of its own (no side table). The catalogue's T-BLT-01 `valueArgs` already covered every member the interim provider typed, so `catalogue.ts` and `es/*.ts` are untouched.
  - `exact.ts`: `interimLibraryFlowFacts` and its helpers deleted; `analyzeExactness` reads `BUILTIN_FLOW_FACTS`. `describeType` gained a `tuple` case (`readonly [A, B]`, the amendment) and the widening message names its target with `describeType` (it printed the kind: `to fn`, `to option`, `to array`).
  - Translator: `funs.ts` passes `BUILTIN_FLOW_FACTS` to `functionFlows`/`constantFlows` (the `NO_LIBRARY_FACTS` calls were in `funs.ts`, not `translation.ts`). `expr.ts#emitArgs` takes the callee kind: a `libCall`/`extCall` argument is emitted with `calling: false` (`ConversionOverride.calling`), a same-program `call` keeps `calling: true`. This is the single point the task asks for, per callee kind and not per call site.
  - `convert.ts#etaFunction`: a converted function's result is `f args >>= fun r => pure (conv r)` instead of the one-line `do let r ← f args; pure …`. The old form is a Lean layout error when `f` is a multi-line lambda (its continuation lines sit left of the `let` column), which every library lambda with a converted result is. `convert.test.ts` row updated.
  - `library-args.ts` (new): `libraryArgTypes(extCall)`, the argument types after conversion (the calling type, a function truncated to the value's own arity). `expr.ts` (emission) and `program.ts#externalUses` (the `External.lean` generator) both read it, so a signature-keyed external is still declared from the call site as emitted. Without it a converted callback or array argument would disagree with the external's generalised signature.
  - Tests: `packages/tsir/test/builtins-flow-facts.test.ts` (26), `packages/translate/test/library-callback-flows.test.ts` (5) + `fixtures/library-callback-flows/{input.ts,concat.ts,tsconfig.json}`, `convert.test.ts` (+10 rows), `vitest.config.ts` (SPAWNING_TESTS). Existing tests re-pointed: `ownership-exact.test.ts`, `library-callback-facts.test.ts`, `internal-error-sweep.test.ts`.
- Probes (each actual outcome):
  - `pMapTyped`: refused TSL-E305, `widening of a lambda expression to (Rule, number, Rule[]) => NotedRule reads \`(result).note\``.
  - `pFnValue`: refused TSL-E305, `widening of v:…#hFn to (Rule, number, Rule[]) => string reads \`(param 1).note\``.
  - `qReduce`: refused TSL-E305, `widening of a lambda expression to (NotedRule, Rule, number, Rule[]) => NotedRule reads \`(result).note\`` (the seed literal alone is exact).
  - Controls `pMapTypedControl`, `pFnValueControl`, `qReduceControl`: extracted, emitted, build, agree with Node (`lake env lean`, `#guard` rows).
  - `arity-1` (`arityMap`, `arityFilter`, `arityEvery`, `arityFold`): converted with the callback left 1-parameter (`mapM (fun (n : JsNum) => …)`, `filterM isPos xs`); Lean agrees with Node. Pre-fix control (mutation A1 below): `Application type mismatch` at the `mapM`/`filterM` arguments.
  - `arity-2 of 3` (`arityTwoMap`, `arityTwoFilter`, `arityFoldIdx`, `idxMap`, `idxFilter`): the index forms, own binders; agree with Node.
  - Equal arity with a converted parameter (`sortRules`: comparator declared at `Rule` over `NotedRule`): agrees with Node.
  - `arity-more`: `arityMoreSort` (`xs.slice().sort(cmp3)`) refused TSL-E512 `parameter at body[0].value.args[0]: (num, num, num | undefined) => num → (num, num) => num has no conversion`; `arityMoreSome` (4-parameter callback, `some`) refused TSL-E512 `parameter at body[0].value.args[0]: (num, num | undefined, num | undefined, num | undefined) => bool → (num, num, num[]) => bool has no conversion`. No Lean emitted; both run in Node.
  - `concatNarrow` (`concat` of another element type = the opaque external): the argument is rebuilt element-wise and the external's signature is declared from it; `concatWiden`: refused TSL-E305 `widening of l:xs to NotedRule[] reads \`[].note\``.
- T-P2-57's five probes: `pMapTyped`, `pFnValue`, `qReduce` as above (`library-callback-flows.test.ts`: "…widen a non-exact value are refused TSL-E305…", "…agrees with Node…"); `qTag` (`qTagNonExact` refused TSL-E305, `qTagExact` builds and agrees) and `qNonNull` (builds and agrees, `qNonNull` rows) are `flow-conversions.test.ts` (T-FLOW-05), re-run green.
- Acceptance (unpiped exit codes):
  - `pnpm vitest run packages/tsir/test/builtins-flow-facts.test.ts` exit 0, 26 passed
  - `pnpm vitest run packages/translate/test/library-callback-flows.test.ts packages/translate/test/convert.test.ts` exit 0, 5 + 67 passed
  - `pnpm vitest run packages/tsir packages/front packages/translate packages/smt packages/cli/test/verify.test.ts`: 156 files, 6632 tests; one failure, `call-flows.test.ts > mapFromMap` (the `tuple` word in a message, fixed in `de7a0078`; the file alone: 23 passed); everything else passed. Not re-run in full after that one-line fix.
  - `rg -n "interimLibraryFlowFacts|NO_LIBRARY_FACTS" packages/front/src packages/translate/src` exit 1 (no match)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (48 byte-identical); `gen-corpus-lean.mjs --check` exit 0 (129); `gen-loop-examples.mjs --check` exit 0; `gen-lean-grids.mjs --check` exit 0; `gen-lean-tokens.mjs --check` exit 0
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0 (586/586 PROVEN, 248 built); the digest file did not change; the claims comparison `diff <(git show main:… | jq …) <(jq …)` exit 0, empty
  - `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out "$(mktemp -d)"` exit 0: 86 functions, 16603 cases, divergences 0, flaky 0, harness 0. Nightly not run: goldens, corpus and digest are byte-identical, so no DRT report can move.
  - Census: `node --experimental-strip-types scripts/tsl-census.mjs` exit 0; `git show main:.reports/tsl/census/qadi.json | cmp - .reports/tsl/census/qadi.json` exit 0 (identical to the tracked file, which is what `main` regenerated; no clean-main worktree was built). Wrote under `../qadi`: only `node_modules/.cache/tsl-census/**` per-file tsconfigs (known T-TRK-16).
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (warnings: tracker stale on the branch, active overlaps); `node .tasks/tracker.mjs` exit 1 only for the stale tracker (branch, by design)
  - `pnpm check`: NOT completed. 63 steps and static modules ran ok, then `run-check: refusing to start the heavy phase: 3.7 GiB free … need TSL_MIN_FREE_GB=5` (exit 5). The volume stayed at 3.7 to 3.8 GiB for over 30 minutes (other worktrees); I did not lower `TSL_MIN_FREE_GB`. The full gate is required (`vitest.config.ts` changed) and must be run by the reviewer (§9 step 5) or by me once the disk has space.
- Tree: `git rev-parse HEAD^{tree}` of the last code commit before this entry is 9b3e962052586554cac8ace1c450c740b932ce3b; base `c9de0468`.
- Baseline-only: not applicable (full gate not run).
- Mutations (all against the new tests; each file restored after):
  - A1 `calling: true` at library sites (`emitArgs`): KILLED, 6 failures in `convert.test.ts` (4 arity rows) and `library-callback-flows.test.ts` (Lean `Application type mismatch`, and the emitted-text test).
  - A2 pad instead of refuse (`n = min(src, dst)`): KILLED, 5 failures (`a value with more parameters … is still refused`, the E512 refusal row, `arityMore` e2e and text rows).
  - A3 refuse same-or-fewer (`n >= dst.params.length`): KILLED, 6 failures (4 `fn:` catalogue rows, the e2e, the arity text test; the e2e needed the `sortRules` equal-arity probe, added after a first run in which A3 survived the e2e).
  - flow-facts: index `num`→`str` KILLED (9); accumulator→element KILLED (2, after the fold rows were given a type distinct from the element: the first version survived); seed→element KILLED; `spread` dropped KILLED; `rest` ignored KILLED (4); homogeneous tuple `every`→`some` KILLED; key↔value KILLED; receiver→element KILLED (11); `resultElement ?? callback.result`→`result` KILLED (after the row used a non-array result distinct from the callback result; first version survived); static call typed KILLED; non-ES id typed KILLED; `valueArgs` dropped KILLED (8).
  - Wiring: `funs.ts` functionFlows opaque KILLED (5); `exact.ts` facts opaque KILLED (many, incl. the E305 probe row); extCall args back to `calling: true` KILLED; `constantFlows` opaque KILLED (new constant row); `>>=` back to `do let` KILLED (4); `describeType` tuple removed KILLED; `libraryArgTypes` unconverted at emission KILLED; at the program index KILLED; function-arity truncation removed KILLED (after the extern fn-arity row was added; first version survived); non-fn target ignored KILLED.
  - Survivors: none. One harness slip: my mutation helper restored with `git checkout`, which discarded two uncommitted source edits (`expr.ts`, `program.ts`) once; I re-applied them, committed, and re-ran those mutations with a copy-based restore.
- Regenerated artifacts: unchanged (goldens, corpus, digest, census). The claims-part diff is empty.
- Flakes: none seen. Load average 6 to 67 (other agents).
- Evidence: commits `1127850a`, `d6cbd7e6`, `de7a0078` (+ this entry); DRT output `drt: PASS (seed 1592606800)`.
- Deviations:
  1. Paired claim was two commits: `6f33e81e` (both task files) and `cd372cc4` (trackers + `T-OUT-06 depends_on += T-P2-57`, required by V10: claiming T-P2-57 made T-OUT-06's `translate/test/**` files an in-flight overlap and `check-plan` an error). Accepted, plan-level.
  2. Plan commit `c9de0468` on main: `T-FLOW-11 depends_on += T-FLOW-06`. Both touch `packages/front/test/call-flows.test.ts` (V8), because the `describeType` tuple amendment changes the lowering's message (`its parameter type tuple` → `[string, Len]`, `call-flows.ts` shares `describeType`). T-FLOW-11 is claimed by `impl-T-FLOW-11`; this makes it merge after T-FLOW-06. If the owner prefers the other order, a plan commit reverses it. Needs the planner's confirmation.
  3. `touches` extended (PROTOCOL §6.3, recorded in the front matter): `expr.ts`, `funs.ts`, `program.ts`, `library-args.ts`, `builtins/index.ts`, `library-callback-facts.test.ts`, `internal-error-sweep.test.ts`, `tuples.test.ts`, `call-flows.test.ts`, `vitest.config.ts`.
  4. Behaviour change, deliberate: `xs.concat(t)` with a tuple argument through the opaque external (`tuples.test.ts#concatTuple`) is now refused TSL-E512 (`parameter at …: … has no conversion`) instead of emitted. JavaScript spreads a tuple's members; the external received the tuple as one element. The `libCall` form already refused the same case (TSL-E500). `tuples.test.ts` updated.
  5. Beyond the interim provider, the catalogue's other `valueArgs` are now typed (intended differences, direct table in `builtins-flow-facts.test.ts`): `Array#fill`/`push`/`unshift`/`splice`/`toSpliced`/`with`, `Map#set`/`getOrInsert`/`getOrInsertComputed`, `Set#add`. Effect: exactness now refuses a non-exact widening into them (none occurs in the corpus). Parity before the deletion: 2364 synthetic calls over array, homogeneous and heterogeneous tuple, map and set receivers, four argument shapes, three result types; identical except for exactly those members.
  6. `describeType` is also used for the widening message's target (cosmetic: `to option` → `to NotedRule | undefined`, `to array` → `to NotedRule[]`, `to fn` → the signature); three substrings in `ownership-exact.test.ts`, one in `call-flows.test.ts`.
  7. Receiver-less calls (`Array.from`, `Array.of`, constructors) stay opaque (T-BLT-08 forms), as the interim provider.
  8. A constant's initialiser cannot show a converted callback in an emitted constant (library callbacks are monadic, so the constant is refused TSL-E502); the constant path is pinned by a synthetic pure `concat` row in `convert.test.ts`.
- Open / gaps (a separate filer files on main; none filed by me):
  - The full `pnpm check` heavy phase (disk guard); the reviewer must run it.
  - Extern signature consistency for a user-supplied implementation of `ext_es_*` whose argument is converted (the opaque external is an assumption; its signature now follows the converted types). No new task needed; noted for T-BLT-08 (constructor forms) which will own the same sites.
  - `packages/front/test/call-flows.test.ts` ordering with T-FLOW-11 (deviation 2).
- Next: T-BLT-08 can read `BUILTIN_FLOW_FACTS` for the constructor iterables (`resultEntries`/`resultValues` are untyped here by design). The reviewer re-runs T-P2-57's acceptance (cited above) and merges the pair; `T-P2-57` has no code of its own.

### 2026-10-05T19:00Z · closer-T-FLOW-06 · review → review (NOT merged)
- Did: rebased onto main 5c26a178 (no conflicts, HEAD c857e765 before this entry); regenerated goldens, corpus, digest: no diff, digest claims part vs main empty; five gen-*.mjs --check exit 0; rg interim/NO_LIBRARY_FACTS exit 1 (empty); typecheck:packages, check-front-hygiene, check-plan (0 errors) exit 0; DRT pr PASS (16603 cases, divergences 0); census cmp against a fresh clean main worktree exit 0 (wrote only ../qadi/node_modules/.cache/tsl-census/**).
- Full `pnpm check` (load 31 at start, 167 GiB free): exit 1. Exactly 3 KNOWN-FAILURE lines present; one more failure: `packages/translate/test/tuples.test.ts > refused tuple positions carry a located code > each refused position has its code and message`: `callRestTuple` expected TSL-E217, got TSL-E230. The same failure reproduces alone on a clean main worktree at 5c26a178 (not a flake, not caused by this branch): main is red since T-CHK-21 (the table row at tuples.test.ts:373 predates its rest-parameter refusal).
- Decision: not merged (merge only if green). Needs a main fix (T-CHK-21/T-CHK-24 owner updates the row to TSL-E230), then the closer re-runs the full gate.

### 2026-10-05T20:45Z · closer2-T-FLOW-06 · review → done
- Did: rebased onto main ca78c4d0 (T-CHK-27 merged; no conflicts); regenerated TSIR goldens, Lean corpus, digest (D-11 order): all exit 0, no file moved, digest claims-part (`jq -S '{verdict,steps,summary,register,theorems}'`) vs main empty; the five `gen-*.mjs --check` exit 0; `rg 'interimLibraryFlowFacts|NO_LIBRARY_FACTS' packages/front/src packages/translate/src` exit 1; `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (434 valid, only tracker-stale/overlap warnings on the branch); DRT pr exit 0 (86 functions, 16603 cases, divergences 0, flaky 0, harness 0).
- Full `pnpm check` on the rebased tree, TMPDIR=$PWD/.tmp, load 46.7 at start (8.7 at end): exit 0, "run-check: all steps passed", exactly 3 KNOWN-FAILURE lines (evaluate-decision). No flakes, no reruns.
- Census/qadi: not re-run by this closer (inputs unchanged since the previous validated cmp); nothing written under ../qadi.
- Merged ff-only to main under .git/tsl-main.lock; both T-FLOW-06 and T-P2-57 set to done, trackers regenerated.
