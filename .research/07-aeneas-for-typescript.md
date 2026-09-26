# 07: ts-lean as "Aeneas for TypeScript": a blueprint

> **Errata (08):** corrected after the second-pass review in [08-review.md](08-review.md). The changed statements are marked *(corr. 08)*.

Date: 2026-09-25. Direction given: ts-lean should be to TypeScript what [Aeneas](https://github.com/AeneasVerif/aeneas) is to Rust.

This document studies how Aeneas is actually built, maps every piece onto TypeScript, and names the one place where TypeScript is fundamentally harder than Rust (aliasing, plus TS types being unsound by design) along with how to handle it. It refines 06: same direction, now with Aeneas as the explicit template.

---

## 1. How Aeneas is actually built

```text
 Rust crate
   │  cargo + rustc (type/trait/borrow checking done by the REAL compiler)
   ▼
 CHARON  (separate project, Rust, rustc driver)          github.com/AeneasVerif/charon
   │  hooks rustc just before codegen → MIR → two IRs, serialized as JSON:
   │    ULLBC = unstructured CFG      LLBC = structured AST (if/loop/match)
   │  resolves traits, generics (monomorphization optional), names
   ▼  crate.llbc (JSON)
 AENEAS  (OCaml 5, dune)                                  github.com/AeneasVerif/aeneas
   │  symbolic execution over LLBC → tracks borrows/loans
   │  → eliminates memory: mutable borrows become "backward functions"
   │  → loops become recursive functions
   │  → pure functional code in a Result monad
   ▼  backends: Lean and HOL4 (most mature), Coq, F*
 Generated:  Types.lean  Funs.lean  (+ TypesExternal_Template / FunsExternal_Template)
 Hand-written: TypesExternal.lean  FunsExternal.lean  (never overwritten)
   ▼
 Aeneas Lean library (backends/lean/Aeneas, Lean v4.31, Apache-2.0)
   Std/  : Primitives (Result monad, Error), Scalar (U8…U128, I8…, checked ops),
           Array, Slice, Vec, String, Range, iterators, Core, Alloc, WP
   Tactic/: Step (the `progress`/step tactic), Solver/scalar_tac, Simp sets, Conv
   loops/recursion via Lean core `partial_fixpoint` (divergence = a Result case)
   ▼
 User proofs: extrinsic theorems about generated functions
   (spec lemmas tagged for the step tactic; code and proofs cleanly separated)
```

Key facts, from the repo, the Charon paper (arXiv 2410.18042) and the library sources:

- **Front-end separated from translator.** Charon is its own project with a JSON IR. It serves several consumers (Aeneas, Eurydice, libcrux tooling). Lesson: *decouple IR extraction from verification, and version the IR.*
- **The real compiler does the semantic work.** Charon doesn't re-typecheck. It takes rustc's resolved MIR.
- **Functional translation relies on ownership.** Rust guarantees no aliasing of mutable data, so Aeneas can turn `&mut` into "return the new value" (backward functions) and never model a heap. *(corr. 08)* The ICFP 2024 paper "Sound Borrow-Checking for Rust via Symbolic Semantics" proves that the symbolic semantics of LLBC soundly implements borrow checking (it doesn't cover the full functional translation).
- **The `Result` monad** has `ok | fail Error | div`. Panics (overflow, index out of bounds, division by zero) become `fail`. Proving `≠ fail` proves panic-freedom. Loops and recursion use `partial_fixpoint`, so no termination proof is needed to *generate* code; termination is proved later as "≠ div". (Current library: `Result` is built on an interaction tree over `RustEffect`, with `partial_fixpoint_monotone` instances.)
- **Scalars** are modeled exactly (bounded types, checked ops) with an automation tactic (`scalar_tac`).
- **Std models** (`Vec`, `Slice`, …) are Lean definitions plus spec lemmas that the step tactic uses. They're written once and used by every project.
- **Externals** are handled by generated templates plus hand-written implementation files that regeneration never overwrites.
- **Stated limits:** safe Rust only; no `return` from nested loops or labeled `break`; no generics instantiated with `&mut`; no unsafe code or concurrency (separation logic in progress).
- **Scale:** Microsoft SymCrypt (16.7 KLOC Rust, 237 KLOC Lean). 987★, pushed today, Apache-2.0.

---

## 2. Mapping every Aeneas component to TypeScript

| Aeneas | ts-lean equivalent | Notes |
|---|---|---|
| rustc (trusted front) | **tsc 7 checker** via `typescript/unstable/sync` (docs 01–04) | overloads, generics, narrowing, inferred types, module resolution |
| **Charon** (separate repo, JSON IR) | **a separate `ts-lean-front` package** that emits a versioned JSON IR | written in TS on Node; reusable by other tools (linters, test generators); versioned schema like `llbc` |
| ULLBC (CFG) / LLBC (structured) | **TSIR** (structured: `if`/`switch`/loops/`try`/`return`/`break`), optionally a CFG form later | each node carries its checker type; names fully resolved to declarations; each function annotated with an effect summary |
| trait resolution | **interface/structural method resolution**: calls through an interface become dictionary passing (records of functions); class methods become functions with explicit `self` | Aeneas also turns traits into records |
| **symbolic execution + borrow tracking** | **ownership / alias analysis** over TSIR (§3) | the hard part; decides functional vs heap translation per function |
| backward functions for `&mut` | **"return the mutated argument"**: a function that mutates a parameter object returns its new version, and the caller rebinds it | sound only when the caller's object isn't aliased (§3) |
| `Result = ok \| fail \| div` | **`JsResult = ok \| throw JsValue \| fail ModelError \| div`** | `throw` is a *program* behavior (catchable, modeled faithfully); `fail` means "left the verified model" (must be proved absent); `div` means non-termination |
| panics (overflow, OOB, /0) → `fail` | **leaving the verified domain → `fail`**: a number result outside the safe-integer range or non-integral where `Int` is assumed; `undefined`-dereference TypeError (unless modeled as `throw`) | same "prove no-fail" discipline |
| Scalar types, checked ops, `scalar_tac` | **`JsNum` model**: `Int` + safe-integer checks (§4); `bigint` → `Int`; automation from `omega`/`grind` | fixes today's unsound `number → Nat` (06 §2) |
| `Vec`/`Slice`/`String` models + spec lemmas | **ECMAScript builtins library**: `Array` (map/filter/find/some/every/reduce/slice/concat/push…), `Map`, `Set`, `String` (UTF-16 semantics), `Math`, `JSON`, `Object.keys/entries` | written once; validated against **test262** and by DRT |
| loops → recursive fns + `partial_fixpoint` | *(corr. 08 D-1)* `for…of` over finite arrays → Lean `for` in `JsResult` with invariants; `while`/general recursion → `partial_fixpoint` with `JsResult := ExceptT JsFault Option` (core `MonoBind`; plain `Except` fails, EV-07); termination proved later as `≠ div` | removes today's per-idiom resynthesis and the emitted `termination_by`/`decreasing_by` synthesis |
| `FunsExternal_Template` / `TypesExternal_Template` | **the same, for npm dependencies and unselected code**: generated templates plus hand-written models or contracts that are never overwritten | PRD already requires "Regeneration must not overwrite human-authored proofs" |
| step tactic (`progress`) + `@[step]` spec lemmas | **reuse Lean core `Std.WP` + `vcgen` + `grind`** *(corr. 08: `Std.Do` proof mode deprecated 2026-09-24; isolate behind TsLean spec lemmas, D-2)* with `JsResult` given `WP` / `WPMonad` instances, and spec lemmas for builtins | Aeneas now ships `Std/WP.lean` too; build on core rather than a bespoke tactic |
| backends (Lean, HOL4, Coq, F*) | **Lean only** (keep the IR backend-neutral so others stay possible) | |
| extrinsic proofs | **the same**: `Proofs/*.lean` are human-owned; generated `Types.lean`/`Funs.lean` are regenerated | the current `lean/` + golden layout already resembles this |

---

## 3. The hard part: TypeScript has no ownership

Aeneas's whole approach rests on Rust's guarantee that mutable data is never aliased. TypeScript has no such guarantee:

```ts
function credit(a: Account, n: number) { a.balance += n }
const x = acct; const y = acct          // x and y alias
credit(x, 5)                            // y.balance changed too
```

A naive "return the new `a`" translation would make `y` stale, so the model would diverge from the program. The Aeneas recipe doesn't need to be abandoned. It needs a TypeScript version of its borrow check.

**Tier 1 (Aeneas-equivalent, the default): an ownership analysis over TSIR, and refusal otherwise.**

- *Immutable data is almost free* *(corr. 08)*. Deeply `readonly` values can be shared, **provided** (a) no object-identity observation (`===` on objects, object keys in `Map`/`Set`, `indexOf`) happens, per D-4; (b) no reflective operation observes excess properties (`Object.keys`, spread, `JSON.stringify`, `in`), per D-5; (c) `readonly` really holds at runtime (TS doesn't enforce it: readonly is assignable to mutable, and `as const` doesn't freeze). A large share of business logic (validators, reducers, decision functions, pure calculations) is already written this way.
- *Local mutation is free.* `let` variables, and objects/arrays **allocated in the function that never escape before their last mutation**, become Lean `let mut` / functional updates.
- *Mutating parameters* is allowed only when the analysis proves the argument **uniquely owned at every call site** (a fresh allocation or a last use). It's then translated as a backward function: the callee returns the updated value and the caller rebinds it.
- *Anything else* (a mutated value that's aliased or has escaped, closures capturing mutable state, mutation through `this` of a shared instance) produces a **located refusal**. That's the equivalent of Aeneas refusing code that doesn't fit its borrow model.
- *JS-specific hazards* *(corr. 08, D-6)*: callbacks mutating captured aliases; mutation followed by `throw` (the post-state must travel on the throw path); shared mutable state across `await`; getters/setters, Proxies, `valueOf` coercions, patched prototypes; `this` rebinding; externals need `modifies`/`captures` clauses; live `for…of` over a mutated array; stack-overflow `RangeError`. Each is refused or stated as a realm assumption.
- *Trust:* like Aeneas's ICFP 2024 result, the long-term goal is a formal proof that the analysis is sound. Until then, DRT (§6) checks it empirically.

**Tier 2 (later): a heap model, used only when Tier 1 refuses.** A `StateT Heap` translation with references, proved with separation-logic-style specs. That's slower to prove but general. Aeneas itself is heading the same way for unsafe code ("extending the functional model with reasoning based on separation logic").

## 4. The second hard part: TypeScript types are unsound by design

Rust's type system is sound, so Aeneas can trust it. TypeScript's official design goals explicitly list a sound type system as a **non-goal**. ts-lean therefore has to decide which types it trusts:

| Construct | Policy in verified code |
|---|---|
| `any`, `as` casts, `!` non-null assertions, `@ts-ignore` | **refuse** inside verified functions (or accept as an explicit, reported **assumption**) |
| `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` | **required** in the verified project's tsconfig; otherwise `arr[i]` is typed `T` but can be `undefined` |
| method parameter bivariance, `unknown` narrowing via user type guards (`x is T`) | user type guards are treated as **unverified contracts** unless the guard itself is translated and proved |
| inputs from outside (JSON, HTTP, npm) | typed only via checked boundaries (validators, or Effect/zod schemas as library models); otherwise they're **assumptions** listed in the report |

This follows the trust-model posture the PRD already has (§28 trust boundary, §57 TCB): every place a TS type is taken on faith becomes an assumption in the report, never a silent one.

## 5. Numbers: Aeneas's scalar trick, for JS

JS `number` is an IEEE-754 double. The key observation: **on safe integers (|x| ≤ 2^53−1), `+ - *` and comparisons on doubles are exact and match `Int`.** So, mirroring Aeneas's checked scalars:

- `number` → `Int`. Every `+ - *` is a checked op: `ok` if the result is a safe integer, else `fail .unsafeNumber`.
- Proving the function never `fail`s proves the Int model matches IEEE behavior **for safe-integer inputs and modeled operators only** *(corr. 08)*. Inputs are a separate problem: callers can pass 1.5, NaN, ±∞ or −0, so the settled model is `JsNum := int i \| nonInt` (D-3), or an explicit safe-int input assumption per parameter in the report. `%` → `Int.tmod`, `Math.floor(a/b)` → `Int.fdiv`, `Math.trunc` → `Int.tdiv`, bitwise ops → ToInt32 wrap; −0 is carried where observable or refused. Unlike Rust, JS overflow is silent, so `fail` is a model-completeness obligation, not a runtime panic.
- Division, `%`, fractional literals, `Math.floor(a / b)` and similar get dedicated checked models (`intDiv` when the pattern proves integrality); otherwise `fail`.
- A full `Float64` model can come later for numeric code. `bigint` → `Int` exactly.
- This replaces SUB-R-141/186-style special cases (Infinity as `Option Nat`, `isInteger` lowered to `true`).

## 6. Where ts-lean can beat Aeneas on trust: DRT built in

TS code *runs* in Node, and the generated Lean *runs* via `lake exe` (Lean is fast; Cedar reports a 6 µs median per case for its Lean authorizer vs 10 µs for Rust *(corr. 08)*). So ts-lean can ship **translation validation as a standard feature**:

- Generate inputs from the checker types (type → fast-check arbitrary; Effect/zod schemas through their own arbitraries).
- Run the TS function and the generated Lean function on each input and compare (JSON-serialized results, including `throw` vs `ok`).
- Also run a curated test262 subset through the builtins library.

This gives empirical evidence for the three home-made trusted components: the front-end, the ownership analysis, and the builtin models. That's the Cedar DRT method, aimed at the translator itself.

## 7. What the current codebase becomes

| Today (effect-lean) | ts-lean |
|---|---|
| `tools/tsgoparse` + `src/parseTree.ts` | deleted; `ts-lean-front` uses `typescript/unstable/sync` |
| `src/extract.ts` (4.7k lines, idiom recognizers) | `ts-lean-front`: generic TSIR lowering (no idiom recognizers) + ownership/effect analysis |
| `src/elir.ts` (ELIR, expression-level, Effect-shaped) | TSIR JSON schema (statements, loops, try/throw, typed, versioned) |
| `src/emitLean.ts` (functional, termination synthesis) | translator: TSIR → Lean in `JsResult`, loops via `partial_fixpoint` |
| `lean/EffectLean/Core.lean` | `TsLean/Std/…`: `JsResult`, `JsNum`, builtins models + spec lemmas, `WP` instances |
| `src/effect-adapter.ts`, svc-0 ports | `TsLean/Lib/Effect.lean` + front-end library model (one adapter among others) |
| subset spec (124 idiom-level rules) | per-construct semantics spec (one row per TS construct: its model, its refusal, its test262/DRT evidence) |
| `fixtures/`, goldens, BDD, evidence/report tooling | kept as the regression corpus and product shell |
| existing proofs in `lean/` + goldens | ported; any proof relying on `Nat` saturation fails, which is intended |

## 8. Phased plan (research output only)

| Phase | Deliverable | Exit criterion |
|---|---|---|
| 0 | `ts-lean-front` skeleton on the TS 7 checker; TSIR v0 schema (JSON, versioned) | all current fixtures produce TSIR; schema documented |
| 1 | Lean library core: `JsResult` (`ExceptT JsFault Option`), `JsNum` (D-3), `WP` instances for `Std.WP` (D-2), Array/String basics + spec lemmas | `vcgen`/`grind` proves 3 golden theorems on the new model |
| 2 | Translator for the pure + local-mutation subset; loops via `partial_fixpoint`; External templates | all existing pilot theorems re-proved, with no idiom recognizers |
| 3 | Ownership analysis (Tier 1) with backward functions for owned parameter mutation | refusal diagnostics on the alias examples; DRT green |
| 4 | DRT harness (type → arbitraries, `lake exe` oracle) + test262 subset in `pnpm check` | zero divergences on the corpus |
| 5 | Library models: Effect, Promise/async (sequential), Map/Set/JSON | qadi pilot re-verified through adapters |
| 6 | Generality corpus: 2–3 non-Effect OSS TS libraries | a published coverage/refusal report |
| 7 | Tier 2 heap model | aliasing examples verified instead of refused |

## 9. Decisions to take before Phase 0

1. **Translator implementation language.** Aeneas uses OCaml. For ts-lean, **TypeScript for the front-end** is forced by the TS API. For the translator, either TS (one ecosystem, reuse today's emitter know-how) or **Lean itself** (read the TSIR JSON → build `Syntax` via metaprogramming; the translator could later be verified in Lean). Recommendation: TS now, behind the JSON IR boundary, so it can move later.
2. **Name and repo split.** Two packages, like Charon/Aeneas: `ts-lean-front` (IR) and `ts-lean` (translator + Lean library). Rename effect-lean as a controlled change.
3. **Talk to the Aeneas team.** Their Lean library design (`Result` over interaction trees, `Step` tactic, scalar automation) is directly reusable in spirit, maybe in code. Also consider LemmaScript's authors (06 §1) to avoid duplicated effort.

## Sources

- [Aeneas repo](https://github.com/AeneasVerif/aeneas): pipeline, backends, limitations, External templates; library at `backends/lean/Aeneas/{Std,Tactic}` (Lean `v4.31.0`, Apache-2.0; `Std/Primitives.lean` defines `Result` over `RustEffect` with `partial_fixpoint_monotone`)
- [Charon repo](https://github.com/AeneasVerif/charon), [Charon: An Analysis Framework for Rust (arXiv 2410.18042)](https://arxiv.org/pdf/2410.18042), [Charon usage](https://github.com/AeneasVerif/charon/blob/main/docs/usage.md)
- [Lean use case: Aeneas](https://lean-lang.org/use-cases/aeneas/), [Aeneas projects](https://aeneasverif.github.io/projects/)
- [Scaling Verification of Cryptographic Software with Aeneas, Rust, and Lean (arXiv 2609.15648)](https://arxiv.org/abs/2609.15648), [Microsoft Research: SymCrypt](https://www.microsoft.com/en-us/research/blog/verifying-rust-cryptography-in-symcrypt-from-standards-to-code/)
- [A Rust-to-Lean Verification Pipeline with AI Provers (arXiv 2605.30106)](https://arxiv.org/html/2605.30106)
- [Lean `mvcgen` reference](https://lean-lang.org/doc/reference/latest/The--mvcgen--tactic/)
- TypeScript Design Goals (wiki): "Non-goal: apply a sound or 'provably correct' type system"
- [How We Built Cedar (DRT)](https://arxiv.org/pdf/2407.01688)
