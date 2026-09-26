# 06: ts-lean: verifying *any* TypeScript project, and what to reuse

> **Errata (08):** corrected after the second-pass review in [08-review.md](08-review.md). The changed statements are marked *(corr. 08)*.

Date: 2026-09-25. Direction given: effect-lean becomes **ts-lean**, a TS → Lean verifier for any TypeScript project. Effect is one supported library, and qadi is only a sample project.

This **supersedes 05's recommendations**. Cedar was a qadi-specific answer, and replacing the translator with a hand-written model (05-B) contradicts the product goal. The DRT technique from 05-B stays, but in a new role: validating the translator (§3.8).

---

## 1. There's no off-the-shelf TS → Lean tool. There are off-the-shelf parts

| Prior art | What it is | Status (Sep 2026) | Take from it |
|---|---|---|---|
| **LemmaScript** (midspiral) | TS + `//@` specs → Dafny or Lean 4 (via Velvet/Loom) | "Tech Preview", MIT, ~100★, **25 listed case studies incl. brownfield OSS** (hono CVEs, casbin, xyflow, Infisical), Lean backend on forked Velvet/Loom at Lean 4.24, ts-morph (TS 5), `number` → unbounded Int, no Effect/async *(corr. 08)* | closest competitor/partner; its annotation syntax and subset choices |
| **coq-of-ts** (Formal Land) | TS → idiomatic Coq, type-directed (uses TS type info) | WIP; repo URL now 404 (moved or removed) | confirms "type-directed translation" is the right design |
| **Aeneas + Charon** | Rust → LLBC (IR) → pure Lean | used on Microsoft SymCrypt (16.7 KLOC Rust / 237 KLOC Lean) | the **architecture**: IR boundary, scalar model, opaque externals, the precedent PRD §6.3 already cites |
| **Hax** (Cryspen) | Rust → F*/Rocq/Lean | used for libcrux | backend-independent IR plus multiple provers |
| **Strata** (AWS, `strata-org/Strata`) | Lean-based platform: dialects, Laurel IVL, VC generation → cvc5/z3; **Python front-end (now `Strata-Python`) and a Java verifier (`jverify`); Laurel already has heap-parameterization, exception-elimination and coroutine passes** *(corr. 08)* | active, 1.1k commits, Apache/MIT, "may be breaking changes" | a candidate **target IR** instead of a home-made ELIR + emitter (§4) |
| **Velvet / Loom** (NUS VERSE lab, CAV'26) | Dafny-style verifier *embedded in Lean*: shallow monadic embedding, invariants, SMT-style automation, foundational | research library, 2025–26 | target style for imperative code; LemmaScript already targets it |
| **Lean core VC generation (`Std.WP` + `vcgen`; formerly `Std.Do`/`mvcgen`) + `grind`** *(corr. 08: `Std.Do` proof mode deprecated 2026-09-24, lean4 #15290; `vcgen` still behind `experimental.vcgen`)* | VC generation for Lean `do`-programs (`let mut`, `for`, early `return`, `ExceptT`/`StateT`/`EStateM`), discharged by `grind` | in **Lean core**, available in the repo's pinned `4.34.0`; being renamed `mvcgen` → `vcgen`; a faster `mvcgen'` is experimental | **the most stable way to verify imperative code in Lean**, maintained by the Lean FRO |
| **ESMeta** (KAIST) | mechanized ECMA-262 extracted from the spec text; interpreter, conformance-test synthesis | active, used around TC39/test262 | an executable oracle for JS semantics |
| **test262** | the official ECMAScript conformance suite | every engine uses it | semantic regression tests for the translator |
| Gillian-JS / JaVerT, KJS, JSCert | formal JS semantics (separation logic / K / Coq) | research, mostly ES5 | reference for the heap model only |

**Conclusion:** the *translator* (TS → Lean) has to be ts-lean's own. That's the product. **Almost everything around it can be reused**: the front-end (TS 7 checker), the verification machinery (Lean core `vcgen` + `grind`, or Strata), the semantic reference (ECMA-262 via ESMeta and test262), the input generation for validation (fast-check), and the architecture (Aeneas). What's home-made today and *shouldn't* be is exactly what's growing fastest in `extract.ts`.

---

## 2. What in today's code blocks "any TypeScript"

| Blocker | Evidence | Why it breaks generality |
|---|---|---|
| **`number` → `Nat` erasure** (a soundness issue, not just a scope issue) | `src/extract.ts:27-31` `NumberKeyword: "Nat"`; `-` is in `BINOP_TOKENS`; SUB-R-186 lowers `Number.isInteger/isFinite(x)` to the constant `true` | In JS, `3 - 5 === -2`; in Lean `Nat`, `3 - 5 = 0`. Any theorem about a balance, counter or index that subtracts is proved about a **different program**. Also `0.1 + 0.2`, `NaN`, `-0` and `Infinity`. The PRD's own posture (§48: never silently wrong) requires fixing this before generalizing |
| **Effect hardcoded in the core** | `src/effect-adapter.ts`, `svc-0` ports in ELIR, gen-as-identity lowering (`src/elir.ts` header) | Effect should be one *library adapter* next to Promise/async, plain classes, zod, etc. |
| **Idiom-specific resynthesizers** | `iterativeJsonDepthWalk`, `iterativeRoleSetWalk`, `groupByHeadWalk`, `plainForOfSetFold` … (`src/extract.ts:3111-4060`, 92 `synN` calls); subset rules cite "qadi's own X idiom" | Every new project needs new recognizers. That's pilot-specific code, and it can't scale to "any project" |
| **Syntax-only front-end** | see 01 | overloads, generics, inferred types, re-exports and aliasing are all out of reach without the checker |
| **Purely functional target** | golden `.lean` files have no `do`/`let mut`; loops have to be rewritten into recursion | forces the resynthesis above; imperative TS has no direct image |
| **No heap / aliasing model** | ELIR has no references; `objupd` is a functional update | fine for readonly data, unsound for code that mutates an object shared through two references |

---

## 3. Target architecture: reuse per layer

```text
 TS project (tsconfig)                                       REUSED            HOME-MADE
 ─────────────────────────────────────────────────────────────────────────────────────────
 1 Front-end     TS 7 native API: Program + Checker           typescript@7 (pinned)
 2 Selection     which functions to verify; everything else                        ✓ small
                 becomes opaque + contract
 3 Lowering      typed AST → TS-IR (control flow kept,                              ✓ core
                 types from the checker, effects explicit)    design: Aeneas/Hax
 4 Semantics     number/string/array/object/exceptions/async  reference: ECMA-262,
                 decisions, each documented and tested        ESMeta, test262
 5 Lean target   `do`-notation (let mut, for, return, throw)  Lean core, Std.Do
                 in ExceptT / StateT over a heap when needed
 6 Proving       user theorems; vcgen + grind/omega/simp       Lean core (+ Batteries/
                                                              Mathlib optionally)
 7 Libraries     adapters: ECMAScript builtins, Promise,                            ✓ per lib
                 Effect, … as Lean models + contracts
 8 Validation    DRT: `lake exe` model vs Node on generated   fast-check,
                 inputs; test262 subset for semantics          @effect/vitest it.prop
 9 Evidence      report, trust model, traceability                                  ✓ (existing)
```

### 3.1 Front-end: TS 7 native API

Covered in 01–04. The whole checker is available (`typescript/unstable/sync`), which is essential for general TS: overload resolution (`getResolvedSignature`), inferred types, generics instantiation, narrowing (`getTypeAtLocation` at each use site gives the *narrowed* type), and cross-module symbols.

### 3.3 Lowering: design an IR the Aeneas way, not idiom by idiom

- Keep TS's **control flow structure** (blocks, `if`, loops, `break`/`continue`, `return`, `try`/`throw`) in the IR instead of recognizing loops and rewriting them into recursion.
- Every IR node carries its **checker type**. The IR is typed.
- Effects are explicit per function, inferred from the body: pure, may-throw, mutates-heap, async, library effect (e.g. Effect).
- Anything the IR can't express is a **located refusal** (keep the existing E-code discipline).

### 3.4 Semantics: use ECMA-262 as the ground truth and decide explicitly

| TS construct | Recommended Lean model | Precedent |
|---|---|---|
| `number` | **Default: `Int` with safe-integer obligations.** Each `+ - *` produces a VC "result is within ±(2^53−1)", or lowers to a checked operation returning `Except RangeError`. Division, `%` and fractional literals refuse unless a Float mode is enabled. Opt-in: an IEEE-754 binary64 model | Aeneas models Rust machine integers exactly this way (checked ops returning `Result`) |
| `bigint` | `Int` (exact) | — |
| `string` | `String` (note: JS strings are UTF-16 code-unit sequences; `.length` and indexing must be modeled on UTF-16, not Lean's `String` code points) | ECMA-262 §6.1.4 |
| `boolean`, literal unions, discriminated unions | `Bool`, inductives | current emitter already does this |
| `T \| undefined`, `T \| null` | `Option T` (distinguish null vs undefined where observable) | — |
| readonly arrays/objects | `List`/`Array`, `structure` | current |
| **mutated** objects/arrays shared by reference | `StateT Heap` with references (only for functions whose effect analysis says they mutate through an alias) | Gillian-JS / JaVerT heap; Velvet/Loom effects |
| `throw` / `try` | `ExceptT JsError` | — |
| `async`/`Promise` | an opaque `Async` monad with a `WP` instance (sequential semantics under explicit assumptions) | `Std.Do` custom-monad support |
| classes | structures + method functions; `this` explicit | — |

Each row gets a test262-derived semantic test set and DRT coverage (§3.8). That turns "semantics decisions" from prose into evidence.

### 3.5 Lean target: `do`-notation plus Lean core `vcgen`, not resynthesized recursion

TS code like

```ts
let total = 0
for (const x of xs) { if (x.ok) total += x.amount }
return total
```

has a near-literal Lean image:

```lean
def sumOk (xs : List Item) : Except JsError Int := do
  let mut total := 0
  for x in xs do
    if x.ok then total ← checkedAdd total x.amount
  return total
```

and is verified with loop invariants through `vcgen` + `grind`. *(corr. 08: this is in Lean core but **not** stable. `mvcgen` is marked experimental in 4.34, and the `Std.Do` proof mode was deprecated in favour of `Std.WP` on 2026-09-24. See 08 D-1/D-2 for the settled loop and VC strategy.)* It removes the need for per-idiom recognizers: the translation stays syntax-directed and uniform, and the proof effort moves to invariants, which is where it belongs. The existing functional emission can stay as an optimization for expression-level pure code.

(Velvet/Loom offers the same model with more automation and is what LemmaScript uses. It's worth a spike, but it's research-grade, while `Std.Do` ships with Lean.)

### 3.6 Proving: reuse Lean's automation

Use `grind`, `omega`, `simp`, `decide` and `bv_decide` (all core), plus optional Batteries/Mathlib lemmas. Don't write custom tactics, except thin `simp` sets for the builtins library. (The Cedar lesson: start with small `simp` customizations.)

### 3.7 Libraries as adapters

- **ECMAScript builtins** (`Array.prototype.map/filter/find/some/every/reduce`, `Map`, `Set`, `String` methods, `Math`, `JSON`): one Lean module with executable models plus lemmas. Built once, used by every project. This is the equivalent of Aeneas's Rust standard-library models.
- **Effect**: an adapter mapping `Effect<A, E, R>` → a monad with an `E` channel and an `R` environment. Services become record parameters (today's `svc-0`, generalized). No longer core.
- **npm dependencies and anything unselected**: opaque functions with **contracts** (pre/post). The PRD's `Contracts/` concept already fits. Contracts are validated by DRT against the real dependency, so they aren't just trusted.

### 3.8 Validation: use DRT to shrink the translator's trust base

The translator is home-made and unverified (PRD §57 TCB). The stable, industry-proven way to earn trust in it is the **Cedar DRT method, aimed at the translator**:

1. For each translated function, compile the generated Lean with `lake build` into an executable that reads and writes JSON lines (`Lean.Json` is in core).
2. Generate inputs from the **TS types via the checker** (a type → fast-check arbitrary mapper; for Effect Schemas, `@effect/vitest` `it.prop` / `effect/unstable/arbitrary` already do it).
3. Run the original TS in Node and the Lean executable on the same inputs; any divergence is a translator bug (or an unmodeled semantic, which then becomes a refusal).
4. Run a curated **test262** subset through the same pipeline for the builtins models.

This is what makes a claim like "proved about the code you ship" credible for general TS, and, *with the canonical encoding and negative-number generators of 08 D-8*, it catches bugs like `number → Nat` *(corr. 08: not automatically)* (any generated `a < b` input to a subtraction diverges).

---

## 4. Build vs reuse: the one real choice (Lean `do` + `vcgen` vs Strata)

| | **A. Emit Lean `do` code, verify with `Std.Do`/`vcgen`** | **B. Emit Strata (Laurel/Core dialect), verify with Strata's VC gen + SMT** |
|---|---|---|
| Maintainer | Lean FRO (core) | AWS (strata-org) |
| Stability | in core but **moving**: `Std.Do` deprecated → `Std.WP` + `vcgen` (experimental flag) *(corr. 08)* | "under active development, breaking changes" |
| Proof style | interactive + `grind` automation, fully foundational | SMT-first (cvc5/z3), Lean-formalized semantics |
| Precedent | Lean tutorials, LemmaScript (via Velvet) | Strata's own Python front-end |
| What ts-lean still writes | TS-IR → Lean text emitter, builtins library | TS → Laurel front-end, builtins as Laurel models |
| Fit with existing proofs in `lean/` and the goldens | direct | new target, existing proofs don't carry over |

**Recommendation: A as the main path** (*corr. 08: not "most stable"; see the API churn in EV-12*; keeps the existing Lean investment, foundational). **Run a time-boxed spike of B**: lower 3 fixtures to Laurel and compare the proof effort, since an AWS-maintained IVL with SMT automation could remove the emitter and much of the proof work. Revisit it if Strata stabilizes.

**LemmaScript**: it targets the same goal. Before building further, read its subset and annotation design, and consider contacting its authors. At minimum, keep `//@ requires/ensures` compatible so users can move between the two.

---

## 5. Suggested migration path (research output only, nothing implemented)

1. **Fix soundness first.** Replace `number → Nat` with `Int` + safe-integer obligations (or refusal), and remove SUB-R-186's constant lowerings. Re-prove the goldens; any proof that breaks was relying on saturation.
2. **Front-end** onto the TS 7 checker (01–04).
3. **Typed TS-IR** that keeps control flow. Effect moves into an adapter. Idiom recognizers are retired once the `do`-notation target covers their loops.
4. **Lean `do` + `vcgen` target** and an ECMAScript builtins library in Lean.
5. **DRT harness** (checker-type → fast-check arbitraries; `lake exe` oracle) plus a test262 subset, wired into `pnpm check`.
6. **Library adapters**: Effect (port of today's `svc-0`), Promise/async, then contracts for npm deps.
7. **Rename** effect-lean → ts-lean (package, Lean namespace `EL.*`, docs, PRD scope §4) as a controlled change.
8. **Proof-of-generality corpus**: besides qadi, pick 2–3 non-Effect open-source TS projects (for example a date/validation/parsing library) as acceptance targets, so the "any TypeScript" claim is measured rather than asserted.

## Sources

- [LemmaScript](https://github.com/midspiral/LemmaScript)
- [Formal Land: TypeScript verification](https://formal.land/docs/verification/typescript), [coq-of-ts](https://github.com/formal-land/coq-of-ts) (404 at time of check)
- [Aeneas](https://github.com/AeneasVerif/aeneas), [Aeneas SymCrypt report (arXiv 2609.15648)](https://arxiv.org/abs/2609.15648), [Lean use case: Aeneas](https://lean-lang.org/use-cases/aeneas/)
- [Strata](https://github.com/strata-org/Strata), [Strata on Reservoir](https://reservoir.lean-lang.org/@strata-org/Strata), [Strata-Boole](https://github.com/strata-org/Strata-Boole)
- [Velvet](https://github.com/verse-lab/velvet), [Loom](https://github.com/verse-lab/loom), [Velvet paper (CAV'26)](https://verse-lab.org/papers/velvet-cav26.pdf)
- [Lean reference: the mvcgen tactic](https://lean-lang.org/doc/reference/latest/The--mvcgen--tactic/), [mvcgen tutorial](https://lean-lang.org/doc/tutorials/latest/mvcgen/), [Lean 4.32.0 release notes](https://lean-lang.org/doc/reference/latest/releases/v4.32.0/)
- [ESMeta](https://github.com/es-meta/esmeta), [Trusted JavaScript Language Environments with ESMeta (PLDI'25 RPLS)](https://pldi25.sigplan.org/details/rpls-2025-papers/5/Trusted-JavaScript-Language-Environments-with-ESMeta)
- [How We Built Cedar (DRT method)](https://arxiv.org/pdf/2407.01688)
- Local: `src/extract.ts:27-31`, `spec/subset/002-supported-subset-v1.md` (SUB-R-141, 186, 198), `lean-toolchain` (4.34.0), `fixtures/golden/combining-algorithms.lean`
