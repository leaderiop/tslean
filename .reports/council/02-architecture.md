# Effect Lean — Architecture Design

> **Document ID:** ARC-02 · **Version:** 0.2-baseline · **Date:** 2026-09-22 · **Status:** Baseline (post GXP-FI-02 inspection; records in .reports/review/)

## Contributors

| Persona | File | Architectural rationale contributed |
|---|---|---|
| Alonzo Church | @.agents/001-alonzo-church.md | IR nodes are typed λ-terms; beta-eta conversion discipline and definitional-equality alignment with the Lean kernel governs substitution design. |
| Eugenio Moggi | @.agents/006-eugenio-moggi.md | Computational metalanguage: values vs computations, `let`-binding, `Effect<R,E,A>` as monad plus context channel — the semantic core of §4. |
| Matija Pretnar | @.agents/010-matija-pretnar.md | Operations/handlers as the semantic substrate; equational laws for catch/finally that the `lean` package must carry. |
| Daniel Hillerström | @.agents/014-daniel-hillerstrom.md | Requirements rows lower to a concrete environment record; abstract effect signatures keep service internals opaque for modular proofs. |
| Leonardo de Moura | @.agents/027-leonardo-de-moura.md | Elaborator/DSL machinery hosts `effect_simp`/`effect_reduce`; Z3-heritage arithmetic discharge informs tactic design. |
| Sebastian Ullrich | @.agents/028-sebastian-ullrich.md | Deterministic compiler pipeline, pinned toolchains, LSP basis for the future `vscode` package; RC runtime bounds generated-code cost. |
| Mario Carneiro | @.agents/031-mario-carneiro.md | Tactic soundness discipline: metaprograms may only lose completeness, never kernel soundness; evaluate-then-reflect pattern for `effect_reduce`. |
| Xavier Leroy | @.agents/036-xavier-leroy.md | Per-pass correspondence (proved or validated) and compositional simulations; coinductive big-step semantics for divergence. |
| Andrew W. Appel | @.agents/037-andrew-w-appel.md | Foundational trust posture: trust only the kernel plus a stated IR semantics; extractor and compiler stay untrusted. |
| Gerwin Klein | @.agents/040-gerwin-klein.md | seL4-style three-level refinement ladder as the template for correspondence Levels 1→2→3 and proof engineering at scale. |
| Ralf Jung | @.agents/042-ralf-jung.md | Miri-style differential oracle for Level 1; model-derivation-by-testing for pinning TS/Effect semantics. |
| Son Ho | @.agents/046-son-ho.md | Aeneas/Charon pipeline is the direct blueprint: clean IR → functional translation with state monads; Charon IR definitions model the Effect IR. |
| Jonathan Laurent | @.agents/047-jonathan-laurent.md | Operational realities of IR stability, op/trait resolution, and backend churn; Charon issue history as the extractor risk register. |
| Aaron Turon | @.agents/066-aaron-turon.md | Structured-concurrency semantics path for V1+; precise vocabulary (spawn/join/interruption/supervision) for the future fiber model. |

---

## 1. Architecture Overview

### 1.1 Summary

Effect Lean is a four-stage toolchain — **extract → lower → prove → report** — with an explicit intermediate representation as the architectural seam. The PRD mandates this seam (§101): a direct TypeScript→Lean path would couple TS AST churn, Effect API evolution, semantic decisions, and Lean code generation into one fragile pipeline. The separation follows the Aeneas precedent (§6.3): `Rust → Charon → LLBC → Aeneas → Lean → proofs` maps to `TypeScript → tsc → Effect IR → Effect Lean → Lean → proofs` (@.agents/046-son-ho.md). Aeneas deliberately restricts itself to a supported subset; Effect Lean inherits that discipline (§6.3: "strong formal guarantees over a deliberately specified subset"), enforced by fail-closed extraction diagnostics rather than best-effort translation.

Two architectural invariants, held from day one:

