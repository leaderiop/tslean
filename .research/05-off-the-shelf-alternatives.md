# 05: Off-the-shelf alternatives to the home-made extractor

> **Errata (08):** corrected after the second-pass review in [08-review.md](08-review.md). The changed statements are marked *(corr. 08)*.

Date: 2026-09-25. Follow-up question: *"Is there something already stable and well used instead of a home-made solution?"*

## The honest framing

No stable, widely used tool translates **TypeScript/Effect** code into Lean proofs. That's the niche effect-lean created for itself, and it's why the extractor is home-made. The closest thing, LemmaScript, is a tech preview with no Effect support (§E).

The mature industry practice solves the same problem ("prove the critical rules, trust the code that ships") **without translating source code at all**. The stable options are:

| # | Approach | Maturity | Keeps Lean? | Keeps TS as the shipped code? | Fit |
|---|---|---|---|---|---|
| **A** | **Cedar** (AWS policy language, Lean-verified) for the qadi authorization kernel | Production: AWS Verified Permissions, CNCF Sandbox (2026), `@cedar-policy/cedar-wasm` 4.13.x on npm *(corr. 08)* | yes (Cedar's own Lean spec and proofs) | the TS app calls Cedar via WASM | **Very high for qadi.** It's the same domain |
| **B** | **Verification-guided development** (Cedar's own method): hand-written Lean model + Lean proofs + differential random testing (DRT) against the TS implementation | Production method at AWS; built from stable parts only (Lean 4, fast-check, Effect Schema) | yes | yes, unchanged | **High, general.** It replaces the extractor |
| C | **Dafny** kernel compiled to JavaScript | Dafny is mature (AWS); the JS backend is supported but less used than Java/.NET/Python | no (Dafny instead) | generated JS wrapped in TS | medium |
| D | **Rust kernel + Aeneas → Lean**, shipped to TS via WASM | Aeneas is used on Microsoft SymCrypt (ML-KEM, SHA-3); the tooling is still research-grade | yes | no: Rust becomes the source of truth | low–medium |
| E | **LemmaScript** (TS + `//@` annotations → Dafny/Lean) | Tech preview, about 100 stars, MIT | yes | yes | watch, don't adopt |
| F | **Quint / TLA+** for stateful workflows (idempotent payment, state machines) plus trace-driven tests | TLA+ is widely used in industry; Quint is maintained (Informal Systems) | no (different checker) | yes | complementary |

## A. Cedar: replace the home-made authorization kernel (qadi)

The pilot target is qadi's **authorization decision engine** (`docs/pilot-charter-qadi.md`). The best-known formally verified authorization engine in industry already exists:

- **Cedar**: an open-source policy language and engine from AWS. Its semantics are specified and proved in **Lean** (`cedar-spec`), and the production Rust engine is checked against that Lean model with millions of differential random tests. The paper reports 4 validator bugs found by proofs and 21 more found by DRT/PBT.
- **Usable from TypeScript today:** `@cedar-policy/cedar-wasm` (ESM, Node CJS and web builds, generated TS types).
- **Verifies *your policies*, not just the engine:** `cedar-policy-symcc` compiles policies to SMT and proves "never errors / always denies / subsumption / equivalence / disjointness". It returns concrete counterexamples, and the symbolic compiler is itself verified in Lean (SymCert). That's what qadi's invariant register (INV-QD-*) is really asking for, answered by a verified tool.

How qadi's pilot invariants map:

| qadi invariant | In Cedar |
|---|---|
| INV-QD-007 defaults fail closed | Built into Cedar's semantics: default deny, proved in `cedar-spec` |
| INV-QD-006 failure ≠ denial | Cedar returns errors separately from the decision; the "never errors" property is checkable with SymCC |
| INV-QD-016 batch = per-element | Each `isAuthorized` call is independent by construction |
| INV-QD-015 incomparable labels deny both ways (Bell–LaPadula with compartments) | Expressible as a policy: `principal.level >= resource.level && principal.compartments.containsAll(resource.compartments)`. Proving that it **denies incomparable pairs** is a SymCC property over *all* requests, not a sample |
| INV-QD-017 stop at the first rule that can't be overridden (combining algorithms) | **Doesn't map directly.** Cedar's combining is fixed: any `forbid` wins, else any `permit`, else deny. It has no ordered rule lists and no first-applicable. This is a real semantic change that qadi's owner would have to accept |

Verdict: if qadi can live with Cedar's fixed combining semantics, this replaces the pilot's entire verified kernel with a stable, audited, Lean-verified product. That's far stronger evidence than a home-made extractor can give, because both the engine proofs and the policy-analysis proofs are maintained by AWS and a community. If qadi *must* keep ordered combining algorithms, use B for the kernel and Cedar's approach as the template.

## B. Verification-guided development (DRT): drop the extractor, keep Lean

This is the same method Cedar uses, applied to effect-lean's general goal ("prove the important business rules of an Effect app").

```text
             ┌──────────────────────┐
  spec  ───▶ │ Lean model (by hand) │──▶ Lean proofs of invariants (kernel-checked)
             └─────────┬────────────┘
                       │  compiled with `lake build` to a native executable
                       ▼  (reads/writes JSON lines; Lean.Json is in core)
  TS/Effect impl ◀─── differential random testing ───▶ Lean model executable
          ▲             (fast-check / @effect/vitest `it.prop`,
          │              inputs generated from the SAME Effect Schemas)
   production code
```

Every part is stable and already in, or next to, this repo:

- **Lean 4 + Lake.** Already used (`lean/`, `lakefile.toml`). The model is written *for proving*: idiomatic Lean with structural recursion and no resynthesized loops.
- **fast-check.** The de-facto JS property-testing library, already installed (`fast-check@3.23.2` via `@effect/vitest`).
- **`@effect/vitest` `it.prop`**: "Runs an Effectful property test using Schema or Arbitrary inputs" (`node_modules/@effect/vitest/dist/index.d.ts:53`). Plus `effect/unstable/arbitrary`. Input generation comes straight from the app's Effect Schemas, so no generators need writing by hand.

What this removes: `src/extract.ts` (4.7k lines), `src/emitLean.ts` (1.9k lines), ELIR, the TS front-end question in 01–04 entirely, and the ~124-rule subset spec. The team maintains a Lean model roughly the size of the business rules (Cedar: 897 LOC of Lean model for 4,877 LOC of production Rust evaluator/authorizer; 1,673 vs 15,693 overall *(corr. 08)*).

What it changes in the claim, stated plainly:

- The proof covers the **model**. The link from model to code is **high-volume testing**, not translation. That's weaker in principle than a verified translation.
- But today's extractor is **not verified either**. PRD §57 lists "Effect Lean extraction logic" as part of the TCB. So today's claim is also "proof of a model that an unverified tool says matches the code". DRT gives an independent, measurable, reproducible check of that match (Cedar: millions of cases per night), and it works for *all* TS/Effect code, not just a supported subset.
- The PRD already has a place for this: §46 "Differential Validation" and §49 "Property-Based Testing". Under B, they go from supporting evidence to the correspondence mechanism.

## C. Dafny → JavaScript

Mature verifier (Z3-based), widely used at AWS. It compiles to JS. You'd write the critical kernel in Dafny, compile it, and wrap the output in a TS module.

- Pros: the shipped code *is* the verified code (no correspondence gap).
- Cons: you lose the Lean investment (the Lean proofs in `lean/`); the generated JS isn't idiomatic and uses its own big-integer and sequence runtime; there's no Effect integration; and the JS backend sees less production use than Dafny's Java/.NET/Python backends.

Choose C only if "shipped code = verified code" is non-negotiable *and* the kernel is small and pure.

## D. The "bring Rust" route done properly: Rust + Aeneas

If you want Rust, this is the one path where Rust genuinely helps: write the kernel in safe Rust, extract it to Lean with **Charon + Aeneas** (the architecture PRD §6.3 already cites as its precedent), prove it in Lean, and ship it to the TS app via `wasm-bindgen`.

- Pros: a real, maintained source→Lean translator with serious users (Microsoft SymCrypt: 16.7 KLOC of Rust, 237 KLOC of Lean proofs).
- Cons: the business logic moves out of TS/Effect into Rust, which is a different product from "verify your Effect app". Aeneas is still research tooling (the tech report is dated Sep 2026). And WASM adds a boundary.

This is the right answer to "should we bring Rust?" only if the team is willing to write the critical kernel *in Rust*. Using Rust to **parse TS** (oxc) remains a no (see 02).

## E. LemmaScript (the closest prior art)

It does exactly what effect-lean does, for plain TS: `//@` annotations → Dafny or Lean 4 (via Velvet/Loom). It's self-described as a **"Tech Preview"** whose semantics and ergonomics are still evolving, with no Effect support. It isn't a stable dependency. Still worth reading for its TS subset and spec-annotation design, and possibly worth a conversation (collaborate rather than duplicate).

## F. Quint / TLA+ for stateful workflows

The features `idempotent_payment`, `state_machine` and `resource_lifecycle` are about *protocols over time* (retries, concurrency, lifecycle). The extractor's gen-as-identity lowering can't model those (see the ELIR header in `src/elir.ts`). TLA+ (industry standard) or Quint (TLA+ semantics, TS-like syntax) model-check them, and Quint's ITF traces can drive fast-check / vitest scenarios against the real Effect code. This complements A/B; it doesn't replace them.

## Recommendation

1. **For the qadi pilot, evaluate Cedar first (A).** Run a one-day spike: express qadi's 5 pilot invariants as Cedar policies, and prove INV-QD-015/007 with `cedar-policy-symcc`. The one blocker to settle with the qadi owner is INV-QD-017 (ordered combining vs Cedar's forbid-wins semantics).
2. **For effect-lean as a product, pivot the core from "extract TS → Lean" to "Lean model + proofs + DRT against the Effect code" (B).** It uses only stable pieces already in the repo (Lean, fast-check, `@effect/vitest` `it.prop`, Effect Schema), and it removes ~6.6k lines of extractor/emitter plus the subset spec. It's also the method AWS uses in production for security-critical code. effect-lean's value then moves to what no one else ships for Effect: Schema-driven DRT harnesses, the evidence and report platform (VISION §98), and contracts.
3. **Keep F (Quint) in the backlog** for the stateful-workflow features.
4. **Don't adopt C/D/E now.** Revisit D only if a kernel is going to be written in Rust anyway, and revisit E if LemmaScript leaves tech preview and adds Effect.

If the extractor is kept anyway (to preserve the "translated from the actual code" claim), docs 01–04 still apply: move it onto the TS 7 native checker API, not oxc/Rust.

## Sources

- [Cedar: CNCF Sandbox (InfoQ, 2026)](https://www.infoq.com/news/2026/01/cedar-joins-cncf-sandbox/)
- [cedar-policy/cedar-spec: Lean spec + DRT](https://github.com/cedar-policy/cedar-spec)
- [How We Built Cedar: A Verification-Guided Approach (arXiv 2407.01688)](https://arxiv.org/pdf/2407.01688)
- [AWS Open Source Blog: Lean Into Verified Software Development](https://aws.amazon.com/blogs/opensource/lean-into-verified-software-development/)
- [Lean use case: Cedar](https://lean-lang.org/use-cases/cedar/)
- [Cedar security docs](https://docs.cedarpolicy.com/other/security.html)
- [@cedar-policy/cedar-wasm (npm)](https://www.npmjs.com/package/@cedar-policy/cedar-wasm), [README](https://github.com/cedar-policy/cedar/blob/main/cedar-wasm/README.md)
- [cedar-policy-symcc (docs.rs)](https://docs.rs/cedar-policy-symcc), [SymCert (Amazon Science)](https://www.amazon.science/publications/symcert-verifying-smt-based-policy-analyses)
- [Dafny](https://dafny.org/), [Dafny reference manual](https://dafny.org/latest/DafnyRef/DafnyRef)
- [Aeneas](https://github.com/AeneasVerif/aeneas), [Scaling Verification of Cryptographic Software with Aeneas, Rust, and Lean (arXiv 2609.15648)](https://arxiv.org/abs/2609.15648), [Microsoft Research: SymCrypt](https://www.microsoft.com/en-us/research/blog/verifying-rust-cryptography-in-symcrypt-from-standards-to-code/)
- [LemmaScript](https://github.com/midspiral/LemmaScript)
- Local: `node_modules/@effect/vitest/dist/index.d.ts:53-93` (`it.prop`), `node_modules/effect/package.json` (`./unstable/arbitrary`), `node_modules/.pnpm/fast-check@3.23.2`
