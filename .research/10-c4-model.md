# 10: C4 model: effect-lean (as-is) and ts-lean (to-be)

The notation is [C4](https://c4model.com): L1 System Context, L2 Containers, L3 Components, L4 Code, plus Dynamic and Deployment views. The diagrams are Mermaid C4 blocks (they render on GitHub and in VS Code with a Mermaid plugin). The same model is available as a Structurizr DSL workspace in [`c4/workspace.dsl`](c4/workspace.dsl) for tooling.

Contents:

1. As-is (effect-lean @ `590c3de`): L1, L2, L3
2. To-be (ts-lean): L1, L2, L3 for each container, L4 (key types)
3. Dynamic views: verify run, DRT validation, regeneration
4. Deployment view
5. Aeneas ↔ ts-lean correspondence
6. Architecture decisions implied by the model
7. As-is → to-be migration

---

## 1. As-is: effect-lean

### 1.1 L1: System Context (as-is)

```mermaid
C4Context
  title effect-lean (as-is): System Context
  Person(dev, "Effect developer", "Writes Effect/TS business code (e.g. qadi)")
  Person(prover, "Proof author", "Writes Lean theorems in proof/Proof/*.lean")
  Person(reviewer, "Reviewer / client", "Reads evidence packs and gate records")
  System(el, "effect-lean", "Extracts a curated TS/Effect dialect to Lean, checks proofs, emits evidence")
  System_Ext(tscheckout, "microsoft/TypeScript checkout", "Sibling Go source tree, used to build tsgoparse")
  System_Ext(lean, "Lean 4 toolchain", "elan / lake / lean 4.34.0")
  System_Ext(npm, "npm registry", "effect 4 RC, vitest, typescript 7")
  System_Ext(app, "Target TS project", "e.g. ../qadi/packages/core")
  Rel(dev, app, "writes")
  Rel(prover, el, "adds proofs, CCR rounds")
  Rel(el, app, "reads source files (syntax only)")
  Rel(el, tscheckout, "build-time: go build tsgoparse")
  Rel(el, lean, "lake build, lean check")
  Rel(el, npm, "installs deps")
  Rel(reviewer, el, "reads .reports/*")
```

### 1.2 L2: Containers (as-is)

```mermaid
C4Container
  title effect-lean (as-is): Containers
  Person(prover, "Proof author")
  System_Boundary(el, "effect-lean repo") {
    Container(cli, "CLI", "Node/TS, src/cli.ts", "extract | check | contract | census commands")
    Container(tsgo, "tsgoparse", "Go binary (11 MB, unpinned)", "TS7 parser → untyped JSON AST, byte offsets")
    Container(extract, "Extractor", "TS, src/extract.ts 4.7k LOC", "Syntax-only recognition, idiom resynthesis → ELIR")
    Container(emit, "Lean emitter", "TS, src/emitLean.ts 1.9k LOC", "ELIR → functional Lean text + termination hints")
    ContainerDb(golden, "Goldens", "fixtures/golden/*.elir.json, *.lean, *.map.json", "Regression snapshots")
    Container(leanlib, "EffectLean library", "Lean, 117 LOC", "Core helpers")
    Container(proofs, "Proofs", "Lean, proof/Proof 46 files, 365 theorems", "Hand-written theorems")
    Container(runner, "Check runner", "Node, scripts/run-check.mjs", "58-step gate chain")
    Container(reports, "Evidence & reports", "Node scripts + .reports/", "census, G2/G3 packs, dashboards")
  }
  System_Ext(lean, "Lean toolchain")
  Rel(cli, tsgo, "execFileSync per file", "stdout JSON")
  Rel(cli, extract, "calls")
  Rel(extract, tsgo, "re-parses imported files (1 hop)")
  Rel(extract, emit, "ELIR")
  Rel(emit, golden, "writes/compares")
  Rel(runner, cli, "invokes")
  Rel(runner, lean, "lake build / lean")
  Rel(proofs, leanlib, "imports")
  Rel(prover, proofs, "writes")
  Rel(reports, golden, "reads")
```

### 1.3 L3: Extractor components (as-is), with the pain points marked

```mermaid
C4Component
  title effect-lean (as-is): Extractor components (src/extract.ts)
  Container_Boundary(x, "Extractor") {
    Component(parse, "parseTree bridge", "parseTree.ts", "spawn tsgoparse, byte→UTF-16 fix-up  [EV-02, 58383ea]")
    Component(names, "Name-based recognizers", "53 .text === checks + effect-adapter strings", "Effect/Schema detection by text  [no symbols]")
    Component(types, "Hand-written type inference", "typeOf, Schema widening, intersections", "≈30 SUB-R workaround rules  [no checker]")
    Component(imports, "1-hop import resolver", "importSourceOf + foreignFileCache ×3", "relative specifiers only")
    Component(lower, "Expression/statement lowering", "expr, stmts, condOf", "positional kids()[N] ×89")
    Component(idioms, "Idiom resynthesizers", "≈950 LOC: json-depth, role-set, groupBy, set-fold…", "project-specific loop → recursion  [TSL-M2]")
    Component(diag, "Refusals", "fail(ctx, code) ×82", "E0xx located diagnostics")
  }
  Rel(parse, lower, "JNode tree")
  Rel(lower, names, "asks: is this Effect.gen / Schema.X?")
  Rel(lower, types, "asks: ElirType of node")
  Rel(types, imports, "cross-module aliases")
  Rel(lower, idioms, "loops / stacks")
  Rel(lower, diag, "unsupported → refuse")
```

**What the as-is model shows** (evidence in [EVIDENCE-LOG](evidence/EVIDENCE-LOG.md)): the semantic work that belongs to the compiler (types, symbols, imports) sits inside the extractor (EV-02, EV-05); growth happens in the idiom component (EV-03 trend); and the model's number semantics diverge from JS (EV-04).

---

## 2. To-be: ts-lean

### 2.1 L1: System Context (to-be)

```mermaid
C4Context
  title ts-lean (to-be): System Context
  Person(dev, "TS developer", "Owns any TypeScript project (Effect or not)")
  Person(prover, "Proof engineer", "Writes specs/theorems over generated Lean")
  Person(auditor, "Auditor / client", "Consumes verification reports and evidence")
  System(tsl, "ts-lean", "Translates selected TS functions to Lean, validates the translation, tracks proofs and assumptions")
  System_Ext(proj, "Target TS project", "tsconfig + sources + node_modules")
  System_Ext(tsgo, "TypeScript 7 (tsgo)", "Official compiler; Program + Checker via typescript/unstable/sync")
  System_Ext(lean, "Lean 4 toolchain", "lean, lake, core Std.WP (vcgen) / grind / partial_fixpoint")
  System_Ext(mathlib, "Lean libraries (optional)", "Batteries / Mathlib")
  System_Ext(test262, "test262", "ECMAScript conformance suite (builtins models)")
  System_Ext(ci, "CI system", "GitHub Actions or similar")
  Rel(dev, proj, "writes code, adds //@ specs (optional)")
  Rel(prover, tsl, "writes Proofs/*.lean, External models")
  Rel(tsl, proj, "reads tsconfig + sources")
  Rel(tsl, tsgo, "IPC: types, symbols, diagnostics")
  Rel(tsl, lean, "lake build, run Lean oracle")
  Rel(tsl, mathlib, "imports (optional)")
  Rel(tsl, test262, "conformance runs")
  Rel(ci, tsl, "ts-lean verify --gate")
  Rel(auditor, tsl, "reads report + assumption register")
```

### 2.2 L2: Containers (to-be)

```mermaid
C4Container
  title ts-lean (to-be): Containers
  Person(dev, "TS developer")
  Person(prover, "Proof engineer")
  System_Ext(tsgo, "tsgo process", "bundled with typescript@7 (pinned)")
  System_Ext(lean, "Lean toolchain")
  System_Boundary(tsl, "ts-lean") {
    Container(cli, "ts-lean CLI", "Node/TS", "verify | extract | drt | report | init")
    Container(front, "ts-lean-front", "TS library (npm)", "Charon analogue: TS program → TSIR (typed, versioned JSON)")
    ContainerDb(ir, "TSIR store", "JSON files + schema vN", "Per-module IR, content-hashed, cached")
    Container(trans, "Translator", "TS library", "Aeneas analogue: TSIR → Lean (JsResult, loops via partial_fixpoint)")
    ContainerDb(ws, "Lean workspace", "Lake package in the user repo", "Generated Types/Funs · hand-written External/Proofs")
    Container(stdlib, "TsLean Lean library", "Lean/Lake package", "JsResult, JsNum, ECMAScript builtins, WP instances, spec lemmas, adapters (Effect…)")
    Container(drt, "DRT harness", "Node + fast-check", "Type-derived inputs; TS vs Lean oracle comparison; test262 subset")
    Container(oracle, "Lean oracle", "native exe via lake", "Runs generated functions over JSON lines")
    Container(smt, "SMT Analyzer", "Node + z3-solver (wasm) / native z3", "Bounded symbolic checks, counterexamples, divergence search, DRT input generation (doc 11)")
    Container(evid, "Evidence & report", "Node", "Proof status, axiom audit, assumptions, traceability, HTML/JSON report")
  }
  Rel(dev, cli, "runs")
  Rel(prover, ws, "writes Proofs/, External")
  Rel(cli, front, "extract")
  Rel(front, tsgo, "IPC msgpack: Program/Checker", "typescript/unstable/sync")
  Rel(front, ir, "writes TSIR")
  Rel(trans, ir, "reads TSIR")
  Rel(trans, ws, "writes generated files, templates")
  Rel(ws, stdlib, "imports")
  Rel(cli, lean, "lake build")
  Rel(drt, oracle, "stdin/stdout JSON lines")
  Rel(oracle, ws, "built from")
  Rel(drt, front, "reads types for arbitraries")
  Rel(evid, ws, "reads proof status (#print axioms)")
  Rel(evid, drt, "reads divergence metrics")
  Rel(evid, ir, "reads assumptions, source maps")
  Rel(smt, ir, "encodes TSIR to SMT")
  Rel(smt, drt, "precondition-satisfying inputs; counterexamples to replay")
  Rel(evid, smt, "reads BOUNDED / REFUTED results")
```

### 2.3 L3: `ts-lean-front` components (the Charon analogue)

```mermaid
C4Component
  title ts-lean-front: Components
  Container_Boundary(front, "ts-lean-front") {
    Component(loader, "Project Loader", "TS", "Opens tsconfig snapshot; enforces strict flags; collects semantic diagnostics (TSL-S1 gate)")
    Component(select, "Target Selector", "TS", "Which functions to verify (config, //@ verify, entry points); the rest becomes opaque")
    Component(sym, "Symbol Resolver", "TS", "getSymbolAtLocation / getAliasedSymbol; declaration origin (package, module)")
    Component(tmap, "Type Mapper", "TS", "Checker Type → TSIR type (literal unions, objects, arrays, generics, Option); refuses unmappable")
    Component(lower, "Lowering", "TS", "Typed AST → TSIR statements/expressions; keeps control flow (loops, try, return)")
    Component(own, "Ownership & Alias Analysis", "TS", "Tier-1 borrow-check analogue: readonly/local/owned params → functional; else refuse")
    Component(eff, "Effect Analysis", "TS", "Per-function effect summary: pure / throws / mutates / async / library effect")
    Component(libs, "Library Model Registry", "TS", "Recognizes builtins + adapter APIs by symbol origin (ECMAScript, Effect, …)")
    Component(trust, "Trust Annotator", "TS", "Marks any/as/!/external inputs as assumptions (TSL-S4)")
    Component(diag, "Diagnostics", "TS", "Located refusals with E-codes + source maps")
    Component(ser, "IR Serializer", "TS", "TSIR JSON, schema version, content hash, determinism check (TSL-S6)")
  }
  System_Ext(tsgo, "tsgo (Checker)")
  Rel(loader, tsgo, "updateSnapshot / diagnostics")
  Rel(select, sym, "entry symbols")
  Rel(lower, sym, "resolve callee / identifiers")
  Rel(lower, tmap, "node types")
  Rel(tmap, tsgo, "getTypeAtLocation (batched)")
  Rel(lower, libs, "is this a known library call?")
  Rel(lower, own, "IR function")
  Rel(own, eff, "mutation facts")
  Rel(lower, trust, "casts / any / externals")
  Rel(lower, diag, "unsupported")
  Rel(own, diag, "alias violation")
  Rel(ser, lower, "IR modules")
```

### 2.4 L3: Translator components (the Aeneas analogue)

```mermaid
C4Component
  title Translator: Components
  Container_Boundary(t, "Translator") {
    Component(load, "IR Loader & Validator", "TS", "Schema-validates TSIR (version pin), rejects malformed IR")
    Component(names, "Name Mangler", "TS", "Stable Lean identifiers, namespaces per module, keyword escaping")
    Component(types, "Type Emitter", "TS", "structures, inductives (discriminated unions), abbrevs; deriving Repr/BEq/Inhabited")
    Component(funs, "Function Emitter", "TS", "do-notation in JsResult; checked JsNum ops; throw/try")
    Component(loops, "Loop Lowering", "TS", "Each loop → local recursive def with partial_fixpoint (ExceptT … Option)")
    Component(back, "Backward-function Emitter", "TS", "Owned-parameter mutation → returns updated value; caller rebinds")
    Component(ext, "External Template Generator", "TS", "TypesExternal/FunsExternal templates for opaque deps")
    Component(guard, "Regeneration Guard", "TS", "Never overwrites hand-written files; diff report")
    Component(smap, "Source Map Writer", "TS", "Lean decl ↔ TS span (for reports and error mapping)")
  }
  Rel(load, names, "IR")
  Rel(names, types, "")
  Rel(names, funs, "")
  Rel(funs, loops, "loop nodes")
  Rel(funs, back, "mutating calls")
  Rel(funs, ext, "opaque callees")
  Rel(types, guard, "files")
  Rel(funs, guard, "files")
  Rel(funs, smap, "spans")
```

### 2.5 L3: TsLean Lean library components

```mermaid
C4Component
  title TsLean (Lean library): Components
  Container_Boundary(l, "TsLean") {
    Component(res, "JsResult", "Lean", "ExceptT JsFault Option: ok | throw JsValue | fail ModelError | div  [EV-07]")
    Component(num, "JsNum", "Lean", "number as Int + safe-integer checked ops; bigint as Int; optional Float64 mode")
    Component(str, "JsString", "Lean", "UTF-16 code-unit model: length, indexing, slice, comparisons")
    Component(arr, "Array / Map / Set / JSON / Math / Object", "Lean", "Executable models of ECMAScript builtins")
    Component(spec, "Spec lemmas", "Lean", "@[simp]/vcgen specs for every builtin (the step-lemma analogue)")
    Component(wp, "WP instances", "Lean", "WP instances for JsResult so Std.WP vcgen applies (D-2)")
    Component(tac, "Tactic glue", "Lean", "simp sets, grind configs; no bespoke provers")
    Component(ad, "Adapters", "Lean", "Lib/Effect (Effect A E R), Lib/Promise (sequential), Lib/Zod…")
  }
  System_Ext(core, "Lean core: Std.WP (vcgen), grind, partial_fixpoint, omega")
  Rel(num, res, "failures")
  Rel(arr, res, "")
  Rel(spec, arr, "about")
  Rel(wp, res, "interprets")
  Rel(tac, core, "configures")
  Rel(ad, res, "built on")
```

### 2.6 L3: DRT harness components

```mermaid
C4Component
  title DRT harness: Components
  Container_Boundary(d, "DRT harness") {
    Component(arb, "Arbitrary Deriver", "TS + fast-check", "TSIR/checker types → arbitraries (recursive types with depth bounds); Schema → Arbitrary for Effect")
    Component(tsrun, "TS Runner", "Node", "Imports the real module, calls the function, captures ok/throw")
    Component(lrun, "Lean Oracle Client", "Node", "Keeps the oracle process alive; JSON-lines protocol")
    Component(cmp, "Comparator", "TS", "Structural equality incl. -0/NaN/undefined vs null policy")
    Component(shr, "Shrinker & Reporter", "fast-check", "Minimal counterexample → divergence record (TSL-S3)")
    Component(t262, "test262 Runner", "Node", "Selected builtins tests through JsString/Array models (TSL-S7)")
  }
  Rel(arb, tsrun, "inputs")
  Rel(arb, lrun, "same inputs")
  Rel(tsrun, cmp, "")
  Rel(lrun, cmp, "")
  Rel(cmp, shr, "mismatch")
```

### 2.7 L3: Evidence and report components

```mermaid
C4Component
  title Evidence & report: Components
  Container_Boundary(e, "Evidence & report") {
    Component(status, "Proof Status Collector", "Node + lake", "Per theorem: proved / failing / sorry; #print axioms")
    Component(assume, "Assumption Register", "Node", "From Trust Annotator + External contracts + number mode")
    Component(trace, "Traceability", "Node", "Requirement ↔ TS function ↔ Lean decl ↔ theorem ↔ DRT run")
    Component(kpi, "KPI Collector", "Node", "Emits metrics/*.json for 09-kpis (S1…E4)")
    Component(render, "Report Renderer", "Node", "HTML + JSON verification report; reproducibility recipe")
  }
  Rel(status, render, "")
  Rel(assume, render, "")
  Rel(trace, render, "")
  Rel(kpi, render, "")
```

### 2.8 L3: SMT Analyzer components (added by doc 11)

```mermaid
C4Component
  title SMT Analyzer: Components
  Container_Boundary(s, "SMT Analyzer") {
    Component(enc, "TSIR → SMT Encoder", "TS", "JsNum as Int + nonInt tag, ADTs for records/unions, Seq for arrays, bounded loop unrolling (N)")
    Component(plan, "Query Planner", "TS", "Negated specs, no-fail (overflow) queries, model-vs-program divergence queries")
    Component(solve, "Solver Driver", "z3-solver wasm / native z3", "Timeouts, pinned version, incremental solving")
    Component(reify, "Counterexample Reifier", "TS", "Z3 model → canonical TS value (D-8); replay on TS + Lean oracle before reporting (TSL-S8)")
    Component(gen, "Input Generator", "TS", "Blocking-clause enumeration of precondition-satisfying inputs for DRT")
    Component(cls, "Result Classifier", "TS", "REFUTED / BOUNDED(N) / unknown; never PROVEN")
  }
  Container_Ext(drt2, "DRT harness")
  Container_Ext(ev2, "Evidence & report")
  Rel(enc, plan, "encoded function")
  Rel(plan, solve, "queries")
  Rel(solve, reify, "sat models")
  Rel(solve, cls, "unsat / unknown")
  Rel(reify, drt2, "replay counterexample")
  Rel(gen, drt2, "inputs")
  Rel(cls, ev2, "claim levels")
```

Claim levels reported (PRD §57 distinction): **PROVEN** (Lean kernel, 0 axioms) · **BOUNDED(N)** (SMT) · **TESTED(K, seed)** (DRT) · **REFUTED** (a confirmed counterexample).

### 2.9 L4: Code-level view (key types, as UML class diagrams, no implementation)

TSIR (the contract between front-end and translator):

```mermaid
classDiagram
  class TsirModule {
    schemaVersion: string
    sourcePath: string
    contentHash: string
    types: TsirTypeDecl[]
    functions: TsirFunction[]
    externals: TsirExternal[]
    assumptions: Assumption[]
  }
  class TsirFunction {
    name: QualifiedName
    params: Param[]
    result: TsirType
    effects: EffectSummary
    ownership: OwnershipFacts
    body: TsirStmt[]
    span: SourceSpan
  }
  class TsirStmt {
    <<union>>
    Let / Assign / If / Switch / For / ForOf / While
    Break / Continue / Return / Throw / Try / ExprStmt
  }
  class TsirExpr {
    <<union>>
    Lit / Var / Field / Index / Call(resolved symbol)
    LibCall(model id) / Binop(checked) / Cond / Object / Array / Lambda
  }
  class TsirType {
    <<union>>
    Int / BigInt / Str / Bool / Undef / Null
    Array / Record(name) / Union(tagged) / Option / Fn / Generic / Opaque
  }
  class EffectSummary { pure / throws / mutatesOwned / async / libEffect }
  class Assumption { kind: cast|any|nonNull|external|numberMode; span; note }
  TsirModule --> TsirFunction
  TsirModule --> Assumption
  TsirFunction --> TsirStmt
  TsirStmt --> TsirExpr
  TsirExpr --> TsirType
  TsirFunction --> EffectSummary
```

TsLean core (Lean side):

```mermaid
classDiagram
  class JsResult~α~ {
    ExceptT JsFault Option α
    ok(a)
    throw(JsValue)
    fail(ModelError)
    div (none)
  }
  class JsFault {
    <<inductive>>
    thrown(JsValue)
    model(ModelError)
  }
  class ModelError {
    <<inductive>>
    unsafeNumber
    nonIntegral
    unsupported
  }
  class JsNum { Int + checked add/sub/mul/intDiv }
  class JsString { List UInt16 (code units) }
  JsResult --> JsFault
  JsFault --> ModelError
```

---

## 3. Dynamic views

### 3.1 `ts-lean verify` (happy path)

```mermaid
sequenceDiagram
  autonumber
  actor Dev as Developer / CI
  participant CLI as ts-lean CLI
  participant F as ts-lean-front
  participant T as tsgo (Checker)
  participant X as Translator
  participant L as lake / Lean
  participant D as DRT harness
  participant E as Evidence
  Dev->>CLI: ts-lean verify --gate
  CLI->>F: extract(tsconfig, targets)
  F->>T: updateSnapshot + getSemanticDiagnostics
  T-->>F: 0 diagnostics (else refuse, TSL-S1)
  F->>T: batched getTypeAtLocation / getSymbolAtLocation
  F->>F: lower → ownership → effects → trust annotations
  F-->>CLI: TSIR (hash, schema vN)
  CLI->>X: translate(TSIR)
  X-->>CLI: Types.lean, Funs.lean, *External_Template.lean
  CLI->>L: lake build (library + generated + Proofs/)
  L-->>CLI: theorem status + #print axioms
  CLI->>D: run DRT (N cases, seed)
  D-->>CLI: divergences = 0
  CLI->>E: collect (proofs, assumptions, DRT, KPIs)
  E-->>Dev: report.html + report.json + exit code
```

### 3.2 DRT validation loop

```mermaid
sequenceDiagram
  participant A as Arbitrary Deriver
  participant TS as TS Runner (Node)
  participant O as Lean Oracle (lake exe)
  participant C as Comparator
  loop N cases (seeded)
    A->>TS: input_i
    A->>O: input_i (JSON line)
    TS-->>C: ok v | throw e
    O-->>C: ok v' | throw e' | fail m | div(timeout)
    alt mismatch
      C->>C: shrink → minimal counterexample
      C-->>A: record divergence (blocks gate)
    end
  end
```

### 3.3 Regeneration after a source change

```mermaid
sequenceDiagram
  actor Dev
  participant F as front
  participant X as Translator
  participant G as Regeneration Guard
  participant L as Lean
  Dev->>F: edit TS, re-run
  F-->>X: new TSIR (hash changed for module M only)
  X->>G: generated files for M
  G->>G: never touch External/*.lean or Proofs/*.lean
  G-->>L: rebuild M + dependents
  L-->>Dev: broken theorems pinpointed via source map (TSL-E2)
```

---

## 4. Deployment view

```mermaid
C4Deployment
  title ts-lean: Deployment
  Deployment_Node(devbox, "Developer machine", "macOS / Linux") {
    Deployment_Node(node, "Node ≥ 22", "npm package ts-lean + ts-lean-front") {
      Container(cli1, "ts-lean CLI", "Node")
    }
    Deployment_Node(tsgoN, "tsgo native binary", "from @typescript/typescript-<platform> 7.x (pinned)") {
      Container(tsgo1, "tsgo API server", "IPC (stdio / pipe)")
    }
    Deployment_Node(elan, "elan-managed Lean", "lean-toolchain pinned") {
      Container(lean1, "lean / lake + TsLean package", "Lake")
    }
  }
  Deployment_Node(ci, "CI runner", "ubuntu, cached ~/.elan + .lake + pnpm store") {
    Container(cli2, "ts-lean verify --gate", "Node")
    Container(oracle2, "Lean oracle exe", "native")
    ContainerDb(art, "Artifacts", "report.json/html, metrics/*.json, TSIR")
  }
  Rel(cli1, tsgo1, "IPC")
  Rel(cli1, lean1, "spawn lake")
  Rel(cli2, oracle2, "JSON lines")
```

Deployment notes:

- Everything is pinned by `pnpm-lock` (typescript and tsgo binary per platform), `lean-toolchain` and `lake-manifest`. That meets TSL-M4 = 0.
- The CI caches `.lake` build products, and TSIR is content-hashed for incremental runs (maps KPI-18).

---

## 5. Aeneas ↔ ts-lean correspondence (container level)

| Aeneas ecosystem | ts-lean container |
|---|---|
| rustc (driver) | tsgo via `typescript/unstable/sync` |
| Charon (separate repo) + `.llbc` JSON | ts-lean-front + TSIR JSON |
| Aeneas (OCaml translator) | Translator |
| Aeneas Lean library `Aeneas/Std`, `Aeneas/Tactic` | TsLean library (JsResult, JsNum, builtins, WP/spec lemmas) |
| `*External_Template.lean` + hand-written External | same (External Template Generator + Regeneration Guard) |
| user proofs | `Proofs/` in the Lean workspace |
| (no equivalent) | **DRT harness + Lean oracle**, possible because both TS and Lean execute |
| (no equivalent) | **Evidence & report**, carried over from effect-lean's product layer |

## 6. Architecture decisions implied by the model (to record as ADRs)

| # | Decision | Driver (KPI / evidence) |
|---|---|---|
| AD-1 | The front-end uses the TS 7 checker API; `tools/tsgoparse` is retired | TSL-S1, M3, M4, P1; EV-05, EV-06 |
| AD-2 | TSIR is a versioned JSON contract between separate packages (the Charon lesson) | TSL-S6; Charon paper |
| AD-3 | `number` → checked `Int` (`JsNum`), fail outside the safe range; Float64 opt-in | TSL-S2; EV-04 |
| AD-4 | `JsResult := ExceptT JsFault Option` to get `partial_fixpoint` on core Lean | EV-07 |
| AD-5 | Loops → `partial_fixpoint`, termination as a separate proof; the idiom resynthesizers are removed | TSL-M1, M2; EV-03 |
| AD-6 | Tier-1 ownership analysis, refuse on aliasing; heap model deferred (Tier 2) | 07 §3 |
| AD-7 | Refuse files with semantic diagnostics; type-trust points go into the assumption register | TSL-S1, S4; EV-05 |
| AD-8 | DRT is a hard CI gate | TSL-S3 |
| AD-9 | `mvcgen`/`vcgen` usage is isolated behind TsLean spec lemmas (experimental in 4.34) | TSL-E4; EV-07 |
| AD-10 | Effect becomes the adapter `Lib/Effect`, not core | generality (TSL-C3) |

## 7. Migration: as-is container → to-be container

| As-is | To-be | Action |
|---|---|---|
| tsgoparse + parseTree.ts | ts-lean-front / Project Loader | replace |
| extract.ts: names, types, imports | Symbol Resolver, Type Mapper | replace with checker queries |
| extract.ts: lowering | Lowering | rewrite on the typed AST, keeping control flow |
| extract.ts: idiom resynthesizers | (none) | delete once the P2 loop lowering covers them |
| elir.ts | TSIR schema | redesign (statements, effects, ownership, assumptions) |
| emitLean.ts | Translator | rewrite: `do` + JsResult + partial_fixpoint |
| lean/EffectLean | TsLean library | grow into JsResult/JsNum/builtins |
| effect-adapter.ts | Library Model Registry + Lib/Effect | move |
| proof/Proof | Lean workspace Proofs/ | port; re-prove under `Int` numbers |
| run-check.mjs, reports, census | CLI gate + Evidence & report + KPI Collector | keep and retarget |
