# BLT — One row per built-in

## Goal
One **built-in catalogue** of ES built-ins lives in `@ts-lean/tsir/builtins`, keyed by resolved origin and canonicalised in one place (`ref.ts`). Its readers:
- lowering, which selects a **call form** once;
- the four ownership passes and value sources, which read **facts**;
- the translator, which emits by form through `FACADE`, complete by type;
- SMT, which reads rounding by form.

Constructors and constants are ordinary rows. TSIR records the selected form (`libCall.form`, `tsir/0.3`, the programme's only schema bump). Effect stays a library adapter in front (ADR-EL-016).

When BLT is done, adding a built-in means one catalogue row, one `FACADE` entry, the Lean facade and a grid row, against 5–7 places in two packages today (T-P2-30). The gaps between tables, where bugs sat (T-P2-59, the owner-blind callbacks, the dead Number/Object rows, the text-keyed realm table), cannot recur: a check step (T-BLT-09) keeps `builtins/ref.ts` the only id parser.

## Findings
| Finding | Summary | Closed by |
|---|---|---|
| C03.1 | 26 built-in fact tables across front, ownership, translator and SMT | T-BLT-01 (catalogue), T-BLT-02 (ownership tables), T-BLT-03 (lowering tables), T-BLT-04 (verified single source), T-BLT-07 (translator and SMT tables); T-FLOW-11 deletes the last one (`ELEMENT_CONTAINERS`) |
| C03.2 | 12 hand-written id-string parsing idioms | T-BLT-01 (one parser), T-BLT-05 (`exact.ts`, `realm.ts`), T-BLT-07 (translator literals), T-BLT-09 (gate) |
| C03.3 | Owner aliases handled in 12 places | T-BLT-01 (`ref.ts`) |
| C03.4 | `ELEMENT_CALLBACKS`/`FOLD_CALLBACKS` ignore the owner | T-BLT-02 |
| C03.5 | Constructors outside the registry; `new Map(m)` → `JsMap.empty m` (T-P2-59) | T-BLT-08 (fulfils T-P2-59) |
| C03.6 | The shape decision is made twice (front shape functions vs translator `libRow`) | T-BLT-03 (front), T-BLT-06 (recorded in TSIR), T-BLT-07 (translator reads it) |
| C03.7 | Adding a built-in touches two packages and several commits | T-BLT-09 (measured, process documents updated) |
| C03.8 | Dead `arity`, six never-matching Number/Object rows, a stale comment | T-BLT-03 |
| C03.9 | Reflective reads on non-exact values extract | T-BUG-05 (live fix), T-BLT-05 (re-expressed through facts) |
| C03.10 | TSL-E310 never enforced (text-keyed, dead) | T-BUG-05 (live fix), T-BLT-05 (re-expressed through facts) |
| C03.11 | `new Set(s)` and `new Set("ab")`, the unfiled siblings of T-P2-59 | T-BLT-08 |
| C03.12 | The externals register leaves out registered opaque calls | T-BUG-06 (BUG epic) |
| C03.13 | `.length` under an optional chain (`xs[0]?.length`, `o?.a.length`) bypasses the built-in length rows and emits Lean that does not elaborate (Nat vs JsNum) | T-BLT-10 |
| C03.14 | Method calls on an optional-chain receiver (`o?.a.map(f)`, `o?.s.toUpperCase()`, `o?.m.get(k)`) are refused TSL-E500 by T-BLT-10 as a stop-gap; they must be lowered, preserving short-circuit | T-BLT-12 |
| C03.15 | **Soundness.** Bracket indexing `xs[-1]` / `o?.a[-1]` is lowered through the `.at()` functions and returns the last element; JavaScript gives `undefined`. The `.at()` call has no row | T-BLT-13 (bracket: `getIndex` / `JsString.get`), T-BLT-14 (the `.at()` row) |
| C03.16 | `Option (Option T)` from an index into an array of optionals (and element-reader rows) reaches Lean and does not elaborate; flatten or refuse | T-BLT-15 |
| C03.17 | Nothing pins the evaluation order of the two operands of an index read (`f(a)[g(b)]`): swapping `arr.bindings` and `idx.bindings` in `emitIndex` survives the translate suite (T-BLT-13 review, O4) | T-BLT-16 |
| C03.18 | Stale names `REFLECTIVE_READERS` (fixture comment) and `REALM_REFUSED_IDS` (test constant) after T-BLT-05 | T-BLT-20 |
| C03.19 | The formerly pinned opaque built-ins are no longer pinned opaque | T-BLT-21 |
| C03.20 | The `pkg:` libCall adapter goldens must follow the TSL-E400 gate when T-P5-03b lifts it | T-BLT-22 |
| C03.21 | `findCallRefusal` does not reject `libCall` in spec positions (latent; shielded by E262) | T-BLT-23 |
| C03.22 | `typeAt` casts a lowering Diagnostic to `TsirType` (latent; E103 also refuses) | T-BLT-24 |
| C03.23 | `Set.new:array` does not compare element type with result type | T-BLT-24 |
| C03.24 | The Map entries form refuses enum and literal-union keys (coverage) | T-BLT-25 |
| C03.25 | Unannotated `JsMap.empty` for `new Map<K,V>()` / `new Map(new Map<K,V>())` | T-BLT-25 |
| C03.26 | TSL-E205 reason does not name the argument kind when the result type is unmapped | T-BLT-24 |
| C03.27 | The standalone `TsirExpr` codec skips `validateForms` | T-BLT-26 |
| C03.28 | The id-literal gate misreads a regex literal after `)` / `}` and cannot see a split-string id | T-BLT-27 |
| C03.29 | Four surviving mutants of the T-BLT-09 gate and its wiring (the `@effect/` import prefix, the `--self-test` exit, the `APPEND_ONLY` catalogue-index entry, the step 83 module) | T-BLT-27 |
| C03.30 | The id-literal gate reads a `/` after a postfix `!`, `++`, `--` as a regular expression, so an id after it is missed | T-BLT-28 |
| C03.31 | The id-literal gate's assembled-text rule cannot see literals inside parentheses, an indexed array or a template substitution | T-BLT-28 |
| C03.32 | Constructor rows say `result: fresh` though `Object` returns its argument and `Proxy` wraps its target (a constructor may be `fresh` only when it allocates) | T-BLT-29 |
| C03.33 | The id-literal gate's 64-readings bound is a false red on a long run of independent conditional values | T-BLT-30 |
| C03.34 | The id-literal gate's assembled-text reader is super-linear on nested chain starts (3.3 s for 50,000 `"a" + (`) | T-BLT-30 |
| C03.35 | The id-literal gate's chain stops at a unary, postfix, `typeof`, `void`, `await`, `new` or optional-chain operand | T-BLT-30 |
| C03.36 | The id-literal gate reads a word after `.` / `?.` as a keyword and `export default /re/` as a division | T-BLT-30 |
| C03.37 | Negligible lexer misreads of the id-literal gate (`yield`, `await`, `async function () {}`, `class {}`) | T-BLT-30 |
| C03.38 | The front selects no call form on the payload of an option receiver (`o?.a.includes(x)` stays an opaque `extCall`); the chain-versus-member result is decided per row instead of once | T-BLT-31 |
| C03.39 | `c \|\| p` with a boolean `c` and `p: boolean \| undefined` emits `if` over an `Option Bool` (Lean rejects it); `c && p` is refused | T-BLT-32 |
| C03.40 | Spec notes: the in-chain `!` is absorbed by the chain (Node throws, Lean yields `undefined`); the `TSL-E500` refusals of T-BLT-12 (two chain-call) and T-BLT-15 (nested option, `T \| null` elements) are not in the spec 008 list | T-BLT-33 |
| C03.41 | Valid TypeScript that translates but Lean rejects: `xs[i] ?? d` with `d: number \| undefined`, `reduce<number \| undefined>` with `??` (TSL-E512), `xs.filter(x => x !== undefined)` (inferred type predicate) | T-BLT-34 |
| C03.42 | No test fails when a pure element-reading `FACADE` row forgets `elementResult` (T-BLT-15 mutant M13) | T-BLT-34 |
| C03.43 | An optional chain over a literal `undefined`/`null` receiver emits an untyped `none` that Lean cannot elaborate (`(undefined as {n: number} \| undefined)?.n`); T-FLOW-16 interaction noted | T-BLT-34 |
| C03.44 | Loud Lean elaboration gap: an empty array literal bound to a typed local is emitted untyped (`xs.length` does not elaborate) | T-BLT-35 |
| C03.45 | `Set.new:array` refuses an array of a string-literal subtype with the same Lean carrier (`new Set<string>(Lit[])`), TSL-E205 since T-BLT-24 | T-BLT-36 |
| C03.46 | `x ?? d` with a never-nullish left operand (`x: number`) and a non-option `d` emits `Logic.nullish` over a `JsNum` (no instance: Lean rejects it) | T-BLT-37 |

## Decisions
- **D-03, the catalogue design (Option A′).**
  - The catalogue lives in `@ts-lean/tsir/builtins`, and TSIR records the form.
  - Its row shape: `facts`, `forms`, `spec`.
  - It owns both owner canonicalisation and the constants.
- **D-10, the reconciliation.**
  - §2 fixes the `@ts-lean/tsir` layout; `builtins/ref.ts` is the only parser of `lib:es/` and `x:es/` ids.
  - §3 makes T-BUG-05 and T-BUG-06 the live fixes.
  - §5 makes T-BLT-06 the only schema bump.
  - §6–§7 fix the per-file orders.
  - §10 gives T-BLT-08 ownership of T-P2-59.
  - §12 maps D-03's provisional ids to these ids.
- **D-09.**
  - The row carries a result relation, `fresh | operand | view | part | value | opaque`.
  - Rows replace the one fact reader in `value-sources.ts`, while `value-sources.test.ts` stays unchanged.
  - `callShapeFacts` comes from the checker adapter.
- **D-02.** The rows carry `CallbackFlow` facts and **`valueArgs`** (where each non-callback argument lands: the `reduce` seed into the accumulator, `concat` arguments into the result's element type, `push`/`unshift`/`fill`/`splice` items into the receiver's element type, `Map#set` keys and values, `Set#add` values, and constructor iterables, all stated over the receiver's or result's type parameters). T-FLOW-06 builds the production `LibraryFlowFacts.parameterTypes` from both. `valueArgs` was added at the coordinator's request, after the FLOW writer found that D-03's row sketch covered only callbacks.

**Typing note, recorded here because it spans three tasks.** `libCall.form` enters the TypeScript type as optional in T-BLT-06. It becomes required in T-BLT-08, the first BLT task ordered after every owner of the test files that build `libCall` nodes by hand. SMT keeps the tolerant accessor `libCallForm` until **T-RUN-05** (ordered after T-BLT-08) adds `form` to `packages/smt/test/precision.test.ts`'s hand-built nodes, switches `smt/src/encode.ts` to `expr.form` and deletes the accessor. T-BLT-EXIT checks that SMT is its only remaining caller.

## Task graph
```mermaid
flowchart TD
  SRC01[T-SRC-01 declaration lens] --> B01
  FLOW01[T-FLOW-01 walker into tsir] --> B04
  B01[T-BLT-01 catalogue + parity test] --> B04[T-BLT-04 exhaustive lib test]
  B01 --> B02
  B04 --> B02[T-BLT-02 ownership facts from rows]
  FLOW10[T-FLOW-10 flowExact identity sources] --> B02
  SRC03[T-SRC-03 value-sources.ts] --> B02
  B02 --> B03[T-BLT-03 lowering from rows]
  FLOW08[T-FLOW-08 lowerOpaqueCall] --> B03
  BUG06[T-BUG-06 externals register] --> B03
  P256[.plan T-P2-56] --> B03
  B03 --> B05[T-BLT-05 reflective + realm facts]
  BUG05[T-BUG-05 reflective + realm live fix] --> B05
  B05 --> B06[T-BLT-06 tsir/0.3 libCall.form]
  FLOW03[T-FLOW-03 programFlows] --> B06
  B06 --> B07[T-BLT-07 FACADE by form]
  CHK06[T-CHK-06 fixed tuples, fulfils T-P0-67] --> B07
  FLOW09[T-FLOW-09 SMT flow sites] --> B07
  P255[.plan T-P2-55] --> B07
  PS17[.plan T-PS-17] --> B07
  B07 --> B08[T-BLT-08 constructor forms, fulfils T-P2-59]
  CHK06 --> B08
  FLOW06[T-FLOW-06 library flow facts] --> B08
  P255 --> B08
  B08 --> B09[T-BLT-09 id gate, parity test deleted]
  TRK01[T-TRK-01 federation] --> B09
  B09 --> EXIT[T-BLT-EXIT]
  FLOW04[T-FLOW-04 exactness reads sites] --> B10[T-BLT-10 optional-chain length]
  B10 --> EXIT
  OUT01[T-OUT-01 translate outcomes] --> B10
  B10 --> B13[T-BLT-13 bracket index is not .at ★]
  B13 --> FLOW05[T-FLOW-05 translator conversion point]
  B13 --> B14[T-BLT-14 .at row]
  B07 --> B14
  B08 --> B14
  B12 --> B14
  OUT03 --> B14
  B14 --> B15
  B13 --> B15[T-BLT-15 no nested option]
  B12 --> B15
  FLOW05 --> B15
  B13 --> EXIT
  B14 --> EXIT
  B15 --> EXIT
  B13 --> B16[T-BLT-16 index operand order pin]
  B16 --> EXIT
  B10 --> B12[T-BLT-12 optional-chain method calls]
  B08 --> B12
  OUT03[T-OUT-03 backward mode] --> B12
  B12 --> EXIT
  B01 --> FLOW06
  B05 --> FLOW06
  B01 --> FLOW11[T-FLOW-11 total opaque relation]
  B05 --> FLOW11
  B06 --> CHK06
  B02 --> SRC04[T-SRC-04 freshness through sources]
  B08 --> SRC04
  B08 --> OUT03[T-OUT-03 backward mode]
  B07 --> RUN05[T-RUN-05 encoder/replay contract]
  B08 --> RUN05
  classDef ext fill:#f5f5f4,stroke:#a8a29e,color:#44403c
  class SRC01,FLOW01,FLOW10,SRC03,FLOW08,BUG06,P256,BUG05,FLOW03,CHK06,FLOW09,P255,PS17,FLOW06,TRK01,FLOW11,SRC04,OUT03,RUN05,OUT01,FLOW05 ext
```
Grey nodes are other epics or `.plan` tasks. Edges into grey nodes show which later tasks consume BLT's modules.

## Sequencing
- **Front column (D-10 §7).** BLT-01 → BLT-04 → BLT-02 → BLT-03 → BLT-05 → BLT-06 is serial, because these tasks share:
  - `ownership/exact.ts`, ordered BUG-05 → FLOW-01 → SRC-02 → FLOW-04 → FLOW-10 → **BLT-02 → BLT-05** → FLOW-06;
  - `lower/expr.ts`, ordered BUG-05 → CHK-04 → FLOW-08 → **BLT-03 → BLT-05 → BLT-06 → BLT-07 → BLT-08**;
  - the goldens, ordered BUG-05 → BUG-06 → FLOW-04 → **BLT-03 → BLT-05 → BLT-06** → CHK-06 → FLOW-11 → SRC-04;
  - the parity test, which each switching task shrinks.
- **T-BLT-10** (optional-chain `.length`, `translate/src/expr.ts`) sits after FLOW-04 and OUT-01 and before FLOW-05, so it enters the translator column ahead of CHK-06 and BLT-07.
- **T-BLT-12** (method calls on an optional-chain receiver, filed 2026-10-04 under PROTOCOL §6.5 from the T-BLT-10 implementer's report) replaces the `TSL-E500` refusal T-BLT-10 leaves in `translate/src/expr.ts`. It is not folded into T-BLT-07, whose acceptance is a byte-identical corpus and a behaviour-preserving port; it runs after T-BLT-08, on the merged `FACADE` rows.
- **T-BLT-13, T-BLT-14, T-BLT-15** (bracket index vs `.at()`, and the nested option; filed 2026-10-04 under PROTOCOL §6.5 from the T-BLT-10 reviewer's report, three pre-existing problems identical on `main`). T-BLT-13 is `critical-path` (a silent wrong answer: `xs[-1]`), so it is ordered right after T-BLT-10 and before T-FLOW-05, ahead of the facade rows: it re-points `emitIndex` from `atIndex`/`atIdx` to the existing `getIndex`/`JsString.get` and needs no catalogue change. T-BLT-14 (the `.at()` call row) needs `FACADE` (T-BLT-07) and the forms (T-BLT-08). T-BLT-15 (flatten `Option (Option T)`) builds on T-BLT-12's chain helper and T-FLOW-05's conversion point. The reviewer's second problem (the non-null assertion `!` leaving an `Option` in an index position, C01.10) is already inside T-FLOW-05's non-null unwrap and is added to its deliverables and acceptance instead of a new task.
- **T-BLT-16** (a test-only pin of the evaluation order of an index read's two operands; filed 2026-10-05 under PROTOCOL §6.5 from the T-BLT-13 reviewer's surviving mutation O4). It depends on T-BLT-13 only and touches two new test paths, so it can run any time after it; it was not folded into T-FLOW-05, whose scope is conversions, not operand order. The stale-comment cleanup left by the T-BLT-13 and T-BLT-10 reviews (`isMonadic` doc in `expr.ts`, the `JsString.atIdx` comment in `optional-length.test.ts`) is an explicit deliverable of T-BLT-12, which already edits both files.
- **Translator column (D-10 §6).** … CHK-06 → **BLT-07** → FLOW-06 → **BLT-08** → OUT-03. BLT-07 and BLT-08 need T-P2-55 merged, and BLT-07 needs T-PS-17 (`smt/src/encode.ts`).
- **Parity until the end.** T-BLT-01's parity test runs until each table's switch deletes its section; T-BLT-09 deletes the file. Every switch keeps the goldens and corpus byte-identical, and the listed deltas are sound corrections: the C03.4 callbacks, the constructors refused and then modelled, and the reflective additions.
- **Early start.** T-BLT-01 can start as soon as T-SRC-01 lands (wave 1). It changes no consumer, so it runs in parallel with the FLOW, CHK and SRC front work.
- **T-BLT-18, T-BLT-19** (filed 2026-10-05 under PROTOCOL §6.5 from the T-BLT-06 handoff and review). T-BLT-18 adds a corpus module with a `pkg:` libCall expression so `form: null` is covered by a golden; T-BLT-19 fixes the stale `tsir/0.3` text in specs 005 and 013 (CCR-EL-204) and decides, by documenting it, that a migrated 0.2 document keeps the producer's `contentHash` (no re-hash). The T-BLT-06 test survivors (too-few arguments, `{types}`, alias-following `declResolver`, form-less `libCallThrows`) are an amendment of T-BLT-07.
- **T-BLT-31, T-BLT-32, T-BLT-33** (filed 2026-10-08 under PROTOCOL §6.5 from the T-BLT-12 implementer's and reviewer's open items). T-BLT-31 is the front/catalogue half of T-BLT-12 (form selection on the payload of an option receiver, the chain-versus-member result decided once in `@ts-lean/tsir/builtins` with no schema change) and carries the reviewer's broad probe rows as committed test rows; it is ordered after every open task that touches `translate/src/expr.ts`, `front/src/lower/expr.ts`, `forms.ts`, `flow-facts.ts` or `catalogue.ts` (V8). T-BLT-32 (`c || p` / `c && p` with an `Option Bool` operand, pre-existing, loud) follows T-BLT-31 on `translate/src/expr.ts`. T-BLT-33 is a documentation task with one CCR (specs 016 and 008) and a pin test; it depends only on T-BLT-12. The optional-call callee (`f?.(x)`, a narrowed option callee) stays T-FLOW-17's, and `xs[i]?.[0]` over `(T[] | undefined)[]` was added to T-BLT-15's rows.
- **T-BLT-33 amended, T-BLT-34 filed** (2026-10-08, PROTOCOL §6.5, from the T-BLT-15 reviewer's open items). T-BLT-33 (still `todo`, unclaimed) also names T-BLT-15's two `TSL-E500` refusals (a nested option, an array of `T | null`) in the spec 008 trigger list, same CCR; it now depends on T-BLT-15 as well. T-BLT-34 is the translator task for the three loud, pre-existing option shapes Lean rejects (`xs[i] ?? d` with an option `d`, `reduce` with an option accumulator, `filter` by an inferred type predicate), with Node-vs-Lean rows in `nested-option.test.ts` (already spawning, so no `vitest.config.ts` edge), plus the derived `elementResult` pin in `facade.test.ts` (M13). It follows T-BLT-31 and T-BLT-32 on `translate/src/expr.ts`, `facade.ts` and `facade.test.ts` (V8).
- **T-BLT-34 amended** (2026-10-08, PROTOCOL §6.5, from the T-CHK-31 reviewer's unfiled probe, finding C03.43). Item 4: `(undefined as {n: number} | undefined)?.n` translates to `Option.map (fun o => o.n) none` and Lean rejects the untyped `none` (loud; `main` fails identically; unrelated to `switch`). It fits T-BLT-34 (loud option shapes Lean rejects; same files `expr.ts` and `nested-option.test.ts`, no new `touches`, no new edge). T-FLOW-16 (`x as T` unwraps) does not change the literal-receiver emission; the task records the interaction and re-runs its rows after T-FLOW-16.
- **T-BLT-36 filed** (2026-11-29, PROTOCOL §6.5, `[wf2-hygiene]`, finding C03.45). `Set.new:array` accepts an array whose element type is a string-literal subtype with the same Lean carrier; ordered after T-BLT-25 and T-BLT-31 (both touch `packages/tsir/src/builtins/forms.ts`, V8). T-BLT-EXIT depends on it.
- **T-BLT-37 filed** (2026-11-29, PROTOCOL §6 step 5, `[wf5-impl-T-BLT-34]`, finding C03.46). `x ?? d` over a left operand that is never nullish lowers to the left operand for every right operand (T-BLT-34 does it for an option right operand only, because `expr.test.ts` pins `Logic.nullish` on a hand-built `x ?? 5`). Ordered after T-BLT-34, T-BLT-35, T-FLOW-31, T-FLOW-32, T-VAL-08 and T-OUT-23 (`translate/src/expr.ts`, V8). T-BLT-EXIT depends on it.

## Expected CCRs
One CCR per spec-changing task, reserved at claim (PROTOCOL §8):

| Task | Spec | Change |
|---|---|---|
| T-BLT-05 | `007-ownership-tier1.md` §4a, §6, §10 | The mutation, reflective and realm lists reference the catalogue |
| T-BLT-06 | `005-tsir-v0.md` §6, §7, §8; `014-jsarray-semantics.md` §6.3; `015-jscollections-semantics.md` §2–§4 | `tsir/0.3`, `libCall.form`, forms named |
| T-BLT-07 | `014-jsarray-semantics.md` §6.3 | The facade table is keyed by the recorded form |
| T-BLT-19 | `005-tsir-v0.md` §1, §8.2; `013-tsl-report.md` example | CCR-EL-204: stale `tsir/0.3` text; migrated `contentHash` |
| T-BLT-08 | `015-jscollections-semantics.md` §2/§3; `016-construct-coverage.md`; `008-tsl-diagnostics.md` (append-only) | Constructor forms; TSL-E205 details |
| T-BLT-33 | `016-construct-coverage.md` (`NonNullExpression`); `008-tsl-diagnostics.md` (`TSL-E500` triggers) | The in-chain `!` is absorbed by the chain; the two chain-call refusals and T-BLT-15's two (nested option, `T \| null` elements) named |

T-BLT-09 edits only process documents (`.plan/PROTOCOL.md`, `.plan/CONVENTIONS.md`, a merge-gate row in `spec/process/definitions-of-done.md`). No ADR changes (D-03 "Spec and ADR impact").

## Exit gate (T-BLT-EXIT)
Taken from D-03 "Verification":
- **Tables.** 26 fact tables become the catalogue, `FACADE` and `EFFECT_ROWS`. Id-parsing idioms go from 12 to 1 (gated by step 83), and owner-alias sites from 12 to 1.
- **Byte identity.**
  - TSIR goldens after BLT-02 and BLT-03, except the listed constructor refusals.
  - The Lean corpus after BLT-07.
  - After BLT-06, golden diffs are only the added `form` keys.
- **The D-03 probe re-run:**
  - `hasOwn`/`Reflect.has` on a non-exact operand → TSL-E305/E310;
  - `new Map(m)`/`new Set(s)` → translated and agreeing with Node;
  - `new Set("ab")` → TSL-E205;
  - opaque registered calls → listed in `module.externals`.
- **Compile-time completeness.** A missing `FACADE` row fails `tsc`, and an unclassified lib member fails `builtins-lib.test.ts`.
- **Cost of a new built-in.** Measured by T-BLT-09's dry run.
- **The deletion check** (`rg`, listed in T-BLT-EXIT), T-P2-59 `done`, and `libCallForm` left only for SMT, whose removal **T-RUN-05** owns.

## Known limits (informational, recorded 2026-10-05 by `[claude-filer21]` from the T-FLOW-06 and T-BLT-03 reviews)
- Many library callback shapes still lower to an opaque external that Lean cannot evaluate: `reduce` without a seed, `map` with an array-typed parameter, `findIndex`, `flatMap`, `toSorted`, `with`. They are accepted and listed in `module.externals`, so a `#guard`/`#eval` over them does not reduce. Not a soundness gap (the call is an external, not a wrong value); a catalogue row with a Lean facade turns each one into an evaluated call. No task is planned: file one per shape when a program needs it.
- The `pkg:` libCall `form: null` goldens live in `packages/tsir/test/fixtures/effect-adapter/` (generated by `packages/front/test/effect-adapter-golden.test.ts`, `TSL_UPDATE_EFFECT_GOLDENS=1`) only because the TSL-E400 gate keeps every `pkg:effect/` libCall out of the verified corpus; T-BLT-22 moves or supersedes them when T-P5-03b lifts the gate.
- The `form: undefined` mutations in the producers (`adapters/effect.ts` ~716/806/837/913, `lower/gen.ts` ~82) are killed only by the front-side `effect-adapter-golden.test.ts`, because `packages/tsir/test/form-migration.test.ts` does not run the front. The two tests need each other: do not delete or weaken either without keeping a front-running kill of those producers.
- The extern signature of a user-supplied `ext_es_*` implementation whose argument is converted (T-BLT-08's constructor forms) must be consistent with the converted argument type; T-BLT-08 records the expected signature in its handoff (see its Pitfalls).

## Risks
| Risk | Mitigation |
|---|---|
| Canonicalisation merges owners whose facts differ | T-BLT-04 checks per **spelled** owner; a divergence is a test failure, never a silent merge (D-03 "Open risks") |
| T-BLT-05 or T-BLT-04 refuses more than T-BUG-05 did | The extra refusals are sound (ADR-EL-012) and each is listed with its ECMA-262 section; the census delta is reported; `//@ exact` remains the escape hatch |
| `selectForm` without checker facts disagrees with the front | T-BLT-06's `form-migration.test.ts` (b) re-derives every golden call's form without checker facts, and a disagreement is fixed in `selectForm`'s TSIR rules |
| `.plan` T-P2-53, T-P2-26 or T-P0-45 add rows to the deleted tables | BLT-01/03/07 port merged rows. If one of those tasks is claimed while a BLT task is todo, V10 forces the edge and its rows reach the catalogue first |
| A second schema change is needed | Stop under PROTOCOL §10: a superseding decision and a separate `tsir/0.4` after T-BLT-06 (D-10 §5) |