- **Invariant A (fail-closed extraction).** Anything the extractor cannot represent with confidence becomes a diagnostic with a source span, never an approximate IR node (@.agents/037-andrew-w-appel.md: untrusted extractor; @.agents/047-jonathan-laurent.md: Charon's limitation documentation is a feature, not an embarrassment).
- **Invariant B (kernel-checked everything).** All semantic claims terminate in Lean kernel type-checking. Tactics and generators may fail to find proofs; they cannot fabricate them (@.agents/031-mario-carneiro.md, @.agents/027-leonardo-de-moura.md).

| ID | Decision | Rationale | PRD |
|---|---|---|---|
| ARC-D1 | Explicit Effect IR as the only seam between TS frontend and Lean backend | Decouples TS/Effect churn from semantic decisions; enables future backends | §101 |
| ARC-D2 | TypeScript Compiler API is the sole source of AST, symbols, and types | Reusing tsc avoids re-implementing parsing/type analysis; effort concentrates on recognition, IR, lowering | §102 |
| ARC-D3 | Effect API recognition by symbol identity (resolve → declare-site → classify), never text matching | `import { Effect } from "effect"` vs a local `const Effect` must not be confused | §103 |
| ARC-D4 | Two conceptual layers — Execution Model (map/flatMap/service lookup) vs Business Model (Payment, Receipt, Ledger) — with the proof experience exposing the Business Model | Proof reviewers reason in domain terms | §85 |
| ARC-D5 | Deterministic-by-construction generation (ordering, identifiers, serialization, formatting) | Git review, CI caching, debugging, reproducibility | §105 |

### 1.2 End-to-end pipeline

```mermaid
flowchart TB
    TS["TypeScript project (Effect subset)"] --> TSC["TypeScript Compiler API: AST + TypeChecker + symbols"]
    TSC --> EXT["extractor: Effect recognizer (symbol-identity based)"]
    EXT --> IR["Effect IR: versioned, serialized JSON"]
    IR --> VAL{"IR validation"}
    VAL -->|"invalid"| DIAG["Diagnostics with source spans (fail-closed)"]
    VAL -->|"valid"| LOW["compiler: IR to Lean lowering"]
    IR -.->|"golden tests"| GOLD["fixtures: golden IR corpus"]
    LOW --> MODEL["Generated Lean model: gated metalanguage terms"]
    MODEL --> SPEC["Specifications + external contracts (BDD-derived obligations)"]
    SPEC --> LEAN["Lean elaboration + kernel checking"]
    LEAN -->|"all obligations discharged"| REPORT["Verification report (CLI + CI artifact)"]
    LEAN -->|"obligations open"| REPORT2["Failure report: open goals with spans · gate: block (exit 1)"]
    REPORT --> GATE["KPI quality gates (GxP evidence check)"]
    REPORT2 --> GATE
    GATE -->|"evidence valid"| CIART["CI evidence artifact (ALCOA+ attributable)"]
    GATE -->|"evidence invalid"| ACT["Developer action: fix source or strengthen spec"]
    ACT --> TS
    DIAG --> ACT
```

The CI loop closes back to the source: a failed gate or a diagnostic re-enters at the TypeScript project, with the same commit producing byte-identical IR and Lean output (ARC-DET1–DET4). Every report carries the toolchain version matrix (ARC-DET5), the obligation list, and the external-contract dependencies it relied on (§27) so that GxP evidence review can attribute each claim. A failure report is attributable negative evidence in its own right: it carries top-level `gate: "block"` and CLI exit 1, and never satisfies the proof gate.

---

## 2. Component Specifications

Package and dataflow boundaries (dependency arrows point from consumer to provider):

```mermaid
flowchart LR
    subgraph TSside["TypeScript side: packages/"]
      EXTP["@effect-lean/extractor"]
      IRP["@effect-lean/ir: schema, validation, golden tests"]
      COMPP["@effect-lean/compiler: IR to Lean"]
      CLIP["@effect-lean/cli"]
      VSCP["@effect-lean/vscode (future)"]
    end
    subgraph LeanSide["Lean side: lean/"]
      CORE["EffectLean.Core: Result, Context, M, Cmd, run"]
      TACT["EffectLean.Tactics: effect_simp, effect_reduce"]
      GEN["ELGen.* generated modules"]
      PRF["Spec lemmas + contract instances"]
    end
    EXTP -->|"writes IR JSON"| IRP
    IRP --> COMPP
    COMPP -->|"emits .lean"| GEN
    CORE --> GEN
    CORE --> TACT
    GEN --> PRF
    TACT --> PRF
    CLIP --> EXTP
    CLIP --> COMPP
    CLIP -->|"lake build / lean check"| LeanSide
    VSCP -.->|"LSP, later"| CLIP
```

### 2.1 `extractor` — `@effect-lean/extractor`

| ID | Aspect | Specification |
|---|---|---|
| ARC-C1 | Responsibility | Load TS project; obtain `Program`; resolve symbols/types; identify Effect APIs structurally (ARC-D3); construct Effect IR; emit source maps and diagnostics (§20.1). |
| ARC-C1.IO | Inputs / outputs | In: `tsconfig`, source files. Out: IR JSON (schema per `@effect-lean/ir`), diagnostics stream, span table. |
| ARC-C1.DS | Key data structures | `RecognizerContext` (symbol → API classification cache); `IRBuilder` (AST walk stack with binder scope for de Bruijn assignment); `DiagnosticSink` (span-attributed). |
| ARC-C1.FM | Failure modes | Unsupported syntax/construct → diagnostic + skipped declaration, module still emitted with coverage manifest (fail-closed, Invariant A); tsc semantic errors → hard abort before IR emission; unresolvable symbol used as Effect API → diagnostic (prevents ARC-D3 confusion class). |
| ARC-C1.TCB | Trust posture | Untrusted (@.agents/037-andrew-w-appel.md). Defects may cause *missed* verification or false *failures*; the validation pass and golden corpus bound false-assurance risk (ARC-T5). |

### 2.2 `ir` — `@effect-lean/ir`

| ID | Aspect | Specification |
|---|---|---|
| ARC-C2 | Responsibility | Canonical IR schema; validation; serialization/deserialization; IR versioning; golden-test support (§20.2, §21). |
| ARC-C2.IO | Inputs / outputs | In: IR JSON from extractor. Out: validated, canonicalized IR; schema version constants consumed by compiler; golden-diff reports for CI. |
| ARC-C2.DS | Key data structures | `IRSchema` (JSON Schema, versioned); `Node` algebra (§4.1); canonical-JSON writer (sorted keys, stable floats); `GoldenCorpus` index over `fixtures/`. |
| ARC-C2.FM | Failure modes | Schema violation → reject with node path — including a gated `Call`/`GetService` missing the mandatory metadata of §3.5; version skew (IR schema vs compiler expectation) → explicit diagnostic (§106 discipline); non-canonical serialization → canonicalizer rewrites, never merges. |
| ARC-C2.P | Design constraint | IR is Lean-independent and expressive enough for future proof backends (§21); validity is checked without any Lean toolchain present. |

### 2.3 `compiler` — `@effect-lean/compiler`

| ID | Aspect | Specification |
|---|---|---|
| ARC-C3 | Responsibility | IR → Lean; type translation; effect translation; generated declarations, specifications, proof obligations; source mapping (§20.3). |
| ARC-C3.IO | Inputs / outputs | In: validated IR + spec annotations. Out: `ELGen.*` Lean modules (terms in the gated metalanguage, §4.3), gate/obligation declarations, Lean-side span comments for navigation. |
| ARC-C3.DS | Key data structures | `OpTable` (symbol → response type + contract references); `GateTable` (obligation ids ↔ Lean definitions); `NameSupply` (deterministic identifiers per the ARC-DET2 case-rules). |
| ARC-C3.FM | Failure modes | Unknown operation → emit `External` node bound to an explicit contract or reject (never guess semantics, §27); identifier collision → hash-derived suffix, deterministic; emission nondeterminism → guarded by golden round-trip test. |
| ARC-C3.TCB | Trust posture | Untrusted emission, kernel-checked result (@.agents/037-andrew-w-appel.md); worst case is a weaker spec or a build failure, surfaced as CI failure (ARC-T6). |

### 2.4 `lean` — `EffectLean` library

| ID | Aspect | Specification |
|---|---|---|
| ARC-C4 | Responsibility | Semantic runtime model: `Result`, `Effect`/`M`, `Context`/`Env`, `State`, resources, lemmas, tactics, specification helpers (§20.4, §25). |
| ARC-C4.IO | Inputs / outputs | In: generated modules + spec instances. Out: kernel-checked theorems; tactic proofs; axiom audit (`#print axioms` gate over all shipped theorems). |
| ARC-C4.DS | Key data structures | `Result E A` (§25); `Env` services record (§26); `M`/`Cmd` gated metalanguage (§4.3); contract typeclasses (§27). |
| ARC-C4.FM | Failure modes | Kernel rejection = build failure (correct behavior, Invariant B); tactic timeout → obligation stays open, reported with goal pretty-printed (never `sorry` in shipped artifacts; `sorry` is a CI error via axiom audit); unsound-looking lemma → code-review + regression lemma test. |
| ARC-C4.TCB | Trust posture | Split: `Core` (metalanguage + reference interpreter) is **trusted** (ARC-T2); tactics are trusted-for-completeness only (ARC-T3). Hand-written Core is minimized and covered by Level-2 semantics tests (@.agents/031-mario-carneiro.md). |

### 2.5 `cli` — `@effect-lean/cli`

| ID | Aspect | Specification |
|---|---|---|
| ARC-C5 | Responsibility | Subcommands `init`, `extract`, `check`, `report`, `prove`, `contract` (§20.5); orchestrates extractor → compiler → Lean toolchain; enforces version matrix (ARC-DET5). |
| ARC-C5.IO | Inputs / outputs | In: project dir + flags. Out: IR artifacts, Lean project, verification report (JSON + human), CI-consumable exit codes: `0` pass incl. proof gate green, `1` extraction/spec/diagnostic failures (EL1xxx, EL2xxx, EL5xxx), `2` proof-gate failure (mandatory policy), `3` toolchain mismatch (EL6xxx), `4` contract/config errors (EL13xx, EL4xxx). |
| ARC-C5.FM | Failure modes | Version mismatch → exit 3 with the five-version matrix printed (§106); Lean crash → report marks evidence "incomplete", never silently passes; partial runs write nothing into the evidence store (atomic artifact publication). |
| ARC-C5.GXP | GxP role | Report is the primary ALCOA+ evidence record: attributable (versions, spans, symbol ids), contemporaneous (CI run id), original (hash of IR + Lean inputs). |

### 2.6 `vscode` — `@effect-lean/vscode` (future)

| ID | Aspect | Specification |
|---|---|---|
| ARC-C6 | Responsibility | Diagnostics surfacing, proof status, source→Lean navigation, specification editing, proof-goal inspection (§20.6). |
| ARC-C6.IO | Inputs / outputs | In: span table + open-obligation report + Lean LSP. Out: editor decorations, click-through navigation (TS span ↔ generated Lean definition, via ARC-C3 source maps). |
| ARC-C6.FM | Failure modes | Degraded to read-only when CLI report stale; never blocks CI. Built on Lean's LSP foundation (@.agents/028-sebastian-ullrich.md). |
| ARC-C6.P | Phasing | Out of MVP; the architecture only guarantees that the *data* it needs (spans, gate ids, obligation status) is first-class in every earlier artifact. |

---

## 3. Effect IR Design

### 3.1 Design objectives and node taxonomy

The IR satisfies the seven objectives of §21 (deterministic, versioned, serializable, Lean-independent, backend-open, easier to reason about than TS AST, golden-test-stable). It represents *verification-relevant semantics*, not the TS AST (§21). Nodes fall into the 16-kind taxonomy of §22; the diagram shows the computation algebra with MVP status:

```mermaid
classDiagram
    class Node {
        <<interface>>
        +kind : NodeKind
        +meta : Meta
    }
    class Meta {
        +span : Span?
        +symbolId : SymbolId?
        +tsType : TypeRepr?
        +effectOp : String?
        +semanticCategory : Category
    }
    class Computation {
        <<abstract>>
    }
    Node <|-- Computation
    class Pure {
        +value : Value
    }
    class Fail {
        +error : Value
    }
    class Bind {
        +lhs : Computation
        +rhs : Lambda
    }
    class MapNode {
        +source : Computation
        +f : Lambda
    }
    class GetService {
        +service : ServiceTag
        +gate : GateRef?
    }
    class Provide {
        +svc : ServiceTag
        +impl : Lambda
        +body : Computation
    }
    class Call {
        +callee : Value
        +op : OpRef
        +args : List~Value~
        +errors : List~TypeRepr~
        +gate : GateRef?
    }
    class If {
        +cond : Value
        +then : Computation
        +else : Computation
    }
    class Match {
        +scrutinee : Value
        +cases : List~Case~
    }
    class Loop {
        +cond : Value
        +body : Computation
    }
    class Catch {
        +body : Computation
        +handler : Lambda
    }
    class Ensure {
        +body : Computation
        +finalizer : Computation
    }
    class StateGet {
        +ref : StateRef
    }
    class StateSet {
        +ref : StateRef
        +value : Value
    }
    class External {
        +contract : ContractRef
    }
    class Assert {
        +prop : PropRef
    }
    Computation <|-- Pure
    Computation <|-- Fail
    Computation <|-- Bind
    Computation <|-- MapNode
    Computation <|-- GetService
    Computation <|-- Provide
    Computation <|-- Call
    Computation <|-- If
    Computation <|-- Match
    Computation <|-- Loop
    Computation <|-- Catch
    Computation <|-- Ensure
    Computation <|-- StateGet
    Computation <|-- StateSet
    Computation <|-- External
    Computation <|-- Assert
```

| ID | Decision | Rationale | PRD / persona |
|---|---|---|---|
| ARC-IR1 | Node taxonomy fixed to the 16 §22 kinds; new kinds require an IR schema minor version | Golden-test stability; Charon's issue history shows taxonomy churn is the top extractor risk | §21–22, @.agents/047-jonathan-laurent.md |
| ARC-IR2 | MVP semantics covers `Pure, Fail, Bind, Map, Call, If, Match, GetService, Provide, StateGet, StateSet, External, Assert`; `Loop, Catch, Ensure` accepted in schema, lowered but proof support trails | Keeps sequential deterministic core reliable first (§31 sequencing principle) | §22, §31 |
| ARC-IR3 | `External` is the only door to non-modeled behavior and must reference a contract | The proof is only as strong as the external contract; reports must show contract dependencies | §27 |

Value expressions (operands) are a strict sub-algebra: `Var(de Bruijn index)`, `Lit`, `Lambda`, record/tuple/array constructors, and `Sym` (symbol reference). Values never contain computations — the Moggi separation (@.agents/006-eugenio-moggi.md) is enforced syntactically in the IR.

### 3.2 Variable representation: de Bruijn indices

| ID | Decision | Rationale |
|---|---|---|
| ARC-IR4 | Variables are de Bruijn indices; innermost binder = 0; parameters are binders pushed in declaration order (last param = 0 at body entry); `debugName` strings ride along as metadata only | Capture-avoiding substitution by construction — Church-style conversion discipline (@.agents/001-alonzo-church.md); names in metadata feed diagnostics without affecting semantics; matches how Lean's own kernel-safe term machinery is built and reviewed |
| ARC-IR4.V | IR validation recomputes index well-scopedness *and* index/`debugName` agreement on load: an in-scope index whose `debugName` disagrees with the binder at that depth is a validation failure, not merely an out-of-scope index | A dropped binder is a schema violation; a miscounted index silently binds the wrong variable — the exact capture class de Bruijn assignment exists to exclude |

Definitional equality on the Lean side (beta-eta, checked by the kernel) is the conversion the extracted terms must respect; the IR keeps terms small and explicit (`let`-shaped `Bind`) precisely so that unfolding and conversion behave predictably (@.agents/001-alonzo-church.md, @.agents/006-eugenio-moggi.md).

### 3.3 Type, effect, and row representation

| ID | Decision | Rationale | PRD / persona |
|---|---|---|---|
| ARC-IR5 | Type grammar: `Primitive, Literal, Record, Tuple, Array, Union, Option, Either/Result, Function, Service, Effect, State, Nominal` (§24). `Nominal` is a leaf reference to a declared domain type by `symbolId`, used where structure is irrelevant (result/error positions); the effect channel's `errors` array uses the `Nominal` form. Refinement/indexed/branded are *future* categories — the extractor must not prematurely reproduce the full TS type system | §24 explicitly warns against type-system completeness; structural kinds carry a nominal overlay (`nominal`/symbolId) so domain names survive into Lean diagnostics, while `Nominal` avoids re-inlining structure at use sites | §24 |
| ARC-IR6 | The effect channel of a definition is `{ requires : Row, errors : [Type], defects : excluded \| modeled }`, where `Row` is a duplicate-free ordered list of service tags | Requirements-as-rows (Hillerström) with an ordered canonical form for determinism; typed errors vs defects preserved per §30 | §24, §30, @.agents/014-daniel-hillerstrom.md |
| ARC-IR7 | `Provide` lowers to environment-record extension; abstraction of service internals is preserved so proofs compose across layers without exposing representations | Abstract effect signatures keep Lean proofs modular (@.agents/014-daniel-hillerstrom.md, ECOOP 2019 line) | §26 |

### 3.4 Services channel

The services channel is the formal counterpart of Effect's requirements/context system (§26): a definition of type `Effect Env Error ResultType` reads dependencies from an `Env` structure, never from globals. In the generated metalanguage, `GetService` compiles to a gated context read and `Provide` to record extension; external systems appear as typeclass-constrained operations (§27), so "program logic" stays separated from "behavior assumed of dependencies" (§26). Handler semantics for `Catch`/`Ensure` (and later interruption) follow the algebraic handler equations: the `lean` package carries the equational lemmas as first-class proof material (@.agents/010-matija-pretnar.md).

### 3.5 Metadata and source spans

Every IR node optionally retains: source file, source span, symbol identity, original TypeScript type, Effect operation, semantic category (§104). Metadata is mandatory in two places: definitions (spans are the join key for diagnostics, navigation, and GxP attribution) and every `Call`/`GetService` (operation identity drives gate attachment). Spans are `[startLine, startCol, endLine, endCol]` tuples against the original file — 1-based line and column, file-relative, columns counted in code points, end-exclusive — stable under extraction determinism rules (ARC-DET1).

### 3.6 Worked example: idempotent payment

Source (supported subset — sequential, typed errors only, no defects):

```ts
// src/domain/charge.ts
import { Effect } from "effect"
import { Ledger } from "../services/ledger.js"
import type { PaymentGateway, PaymentId, Amount, Receipt } from "../domain/types.js"

export const chargeIdempotent = (gateway: PaymentGateway, pid: PaymentId, amount: Amount) =>
  Effect.gen(function* () {
    const ledger = yield* Ledger
    const cached = yield* ledger.hasCharge(pid)
    if (cached) {
      return yield* ledger.replayResult(pid)
    }
    const receipt = yield* gateway.charge(pid, amount)
    yield* ledger.record(pid, receipt)
    return receipt
  })
```

Extracted Effect IR (schema `effect-lean.ir/module`, v1). De Bruijn discipline per ARC-IR4: at body entry `gateway`=2, `pid`=1, `amount`=0; each `Lambda` binder pushes. Binder stack at the `Ledger.record` call, innermost first: `receipt`=0, `cached`=1, `ledger`=2, `amount`=3, `pid`=4, `gateway`=5. Spans shown on every gated node, in the §3.5 convention (1-based, end-exclusive); `gate` fields reference the obligation table:

```json
{
  "schema": "effect-lean.ir/module",
  "irVersion": 1,
  "toolchain": { "effectLean": "0.1.0", "typescript": "5.6.2", "effect": "3" },
  "module": "src/domain/charge.ts",
  "obligations": [
    { "id": "gate:Env.wellFormed", "kind": "context-membership", "attach": "GetService" },
    { "id": "gate:Ledger.hasCharge.total", "kind": "totality", "attach": "sym:services.ts:Ledger.hasCharge" },
    { "id": "gate:Ledger.replay.consistent", "kind": "contract-precondition", "contract": "sym:services.ts:Ledger.replayMatchesRecord" },
    { "id": "gate:PaymentGateway.charge.oncePerKey", "kind": "contract-precondition", "contract": "sym:services.ts:PaymentGateway.oncePerKey" },
    { "id": "gate:Ledger.record.atMostOnce", "kind": "contract-precondition", "contract": "sym:services.ts:Ledger.atMostOncePerKey" }
  ],
  "decls": [
    {
      "id": "sym:src/domain/charge.ts:chargeIdempotent",
      "kind": "def",
      "name": "chargeIdempotent",
      "span": { "file": "src/domain/charge.ts", "start": [6, 33], "end": [16, 5] },
      "params": [
        { "name": "gateway", "type": { "kind": "Service", "tag": "PaymentGateway", "args": [] } },
        { "name": "pid", "type": { "kind": "Primitive", "base": "string", "nominal": "PaymentId" } },
        { "name": "amount", "type": { "kind": "Primitive", "base": "bigint", "nominal": "Amount" } }
      ],
      "effectType": {
        "kind": "Effect",
        "requires": ["Ledger"],
        "result": { "kind": "Nominal", "name": "Receipt", "symbolId": "sym:domain/types.ts:Receipt" },
        "errors": [{ "kind": "Nominal", "name": "PaymentRejected", "symbolId": "sym:domain/errors.ts:PaymentRejected" }],
        "defects": "excluded"
      },
      "body": {
        "kind": "Bind",
        "meta": { "span": [8, 5, 15, 19], "effectOp": "Effect.gen/yield*" },
        "lhs": {
          "kind": "GetService",
          "service": { "tag": "Ledger", "symbolId": "sym:services.ts:Ledger" },
          "gate": "gate:Env.wellFormed",
          "meta": { "span": [8, 27, 8, 33], "symbolId": "sym:services.ts:Ledger" }
        },
        "rhs": {
          "kind": "Lambda",
          "binder": { "debugName": "ledger" },
          "body": {
            "kind": "Bind",
            "lhs": {
              "kind": "Call",
              "callee": { "kind": "Var", "index": 0, "debugName": "ledger" },
              "op": { "symbolId": "sym:services.ts:Ledger.hasCharge", "name": "hasCharge" },
              "args": [{ "kind": "Var", "index": 2, "debugName": "pid" }],
              "resultType": { "kind": "Primitive", "base": "boolean" },
              "errors": [],
              "gate": "gate:Ledger.hasCharge.total",
              "meta": { "span": [9, 27, 9, 48], "effectOp": "Effect.flatMap" }
            },
            "rhs": {
              "kind": "Lambda",
              "binder": { "debugName": "cached" },
              "body": {
                "kind": "If",
                "cond": { "kind": "Var", "index": 0, "debugName": "cached" },
                "then": {
                  "kind": "Bind",
                  "lhs": {
                    "kind": "Call",
                    "callee": { "kind": "Var", "index": 1, "debugName": "ledger" },
                    "op": { "symbolId": "sym:services.ts:Ledger.replayResult", "name": "replayResult" },
                    "args": [{ "kind": "Var", "index": 3, "debugName": "pid" }],
                    "resultType": { "kind": "Nominal", "name": "Receipt" },
                    "errors": [],
                    "gate": "gate:Ledger.replay.consistent",
                    "meta": { "span": [11, 21, 11, 45], "effectOp": "Effect.flatMap" }
                  },
                  "rhs": {
                    "kind": "Lambda",
                    "binder": { "debugName": "cachedReceipt" },
                    "body": { "kind": "Pure", "value": { "kind": "Var", "index": 0, "debugName": "cachedReceipt" } }
                  }
                },
                "else": {
                  "kind": "Bind",
                  "lhs": {
                    "kind": "Call",
                    "callee": { "kind": "Var", "index": 4, "debugName": "gateway" },
                    "op": { "symbolId": "sym:services.ts:PaymentGateway.charge", "name": "charge" },
                    "args": [
                      { "kind": "Var", "index": 3, "debugName": "pid" },
                      { "kind": "Var", "index": 2, "debugName": "amount" }
                    ],
                    "resultType": { "kind": "Nominal", "name": "Receipt" },
                    "errors": [{ "kind": "Nominal", "name": "PaymentRejected" }],
                    "gate": "gate:PaymentGateway.charge.oncePerKey",
                    "meta": { "span": [13, 28, 13, 55], "effectOp": "Effect.flatMap" }
                  },
                  "rhs": {
                    "kind": "Lambda",
                    "binder": { "debugName": "receipt" },
                    "body": {
                      "kind": "Bind",
                      "lhs": {
                        "kind": "Call",
                        "callee": { "kind": "Var", "index": 2, "debugName": "ledger" },
                        "op": { "symbolId": "sym:services.ts:Ledger.record", "name": "record" },
                        "args": [
                          { "kind": "Var", "index": 4, "debugName": "pid" },
                          { "kind": "Var", "index": 0, "debugName": "receipt" }
                        ],
                        "resultType": { "kind": "Primitive", "base": "void" },
                        "errors": [],
                        "gate": "gate:Ledger.record.atMostOnce",
                        "meta": { "span": [14, 12, 14, 39], "effectOp": "Effect.flatMap" }
                      },
                      "rhs": {
                        "kind": "Lambda",
                        "binder": { "debugName": "ack" },
                        "body": { "kind": "Pure", "value": { "kind": "Var", "index": 1, "debugName": "receipt" } }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  ]
}
```

### 3.7 Generated Lean 4: the computational metalanguage

The `compiler` emits terms in a *fixed, hand-written* metalanguage from `EffectLean.Core` (trusted, ARC-T2): a free-problem tree whose commands are Dijkstra-gated — every step carries a `Gate` (precondition) that the proof layer must discharge before the step counts as semantically taken. This is the Aeneas move (@.agents/046-son-ho.md): effects become pure data (values vs computations, @.agents/006-eugenio-moggi.md) interpreted by a total reference model. The excerpt below shows the (imported, trusted) metalanguage for review, then the generated module:

```lean
/-!
# Generated model — `src/domain/charge.ts` :: `chargeIdempotent`
Generator: effect-lean 0.1.0 · IR schema 1 · effect 3 · Lean toolchain pinned (EL-TOOLCHAIN).
Everything below `namespace ELGen.Charge` is generated and kernel-checked.
The metalanguage excerpt at top lives in `EffectLean.Core` (hand-written, trusted — ARC-T2).
-/
prelude
import EffectLean.Core          -- Result, SvcId, Symbol, Val, Gate, Cmd, M, M.run
import ELGen.Domain.Types       -- PaymentId, Amount, Receipt, ChargeError, Env, OpResp, ServiceOf, contracts

namespace ELGen.Charge
open EffectLean

/- ───────── EffectLean.Core excerpt (trusted; shown for review) ────────
/-- Response type of each recognized operation: generated open table. -/
-- (instance in ELGen.Domain.Types)
-- def OpResp : Symbol → Type
--   | ⟨"sym:services.ts:Ledger.hasCharge"⟩      => Bool
--   | ⟨"sym:services.ts:Ledger.replayResult"⟩   => Receipt
--   | ⟨"sym:services.ts:Ledger.record"⟩         => Unit
--   | ⟨"sym:services.ts:PaymentGateway.charge"⟩ => Receipt

/-- Command of the free problem tree; result types are precise. -/
inductive Cmd (R : Type) : Type → Type 1 where
  | getService : (svc : SvcId) → Cmd R (ServiceOf svc)
  | call : (svc : SvcId) → (op : Symbol) → (args : Array Val) → Cmd R (OpResp op)

/-- Computational metalanguage (Moggi): values vs computations; every step
is Dijkstra-gated by a precondition the proof layer must discharge. -/
inductive M (R E : Type) : Type → Type 1 where
  | pure : α → M R E α
  | bind : M R E α → (α → M R E β) → M R E β
  | step : (c : Cmd R α) → (gate : Gate) → M R E α

/-- Reference interpretation: total, deterministic (ARC-DET2); divergence is
out of the modeled subset and rejected at extraction (ARC-S4). -/
def M.run (env : Env) : M Env E α → Result E α
  | .pure a => .success a
  | .bind m k => (M.run env m).bind fun a => M.run env (k a)
  | .step c _ => Cmd.exec env c
────────────────────────────────────────────────────────────────────── -/

/-- Symbol table entries: semantic names derived from symbol ids by the ARC-DET2 case-rule. -/
def svcLedger      : SvcId  := ⟨"sym:services.ts:Ledger"⟩
def opHasCharge    : Symbol := ⟨"sym:services.ts:Ledger.hasCharge"⟩
def opReplayResult : Symbol := ⟨"sym:services.ts:Ledger.replayResult"⟩
def opRecord       : Symbol := ⟨"sym:services.ts:Ledger.record"⟩
def opCharge       : Symbol := ⟨"sym:services.ts:PaymentGateway.charge"⟩

/-- Generated term. Mirrors the IR Bind/If tree one-to-one; de Bruijn
indices are resolved into named binders at emission time. -/
def chargeIdempotent (gateway : PaymentGateway) (pid : PaymentId) (amount : Amount) :
    M Env ChargeError Receipt :=
  .bind (M.step (Cmd.getService svcLedger) Gate.envWellFormed) fun ledger =>
    .bind (M.step (Cmd.call svcLedger opHasCharge #[val pid]) Gate.hasChargeTotal) fun cached =>
      if cached then
        .bind (M.step (Cmd.call svcLedger opReplayResult #[val pid])
                Gate.replayConsistent) (M.pure ·)
      else
        .bind (M.step (Cmd.call (svcOf gateway) opCharge #[val pid, val amount])
                Gate.chargeOncePerKey) fun receipt =>
          .bind (M.step (Cmd.call svcLedger opRecord #[val pid, val receipt])
                  Gate.recordAtMostOnce) fun _ =>
            M.pure receipt

/-- Target theorem (BDD-derived obligation: idempotent replay must not
double-charge). First conjunct: the two `let`-bound terms are syntactically
identical, so `rfl` closes it — that is syntactic identity of the emitted
term, not a runtime determinism property; ARC-DET2 is what makes the
*emitted term* identical run-to-run, not this proof step. Second conjunct:
at most one gateway charge per key, discharged from the `oncePerKey`
contract hypothesis `Hg` (§27). Third: at most one ledger record,
discharged from the Ledger contract. Kernel-checked; tactic failure leaves
the goal open. -/
theorem chargeIdempotent_no_double_charge
    (env : Env) (Hwf : Env.WellFormed env)
    (gateway : PaymentGateway) (Hg : PaymentGateway.Obeys gateway .oncePerKey)
    (pid : PaymentId) (amount : Amount) :
    let r₁ := M.run env (chargeIdempotent gateway pid amount)
    let r₂ := M.run env (chargeIdempotent gateway pid amount)
    r₁ = r₂ ∧ gateway.charges pid ≤ 1 ∧ chargesOf env.ledger pid ≤ 1 := by
  refine ⟨rfl, PaymentGateway.oncePerKey_holds gateway Hg pid, ?_⟩
  exact Gate.recordAtMostOnce_holds env Hwf pid
    (M.run env (chargeIdempotent gateway pid amount))
    (ledger_contract.charge_at_most_once env.ledger Hc pid)

---
Shape notes for reviewers: `Gate` is `Env → Prop` materialized as named definitions (`Gate.envWellFormed` etc.) generated into the module from the IR `obligations` table (gate id → Lean name per the ARC-DET2 rule: owner segment dropped, remaining path lower-camel-cased — `gate:Ledger.hasCharge.total` → `Gate.hasChargeTotal`); `val`/`svcOf` are coercions from domain encodings to `Val`/`SvcId`; `Hc` (Ledger contract instance) is a section hypothesis in the shipped module — the excerpt elides the `variable` block for brevity. Every shipped theorem passes the `#print axioms` audit (ARC-C4.FM), so `sorry` or a stray axiom fails CI.

## 4. Semantic Lowering Strategy

### 4.1 Monadic model

The lowering target is Moggi's computational metalanguage: `Effect<R,E,A>` is a computation producing `A`, failing with `E`, reading dependencies from `R` (@.agents/006-eugenio-moggi.md). The PRD's formal model — `run : R → Result E A` (§25) — is exactly the Kleisli arrow of this view plus a context channel. `Bind` is `let`-for-computations; `Pure` is unit; `GetService` is the reader operation; `Call` is the operation signature of the handler algebra (@.agents/010-matija-pretnar.md). The model is a *formal model*: it is not a claim that the production Effect runtime is literally this function (§25), and every document that states the model must carry that caveat.

| ID | Decision | Rationale |
|---|---|---|
| ARC-S4 | Divergence is outside the modeled subset: non-terminating constructs are rejected at extraction (fail-closed); the L2 semantics nevertheless includes a coinductive big-step layer so that future partiality support is additive | The total reference interpreter `M.run` (ARC-T2) is the reproducibility backbone (ARC-DET); admitting divergence into it now would compromise determinism gates. Leroy/de Sousa coinductive semantics is the designated extension point (@.agents/036-xavier-leroy.md) |

*ID note: ARC-S1–S3 were consumed by earlier revisions of this document and are retired without reissue; semantic-stance ids are never reused, keeping the scheme monotonic and auditable.*

### 4.2 CBPV justification

The IR enforces the value/computation separation syntactically (§3.1): values are inert, computations are the only things that fail, read context, or call services. This is call-by-push-value discipline, and it is what makes the Aeneas-style *functional translation* mechanical: each computation node maps to one metalanguage constructor, and each service call to a gated command (@.agents/046-son-ho.md). Practical payoff: translation is total over the node taxonomy, per-node correspondence lemmas are small (Leroy's per-pass pattern, @.agents/036-xavier-leroy.md), and `Bind` chains keep definitional unfolding shallow enough for the kernel and for `effect_reduce`'s evaluate-then-reflect core (@.agents/031-mario-carneiro.md).

### 4.3 Gated commands

Each `Call`/`GetService` carries a gate id (§3.5 metadata rule; ids resolve against the module's `obligations` table, §3.6) compiled to a `Gate` definition. Gates are Dijkstra-style preconditions: the interpreter *assumes* them, the obligation set *demands* them, and a proof is incomplete while any attached gate is undischarged. This gives a clean separation: extraction decides *where* assumptions enter; specifications decide *what* they say; proofs decide *whether* they hold. External contracts (§27) attach to gates as typeclass hypotheses (`PaymentGateway.Obeys gateway .oncePerKey`), and the report lists every contract a proof depends on.

### 4.4 Correspondence ladder

The three levels of §29, structured as a refinement ladder in the seL4 style (abstract spec → refined spec → implementation, @.agents/040-gerwin-klein.md). Each level states what is *trusted* to make the claim:

```mermaid
flowchart TB
    subgraph L1["ARC-L1: Engineering correspondence — ship gate"]
        D1["Differential testing: extracted model vs TS execution on the supported subset; Miri-style interpreter oracle; fixed-point tests over the golden corpus"]
        T1["Trusted: test oracle + corpus representativeness; tsc behavior (pinned); Effect runtime behavior at the pinned version (ARC-T10, test oracle only)"]
    end
    subgraph L2["ARC-L2: Semantic specification — V1 gate"]
        D2["Operational semantics of the Effect IR written in Lean: small-step plus coinductive big-step for divergence; every construct interpreted and documented"]
        T2["Trusted: EffectLean.Core metalanguage matches the paper semantics; stated machine/IO assumptions"]
    end
    subgraph L3["ARC-L3: Extraction soundness — research track"]
        D3["Per-pass simulation lemmas: TS-subset semantics refines IR semantics refines generated model; validated-transform pattern for passes too costly to verify"]
        T3["Trusted: Lean kernel + source semantics + validated transforms (ARC-T9)"]
    end
    L1 --> L2 --> L3
    L1 -.->|"claim allowed"| C1["Strong guarantees on supported subset, validated by testing"]
    L2 -.->|"claim allowed"| C2["Guarantees relative to documented IR semantics"]
    L3 -.->|"claim allowed"| C3["End-to-end: source semantics to kernel-checked proofs"]
```

| ID | Level | Established by | What is trusted for the claim | Claim ceiling |
|---|---|---|---|---|
| ARC-L1 | Engineering correspondence (§29 L1) | Differential tests (Jung's Miri pattern, @.agents/042-ralf-jung.md): run TS and model on generated inputs + golden corpus, compare observable outcomes | Oracle harness, corpus representativeness, pinned tsc, Effect runtime as test oracle (ARC-T10) | "Model behaves equivalently on tested subset" |
| ARC-L2 | Semantic specification (§29 L2) | Formal small-step + coinductive big-step semantics of the IR in Lean (divergence per Leroy/de Sousa, @.agents/036-xavier-leroy.md); construct-by-construct interpretation table | `EffectLean.Core` faithful to the paper semantics (review + L1 tests) | "Proofs are about the documented IR semantics" |
| ARC-L3 | Extraction soundness (§29 L3) | Compositional forward simulations per lowering pass (CompCert methodology, @.agents/036-xavier-leroy.md); fully-verified passes where cheap, validator-guarded passes where not | Lean kernel + stated TS-subset semantics + validated transforms (ARC-T9) | "property(model(program)) ⟹ property(source semantics(program))" |

The product must not claim a level it has not established (§29); marketing surfaces are generated from this table, not the reverse. The central §28 warning is architectural law: `property(model(program))` is proven *only relative to* the correspondence level in force, and every verification report states which level each theorem carries.

### 4.5 Defects vs typed errors

| ID | Decision | Rationale |
|---|---|---|
| ARC-S5 | MVP `Result E A` models `Success`/`TypedFailure` only; `Die`/`Interrupt`/defect-bearing programs are rejected at extraction with a diagnostic; later versions introduce a `Cause`-indexed result (§30) | Preserving the typed-error/defect distinction requires runtime semantics Effect Lean does not model yet; pretending otherwise would overclaim (§28). `Catch`/`Ensure` handler equations are designed now (@.agents/010-matija-pretnar.md) so the `Cause` extension is additive, not a rewrite |

---

## 5. Trusted Computing Base

Appel's foundational posture governs: trust the Lean kernel plus a stated semantics; everything downstream of parsing is untrusted until evidence says otherwise (@.agents/037-andrew-w-appel.md). Blast radius = what breaks if the component is wrong *and the wrongness survives all gates*.

| ID | Component | Trusted? | Why trusted | Blast radius | Reduction plan |
|---|---|---|---|---|---|
| ARC-T1 | Lean kernel + pinned toolchain | Yes | Final judge of all proofs; kernel soundness is the root of trust (@.agents/027-leonardo-de-moura.md) | Total — every claim | Pin exact toolchain (LB-007, PRD §36, @.agents/028-sebastian-ullrich.md); upgrade only via reviewed bump + full `proof-tests/` re-run; track upstream kernel fixes |
| ARC-T2 | `EffectLean.Core`: metalanguage `M`/`Cmd`, reference `M.run`, `Result`, `Env` | Yes | Hand-written semantic model; if it mis-models Effect semantics, proofs are about the wrong thing (§28) | All theorems at once | Keep LOC minimal and reviewed; L2 paper semantics as its spec; L1 differential tests against real runtime behavior; no tactic code in Core |
| ARC-T3 | `effect_simp` / `effect_reduce` tactics | For completeness only | Tactics produce kernel-checked terms — unsoundness is impossible, but brittleness silently moves proofs elsewhere (@.agents/031-mario-carneiro.md: evaluate-then-reflect; @.agents/027-leonardo-de-moura.md: elab machinery) | Proof maintenance cost, no soundness | Proof-term regression suite over `proof-tests/`; never `native_decide`-style escapes without axiom audit; arithmetic discharge may delegate to SMT bridges only via reflective, kernel-checked certificates |
| ARC-T4 | TypeScript Compiler API (tsc) | Yes (upstream) | Source of symbols/types feeding recognition (ARC-D2) | Extraction correctness for the whole subset | Pin TS version (§106); subset conformance tests in L1 harness; monitor tsc releases via pinned matrix |
| ARC-T5 | `extractor` | No | Recognizes and normalizes; bugs would be *silently missed obligations* — the false-assurance channel | Verification coverage | Fail-closed diagnostics (Invariant A); coverage manifest per module; golden corpus in CI; L1 differential tests compare behavior, catching semantic mistranslation |
| ARC-T6 | `compiler` (IR→Lean emitter) | No | Emits terms kernel-checked; wrong emission = build failure or weak spec, visible in CI | Spec strength, never soundness | Golden emission tests; spec-coverage gate (every obligation appears in emitted module); deterministic output (ARC-DET*) makes diffs reviewable |
| ARC-T7 | External service contracts | Yes (as assumptions) | Proofs are only as strong as contracts like `oncePerKey` (§27) | Any theorem over an externalized operation | Contract review checklist; runtime conformance tests recorded as evidence; reports must display contract dependencies (§27) |
| ARC-T8 | Golden corpus + differential oracle harness | Semi (evidence infra) | L1 claims are exactly as good as the corpus | Level-1 claim validity | Corpus grown from real Effect codebases; adversarial input generation; corpus changes reviewed like code |
| ARC-T9 | IR validation gate + validator-guarded transform passes | Yes (for L3 claims routed through them) | The only component rejecting malformed IR and unsound transform output — a validator guarding an unverified pass is necessarily part of the TCB for any L3 claim that pass enables; if the validator itself is wrong it is the silent false-assurance channel | All downstream: every L3 claim routed through a guarded pass; coverage claims on modules it admits | Validators themselves property-tested (negative corpus: mutated but well-scoped IR and unsound pass output must be rejected) + golden corpus (ARC-T8); validator escapes surface as L1 differential failures (ARC-T10) |
| ARC-T10 | Effect runtime (version pinned per ARC-DET5) | Test oracle only — not proof-TCB | Normative differential reference for ARC-L1: "equivalent on the tested subset" is measured against actual runtime behavior at the pinned version; no theorem depends on it — the proof-side semantics is the ARC-T2 model (§25 caveat) | Validity of L1 claims only; a runtime/model mismatch is a test finding, never a soundness event | Pin Effect version in the matrix (§106); upgrade via reviewed bump + full L1 harness re-run (mirrors ARC-T4's tsc handling); model-derivation-by-testing feeds mismatches back to ARC-T2 (@.agents/042-ralf-jung.md) |

TCB growth is a controlled event: any PR that adds a trusted line to `EffectLean.Core` or a new axiom requires council sign-off, and the KPI gate tracks total trusted LOC as a regress-only metric (@.agents/031-mario-carneiro.md).

---

## 6. Concurrency Stance

A sequential `run : R → Result E A` model proves nothing about concurrent Effect programs, and Effect's fibers are runtime entities distinct from the lazy effect description (§31). The architecture therefore treats concurrency as a *semantics migration*, not a feature flag.

| ID | Stance | Content |
|---|---|---|
| ARC-CONC1 | MVP: restricted/no concurrency | Fibers, `Effect.all` with effectful members, `race`, `fork`, interruption: rejected at extraction with span-attributed diagnostics; determinism assumption is explicit in every proof's preamble |
| ARC-CONC2 | V1: selected structured-concurrency patterns | `Effect.all` over statically-known collections and `forEach`-style iteration, mapped to a commutative-semiring style composition in the model — pattern-wise proofs (per Turon's structured-concurrency vocabulary: spawn scope, join, no escape), not a general fiber semantics (@.agents/066-aaron-turon.md) |
| ARC-CONC3 | Future: formal fiber model | Spawn/join/interruption/race/parallel composition/supervision/scheduling assumptions (§31); proof obligations inherited from CaReSL/Iris-line logic: linearizability of runtime queues/channels and interference management (@.agents/066-aaron-turon.md); introduced only after sequential semantics are reliable (§31) |

```mermaid
stateDiagram-v2
    [*] --> Sequential : MVP gate
    Sequential : Deterministic subset only; fibers rejected at extraction; run : R → Result E A
    Sequential --> Structured : V1 gate — sequential proof automation reliable (KPI pass)
    Structured : Structured concurrency patterns — static spawn scopes, join before scope exit
    Structured --> Fibers : Research gate — L2 IR semantics published and differential-tested
    Fibers : Full fiber semantics — spawn, join, interruption, race, supervision, scheduling
    Fibers --> [*]
```

The gate between `Sequential` and `Structured` is evidence-based: it opens only when sequential-level proof automation and differential testing hold their KPI gates over two consecutive milestones, because a concurrency semantics built on an unreliable sequential semantics inherits every defect silently (@.agents/042-ralf-jung.md: soundness projects are staged; §31: "only after sequential semantics are reliable").

---

## 7. Determinism & Reproducibility Architecture

Same input ⇒ same logical IR and same generated model (§105). Determinism is enforced at four pinned points and consumed by review, caching, debugging, and reproducibility (§105):

| ID | Rule | Mechanism |
|---|---|---|
| ARC-DET1 | Stable declaration ordering | Declarations sorted by (file, span) canonical order; recognition visits in source order; module list sorted by path — no filesystem iteration order leakage |
| ARC-DET2 | Stable generated identifiers | Top-level generated names are semantic, derived by a fixed case-rule from the symbol id (`sym:services.ts:Ledger.hasCharge` → `opHasCharge`); gate definitions map from IR gate ids by dropping the `gate:` prefix and the owner segment, then lower-camel-casing the rest (`gate:Ledger.hasCharge.total` → `Gate.hasChargeTotal`); a content-hash suffix is appended only on collision (no counters, no pointer identity); the `NameSupply` in ARC-C3 is a pure function of IR content |
| ARC-DET3 | Stable serialization | Canonical JSON: sorted keys, no insignificant whitespace, fixed numeric formatting, UTF-8; golden tests byte-compare committed fixtures |
| ARC-DET4 | Stable formatting | Generated Lean passed through one pinned formatter version; Lean toolchain and formatter pinned together (LB-007, PRD §36, @.agents/028-sebastian-ullrich.md) |
| ARC-DET5 | Proof artifact versioning | Every artifact binds the five-version matrix: Effect Lean version, IR version, Lean version, Effect version, TypeScript version (§106); any mismatch is an explicit diagnostic (CLI exit 3), and reports embed the matrix so evidence is attributable years later (ALCOA+) |

Reproducibility proof obligation for CI: rebuilding a committed evidence artifact from its pinned inputs must yield byte-identical IR, byte-identical generated Lean, and identical proof outcomes; the KPI gate fails on any drift. This is what makes differential-testing (ARC-L1) and golden tests trustworthy as regression evidence rather than anecdotes.

---

## 8. Repository & Package Layout

Mapping of §77 tree to components, with boundary rules:

```text
effect-lean/
├── packages/
│   ├── extractor/     # ARC-C1  @effect-lean/extractor
│   ├── ir/            # ARC-C2  @effect-lean/ir (schema + golden tests)
│   ├── compiler/      # ARC-C3  @effect-lean/compiler
│   ├── cli/           # ARC-C5  @effect-lean/cli
│   └── vscode/        # ARC-C6  @effect-lean/vscode (future)
├── lean/
│   ├── EffectLean/
│   │   ├── Core.lean        # ARC-T2  Result, Context/Env, M, Cmd, M.run (trusted)
│   │   ├── Result.lean      # §25 Result E A
│   │   ├── Effect.lean      # §25 formal model + caveats
│   │   ├── Context.lean     # §26 Env services record
│   │   ├── State.lean       # StateGet/StateSet model
│   │   ├── Resource.lean    # resources (scope/exit model)
│   │   ├── Fiber.lean       # ARC-CONC3 (future)
│   │   ├── Concurrency.lean # ARC-CONC2 (V1)
│   │   ├── Spec.lean        # ARC-C4 specification helpers
│   │   └── Tactics.lean     # ARC-T3 effect_simp, effect_reduce
│   └── lakefile.lean
├── fixtures/          # ARC-T8 golden IR corpus
├── examples/          # idempotent-payment and friends
├── docs/              # living documentation (BDD output lands here)
├── benchmarks/        # extraction + proof automation timings
├── proof-tests/       # kernel-checked regression proofs
└── README.md
```

| ID | Boundary rule | Enforcement |
|---|---|---|
| ARC-R1 | Package dependency direction: `extractor → ir ← compiler`, `cli → {extractor, compiler}`, `vscode → cli`; `ir` depends on nothing Lean- or TS-toolchain-proprietary (golden fixtures are plain JSON; tsc's types reach the IR only as extractor-emitted JSON, ARC-C2) | Package-lint in CI: an import violating the direction fails the build |
| ARC-R2 | Lean side is self-contained: `EffectLean.*` never imports anything from `packages/`; generated modules import only `EffectLean` + their domain module | lakefile module check; kernel is the final referee anyway |
| ARC-R3 | Naming per §78 (`@effect-lean/*`), revisit-before-publish clause noted; a future `@effect-lean/schema` may extract the IR schema for third-party consumers | Kept as a single rename point in the monorepo config |

---

## 9. ARC ID Index

For integration into the traceability matrix (URS→FR→DS→BDD→KPI→Evidence): this document is the DS layer; every ARC id below is a design-decision node to be cross-linked.

| Range | Section | Count |
|---|---|---|
| ARC-D1–D5 | Overview decisions | 5 |
| ARC-C1–C6 (+.IO/.DS/.FM/.P/.TCB/.GXP facets) | Component specifications | 6 components |
| ARC-IR1–IR7 | Effect IR design | 7 |
| ARC-S4, ARC-S5 (S1–S3 retired — §4.1 note) | Semantic stances (divergence, defects) | 2 |
| ARC-L1–L3 | Correspondence levels | 3 |
| ARC-T1–T10 | TCB | 10 |
| ARC-CONC1–CONC3 | Concurrency | 3 |
| ARC-DET1–DET5 | Determinism & versioning | 5 |
| ARC-R1–R3 | Repo boundaries | 3 |
