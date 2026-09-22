# Effect Lean

## Product Requirements Document

**Document status:** Proposed
**Product stage:** Concept → Feasibility / Prototype
**Audience:** Engineering leadership, architecture, formal-methods engineers, delivery leadership, client stakeholders
**Target ecosystem:** TypeScript + Effect, Lean 4
**Primary objective:** Build a practical formal-verification toolchain for selected, high-value Effect applications, inspired by the architecture and workflow of Aeneas.

---

# 0. Document Control

## 0.1 Purpose

This document defines the product requirements for **Effect Lean**, a proposed verification toolchain that translates a supported subset of TypeScript/Effect programs into a formal intermediate representation and then into Lean 4, enabling machine-checked proofs of critical application properties.

The product is intended to bridge a gap between:

* production TypeScript development,
* the Effect programming model,
* automated/static analysis,
* executable testing,
* and formal verification.

Effect Lean is **not** intended to prove arbitrary JavaScript/TypeScript programs correct.

The core product proposition is:

> **Allow Effect developers to formally prove selected business-critical properties of real Effect programs without rewriting the application in a separate verification language.**

---

# Contents

> **Citation rule (CCR-EL-001, 2026-09-22):** the numbered sections of this document body (starting at `# 2. Product Definition`) are the **only** citation target — "PRD §n" always means body numbering. The original §1–§28 hierarchy sketch reused body numbers with different meanings (e.g. sketch §11 = Extraction Requirements vs body §11 = Use Cases); per council artifact 07 open point OP-3 the sketch is demoted to this unnumbered outline so every numbered heading in the file is unique.

```text
1. Document Hierarchy
  1. Product Definition
    1.1 Vision
    1.2 Product proposition
    1.3 Target users
    1.4 Product boundaries
  2. Problem and Opportunity
    2.1 Current engineering problem
    2.2 Verification gap
    2.3 Why Effect is a viable verification target
    2.4 Why a dedicated toolchain is necessary
    2.5 Business opportunity
  3. Evidence and Technical Rationale
    3.1 Effect evidence
    3.2 TypeScript compiler evidence
    3.3 Aeneas precedent
    3.4 Lean capability
    3.5 Formal-methods evidence
    3.6 Software-assurance evidence
    3.7 Evidence limitations
  4. Product Goals
    4.1 Primary goals
    4.2 Secondary goals
    4.3 Non-goals
  5. Users and Personas
    5.1 Application developer
    5.2 Senior engineer / architect
    5.3 Formal verification engineer
    5.4 Engineering manager
    5.5 Client technical stakeholder
    5.6 Client risk/compliance stakeholder
  6. User Problems and Use Cases
    6.1 Financial invariants
    6.2 Authorization
    6.3 Idempotency
    6.4 Resource lifecycle
    6.5 Workflow correctness
    6.6 State-machine correctness
    6.7 Data validation
    6.8 Regression verification
  7. Product Principles
    7.1 Risk-based verification
    7.2 Explicit supported subset
    7.3 Generated code separation
    7.4 Proof transparency
    7.5 Reproducibility
    7.6 Testing and formal verification complementarity
    7.7 Trust-boundary transparency
  8. Product Scope
    8.1 MVP
    8.2 Pilot
    8.3 V1
    8.4 Future scope
  9. System Architecture
    9.1 High-level architecture
    9.2 TypeScript frontend
    9.3 Effect recognizer
    9.4 Effect IR
    9.5 Semantic lowering
    9.6 Lean backend
    9.7 Proof layer
    9.8 External-system contracts
  10. Semantic Model
    10.1 Effect model
    10.2 Success
    10.3 Typed failures
    10.4 Requirements / services
    10.5 Sequential execution
    10.6 State
    10.7 Resources
    10.8 Defects
    10.9 Concurrency
    10.10 Correspondence guarantees
  11. Extraction Requirements
    11.1 Project discovery
    11.2 AST analysis
    11.3 Type analysis
    11.4 Effect API recognition
    11.5 Unsupported constructs
    11.6 Source mapping
    11.7 Determinism
  12. Effect IR Specification
    12.1 IR objectives
    12.2 Core nodes
    12.3 Type representation
    12.4 Effect representation
    12.5 Service representation
    12.6 Errors
    12.7 Control flow
    12.8 State and resources
    12.9 Metadata
    12.10 IR validation
  13. Lean Backend
    13.1 Generated project
    13.2 Runtime semantics
    13.3 Type translation
    13.4 Effect translation
    13.5 Service abstraction
    13.6 External contracts
    13.7 Proof generation
    13.8 Proof tactics
    13.9 Deterministic builds
  14. Specification and Proof Experience
    14.1 Specifications
    14.2 Invariants
    14.3 Preconditions
    14.4 Postconditions
    14.5 Safety properties
    14.6 Temporal/state-transition properties
    14.7 Refinement
    14.8 Proof organization
    14.9 Human-authored proof
    14.10 Generated proof obligations
  15. Developer Experience
    15.1 CLI
    15.2 IDE/VS Code
    15.3 Errors and diagnostics
    15.4 Proof navigation
    15.5 Source mapping
    15.6 CI/CD
  16. Configuration
    16.1 Configuration file
    16.2 Verification targets
    16.3 Supported subset declarations
    16.4 External contracts
    16.5 Proof settings
  17. Example Workflows
    17.1 Idempotent payment
    17.2 Bank transfer
    17.3 Authorization
    17.4 Resource acquisition/release
    17.5 State machine
    17.6 Regression
  18. Quality and Verification Strategy
    18.1 Compiler testing
    18.2 IR golden tests
    18.3 Semantic tests
    18.4 Differential tests
    18.5 Property-based testing
    18.6 Proof tests
    18.7 Integration testing
    18.8 Soundness testing
  19. Performance and Scalability
    19.1 Extraction
    19.2 IR
    19.3 Lean generation
    19.4 Proof checking
    19.5 Caching
    19.6 Incremental verification
  20. Security and Trust
    20.1 Trusted computing base
    20.2 External systems
    20.3 Malicious or malformed input
    20.4 Reproducibility
    20.5 Supply-chain concerns
    20.6 Evidence artifacts
  21. Metrics and KPIs
    21.1 Product adoption
    21.2 Formal coverage
    21.3 Proof effectiveness
    21.4 Developer productivity
    21.5 Delivery impact
    21.6 Business value
  22. Commercial / Client Value
    22.1 Engineering value
    22.2 Risk value
    22.3 Assurance value
    22.4 Differentiation
    22.5 Service offering
  23. Delivery Roadmap
    23.1 Feasibility phase
    23.2 MVP
    23.3 Pilot
    23.4 V1
    23.5 Future releases
  24. Resource Requirements
    24.1 Team
    24.2 Skills
    24.3 Infrastructure
    24.4 Budget categories
  25. Risk Register
    25.1 Technical risks
    25.2 Product risks
    25.3 Adoption risks
    25.4 Commercial risks
  26. Acceptance Criteria
    26.1 Feasibility
    26.2 MVP
    26.3 Production pilot
  27. Open Questions
    27.1 Semantic questions
    27.2 API questions
    27.3 Scope questions
  28. Evidence Register
    28.1 Primary sources
    28.2 Interpretation rules
```

---

# 2. Product Definition

## 2.1 Vision

Effect Lean should make formal verification approachable to teams that already build production systems with Effect.

Today, an Effect application can express:

* success values,
* typed errors,
* dependencies,
* service composition,
* resource scopes,
* scheduling,
* fibers,
* concurrency,
* validation,
* workflows,
* and other structured application semantics.

Effect's own documentation describes `Effect<A, E, R>` as a description of a computation in terms of its success, error, and requirements channels. [E1]

Effect Lean should use that structure as the starting point for formal modeling instead of attempting to reconstruct semantics from arbitrary JavaScript execution.

The strategic vision is:

```text
Production Effect Application
            │
            │
            ▼
     Static extraction
            │
            ▼
       Effect IR
            │
            ▼
   Formal Lean semantics
            │
            ▼
    Specifications
            │
            ▼
 Machine-checked proofs
```

The desired developer experience is:

```text
write Effect code
       ↓
mark critical behavior
       ↓
run effect-lean check
       ↓
receive proof obligations
       ↓
prove / refine specification
       ↓
CI verifies proofs
```

---

# 3. Product Proposition

## 3.1 Core proposition

Effect Lean provides:

1. **source-level extraction** from supported TypeScript/Effect code;
2. **an explicit intermediate representation**;
3. **translation into Lean**;
4. **formal specifications for business invariants**;
5. **machine-checked proofs**;
6. **source-level diagnostics**;
7. **CI integration**;
8. **reproducible verification artifacts**.

The product must optimize for:

> **high-value formal assurance per engineering hour**

rather than maximizing the percentage of the codebase that can be formally verified.

---

# 4. Problem and Opportunity

## 4.1 Current engineering problem

Modern TypeScript applications can be large, distributed, asynchronous and operationally complex.

Traditional validation normally combines:

* compiler/type checking,
* unit tests,
* integration tests,
* end-to-end tests,
* property-based tests,
* static analysis,
* observability,
* code review,
* production monitoring.

These techniques are essential, but they generally do not provide a machine-checked universal proof of a business invariant over all states represented by the model.

For example, tests might demonstrate:

```text
payment A succeeds
payment B succeeds
duplicate payment is rejected
```

Formal verification can instead target a statement such as:

```text
For every valid execution represented by the model,
a payment identifier cannot cause two successful gateway charges.
```

That is a materially different assurance claim.

## 4.2 Verification gap

The gap can be expressed as:

```text
              Type safety
                   │
                   ▼
              Runtime tests
                   │
                   ▼
          Property-based tests
                   │
                   ▼
          Formal specification
                   │
                   ▼
          Machine-checked proof
```

Each layer answers a different question.

Type checking:

> Does the program satisfy the static constraints expressed by the language/type system?

Testing:

> Does the implementation behave as expected for the tested scenarios?

Property-based testing:

> Does the implementation satisfy the tested property across generated examples?

Formal proof:

> Does the formal model satisfy the specified property for all states/input values represented by that model?

The product is therefore not intended to replace testing.

It should make the testing and assurance stack stronger.

---

# 5. Why Effect Is a Viable Verification Target

Effect is unusually interesting for this purpose because its model is already structured around explicit computations.

Effect currently documents:

```text
Effect<Success, Error, Requirements>
```

where:

* `Success` describes the success result;
* `Error` describes expected failures;
* `Requirements` describes dependencies represented through `Context`. [E1]

Effect also provides constructs for service management through `Context` and `Layer`. [E2]

This is valuable because formal extraction can recognize meaningful program structure:

```text
Effect.succeed(...)
Effect.fail(...)
Effect.map(...)
Effect.flatMap(...)
Effect.gen(...)
Effect.catch(...)
Context.Service
Layer
```

rather than treating the application as arbitrary JavaScript instructions.

This significantly narrows the semantic problem.

---

# 6. Evidence and Technical Rationale

## 6.1 Effect evidence

Effect's current public repository describes the library as intended for production TypeScript applications and explicitly highlights typed errors, dependency injection, structured concurrency, scheduling, tracing and schema validation. [E1]

The current repository also identifies Effect v4 as a release candidate and states current ecosystem requirements including TypeScript 5.9+ and Node.js 18+ as the general minimum runtime. These version details should be treated as version-specific product inputs, not permanent assumptions. [E3]

Effect also explicitly documents:

* typed failures,
* defects,
* contextual requirements,
* fibers,
* resource/lifecycle mechanisms,
* layers,
* Schema,
* concurrency.

This creates a substantial formalization surface, but also demonstrates why the product must be incremental.

## 6.2 TypeScript compiler evidence

The TypeScript compiler architecture already provides a natural extraction foundation.

The TypeScript Compiler API exposes:

* `Program`,
* `SourceFile`,
* AST nodes,
* symbols,
* types,
* `TypeChecker`,
* compiler diagnostics.

The official TypeScript Compiler API documentation describes `Program` as the representation of the application and `TypeChecker` as the mechanism for reasoning about types and syntax-tree entities. [E4]

Effect Lean should therefore use the compiler's own semantic model rather than implement a second TypeScript parser/type checker.

## 6.3 Aeneas precedent

Aeneas is the primary architectural precedent.

Aeneas does not directly transform unrestricted Rust text into proofs.

Its documented workflow is:

```text
Rust
 ↓
Charon
 ↓
LLBC
 ↓
Aeneas
 ↓
Lean / other proof backends
 ↓
proofs
```

The official Aeneas documentation explicitly describes Charon producing serialized LLBC and Aeneas translating LLBC into Lean code. [E5]

This architecture is directly relevant to Effect Lean:

```text
TypeScript
 ↓
TypeScript compiler
 ↓
Effect IR
 ↓
Effect Lean
 ↓
Lean
 ↓
proofs
```

Aeneas also explicitly documents limitations and requires users to operate within the supported semantic subset. [E5]

That is important evidence against designing Effect Lean as:

> "A tool that can verify any TypeScript application."

The more defensible product is:

> "A tool that provides strong formal guarantees over a deliberately specified subset."

## 6.4 Lean evidence

Lean provides dependent-type-based theorem proving, inductive types, recursion, structures, type classes and tactics. Its official theorem-proving documentation describes Lean as a system for expressing propositions and proofs and reasoning about programs and data structures. [E6]

This makes Lean a suitable proof backend because the formalization can directly represent:

* domain types,
* algebraic data types,
* invariants,
* preconditions,
* postconditions,
* recursive state transitions,
* service contracts,
* and proofs over these representations.

## 6.5 Formal-methods evidence

NIST explicitly describes formal methods as capable of providing significant verification benefits and notes that they may be the only approach capable of demonstrating absence of certain undesirable behaviors.

However, NIST also highlights cost and historically notes concentrated use in high-risk domains. [E7]

Therefore Effect Lean should follow a **risk-based verification strategy**.

The product should not promise:

```text
verify everything
```

but:

```text
identify the most expensive/high-risk invariants
and formalize those first.
```

## 6.6 Software-assurance evidence

NASA describes software IV&V as rigorous evaluation of correctness and quality over the software lifecycle, with stated benefits including earlier identification of high-risk errors, greater confidence, performance reporting and reduced rework. [E8]

This does not prove that Effect Lean itself will produce the same benefits.

It does support the broader product positioning:

> Formal assurance is an established engineering discipline for systems where certain failures are sufficiently costly to justify additional verification effort.

## 6.7 Industry adoption evidence

A survey of 216 professionals and researchers in mission-critical software found increased intent to apply formal methods but also reported significant perceived challenges around scalability, skills and education. [E9]

These findings should directly influence product design.

Effect Lean therefore needs:

* automation,
* an Effect-native developer experience,
* understandable diagnostics,
* incremental adoption,
* reproducible builds,
* and explicit scope boundaries.

---

# 7. Product Goals

## 7.1 Primary goals

### G1 — Prove critical business properties

Enable machine-checked proofs for properties such as:

* money conservation,
* non-negative balances,
* authorization,
* idempotency,
* valid state transitions,
* resource lifecycle,
* protocol correctness.

### G2 — Avoid application rewrites

Developers should not have to rewrite the production application in Lean.

Lean is the verification backend.

### G3 — Preserve Effect semantics at the right abstraction level

The generated model should retain important Effect concepts rather than flattening the application into arbitrary JavaScript semantics.

### G4 — Integrate with ordinary development

Formal verification must support:

* Git,
* pull requests,
* CI,
* incremental changes,
* reproducible generation,
* IDE navigation.

### G5 — Measure cost

The tool must make it possible to measure:

* proof effort,
* proof maintenance,
* extraction success,
* verification time,
* proof coverage,
* developer friction.

### G6 — Build an evidence-based business case

The pilot must establish whether the capability is commercially and technically worthwhile before major productization.

---

# 8. Secondary Goals

The system should eventually:

* generate proof obligations automatically;
* infer useful candidate invariants;
* support property-based test generation from specifications;
* integrate with Effect Schema;
* support resource-safety proofs;
* support selected concurrency properties;
* provide proof reports for clients;
* support reusable proof libraries;
* expose verification evidence as CI artifacts.

---

# 9. Non-Goals

## 9.1 Arbitrary JavaScript verification

Out of scope for MVP.

The product must reject or abstract unsupported runtime behavior rather than pretending to prove it.

## 9.2 Full browser/runtime verification

Browser DOM, arbitrary event loops, browser internals and arbitrary third-party JavaScript are outside MVP scope.

## 9.3 Automatic proof of all programs

The product will not promise complete automation.

Some properties necessarily require human-authored specifications and/or proofs.

## 9.4 Replacement for integration testing

Formal verification cannot automatically establish that:

* Stripe behaves according to a contract,
* PostgreSQL is correctly configured,
* a network behaves correctly,
* production credentials are correct,
* infrastructure is available,
* external services respect their contracts.

Those belong to other validation layers.

## 9.5 Replacement for security testing

Static/formal reasoning is not a substitute for:

* penetration testing,
* dependency scanning,
* infrastructure security,
* secret management,
* runtime security monitoring.

---

# 10. User Personas

## 10.1 Application Developer

Needs:

* minimal workflow disruption;
* understandable errors;
* IDE support;
* fast incremental feedback.

Success criterion:

> I can see why the proof failed without becoming a Lean expert.

## 10.2 Senior Engineer / Architect

Needs:

* confidence in architecture;
* explicit invariants;
* proof boundaries;
* maintainable specifications.

Success criterion:

> I can identify which parts of a system are formally guaranteed and exactly what assumptions those guarantees depend on.

## 10.3 Formal Verification Engineer

Needs:

* expressive Lean model;
* source mapping;
* deterministic generation;
* reusable tactics;
* explicit semantics.

Success criterion:

> I can reason about the generated model without fighting the extractor.

## 10.4 Engineering Manager

Needs:

* measurable ROI;
* delivery impact;
* risk reduction;
* predictable engineering cost.

Success criterion:

> I can determine whether formal verification is economically justified for a project.

## 10.5 Client Technical Stakeholder

Needs:

* evidence;
* traceability;
* reproducibility;
* auditability.

Success criterion:

> I can identify what was verified, against which specification, under which assumptions, and reproduce the result.

## 10.6 Risk / Compliance Stakeholder

Needs:

* explicit control objectives;
* evidence artifacts;
* proof status;
* assumptions and exclusions.

Success criterion:

> Verification evidence is auditable and clearly bounded.

---

# 11. Priority Use Cases

Use cases are ordered by expected relevance to an MVP, not by an overall technology ranking.

---

## 11.1 Use Case A — Idempotent Payment

### Business requirement

For a given payment ID:

> the business process must not execute a successful gateway charge more than once.

### Example Effect code

```ts
const charge = Effect.gen(function* () {
  const db = yield* Database
  const gateway = yield* PaymentGateway

  const existing = yield* db.findPayment(paymentId)

  if (existing !== undefined) {
    return existing.receipt
  }

  const receipt = yield* gateway.charge(amount)

  yield* db.savePayment({
    paymentId,
    amount,
    receipt
  })

  return receipt
})
```

### Formal property

A model may express:

```text
For every execution,
count(successfulGatewayCharge(paymentId)) ≤ 1
```

or more precisely, depending on the selected abstract semantics:

```text
∀ execution,
gatewayCharges(paymentId) ≤ 1
```

### Verification value

This is valuable because a simple refactoring can change the behavior materially while preserving:

* TypeScript compilation,
* type correctness,
* many unit tests,
* ordinary integration behavior under non-adversarial scenarios.

---

# 12. Use Case B — Financial Transfer Invariants

Given:

```text
Transfer(from, to, amount)
```

a successful transfer should satisfy:

```text
balance'(from) = balance(from) - amount
balance'(to)   = balance(to) + amount
```

and potentially:

```text
totalBalance' = totalBalance
```

assuming fees are excluded from the property.

Additional invariants may include:

```text
amount > 0
balance(from) >= amount
```

and:

```text
no account balance becomes negative
```

subject to the business model and assumptions.

---

# 13. Use Case C — Authorization

Example requirement:

```text
Only users with permission P can successfully execute operation O.
```

Formalized as:

```text
successful(O(user)) → permission(user, P)
```

This is particularly suitable for proof because authorization logic often has a relatively small formal state space compared with an entire application.

---

# 14. Use Case D — Valid State Transitions

Suppose:

```text
Pending
  ↓
Authorized
  ↓
Captured
  ↓
Settled
```

The system should prohibit invalid transitions such as:

```text
Settled → Pending
Captured → Authorized
```

The formal model can encode transitions as an inductive relation and prove:

```text
every reachable state is valid
```

---

# 15. Use Case E — Resource Lifecycle

Effect provides structured resource-management mechanisms.

MVP support should allow specifications such as:

```text
Acquire → use → Release
```

and:

```text
for every successfully acquired resource,
the modeled execution performs the corresponding release.
```

The exact concurrency semantics of resource behavior should be deferred until the sequential/resource semantics are stable.

---

# 16. Use Case F — Data Validation

Effect Schema defines schemas for validating and transforming data and also exposes generated representations such as JSON Schema and arbitraries. [E10]

A future Effect Lean integration can potentially use Schema definitions as a common source for:

```text
runtime validation
        +
TypeScript types
        +
formal Lean types
```

This is not an MVP requirement, but it is a strategically valuable future direction.

---

# 17. Product Principles

## P1 — Formalize the business invariant, not merely the implementation

The objective is not:

> "prove this function compiles."

The objective is:

> "prove the critical property that this function is supposed to preserve."

## P2 — Make unsupported behavior explicit

Unsupported constructs must produce diagnostics.

Example:

```text
EL1007 UnsupportedConstruct

The verifier cannot currently model:
  Promise.race(...)

Location:
  payments.ts:84:19

Suggested action:
  Provide a verifier contract or move this logic outside
  the currently supported verification boundary.
```

The tool must never silently approximate unsupported behavior.

## P3 — Generated code is disposable

Generated artifacts must be separated from user specifications/proofs.

Recommended structure:

```text
proof/
├── Generated/
├── Spec/
├── Proof/
└── Contracts/
```

Regeneration must not overwrite human-authored proofs.

## P4 — Every proof must expose assumptions

A proof should identify:

```text
Verified property
Assumptions
External contracts
Excluded behavior
Generated model version
Lean toolchain version
Source revision
```

## P5 — Proofs must be reproducible

A successful proof in CI should be reproducible from the repository and pinned toolchain.

## P6 — Testing remains mandatory

Effect Lean should coexist with:

* unit tests,
* integration tests,
* property-based tests,
* end-to-end tests,
* production observability.

This is consistent with NIST's discussion that formal methods and testing can be complementary rather than mutually exclusive. [E11]

---

# 18. Product Scope

## 18.1 MVP Verification Subset

The MVP should support a deliberately constrained subset.

### TypeScript language features

Support:

* `const`;
* local variables;
* functions;
* arrow functions;
* object literals;
* readonly records;
* arrays where semantics are straightforward;
* primitive values;
* string/number/boolean literals;
* union types;
* literal types;
* discriminated unions;
* `if`;
* conditional expressions;
* supported `switch`;
* function calls to known/registered functions;
* limited recursion;
* immutable transformations.

### Effect features

Priority support:

```text
Effect.succeed
Effect.fail
Effect.map
Effect.flatMap
Effect.gen
Effect.catch
Effect.catchTag
Effect.service / service access patterns
Context.Service
Layer / provide patterns
Effect.sync
```

The exact API recognition layer must be version-gated because Effect APIs evolve.

### MVP exclusions

Initially exclude or abstract:

* arbitrary Promise usage;
* arbitrary JavaScript exceptions;
* DOM;
* uncontrolled mutation;
* dynamic property access;
* metaprogramming;
* `eval`;
* reflection-heavy behavior;
* unrestricted third-party libraries;
* arbitrary networking semantics;
* unrestricted concurrency;
* arbitrary scheduler/runtime behavior.

---

# 19. System Architecture

## 19.1 High-level architecture

```text
                TypeScript Project
                       │
                       ▼
             TypeScript Compiler API
                       │
              AST + Type Information
                       │
                       ▼
              Effect Recognizer
                       │
                       ▼
                 Effect IR
                       │
          ┌────────────┴────────────┐
          │                         │
          ▼                         ▼
     IR validation            source mapping
          │
          ▼
       Lean Lowering
          │
          ▼
   Generated Lean Model
          │
          ├───────────────┐
          │               │
          ▼               ▼
    Specifications      Contracts
          │               │
          └───────┬───────┘
                  ▼
            Lean Proofs
                  │
                  ▼
          Verification Result
                  │
       ┌──────────┴──────────┐
       ▼                     ▼
   CLI output             CI artifact
```

---

# 20. Major Components

## 20.1 `extractor`

Responsibilities:

* load TypeScript project;
* obtain compiler program;
* inspect AST;
* resolve symbols;
* resolve types;
* identify Effect APIs;
* construct Effect IR;
* emit source maps;
* emit diagnostics.

## 20.2 `ir`

Responsibilities:

* define canonical IR schema;
* validate IR;
* serialize/deserialize IR;
* version IR;
* support golden tests.

## 20.3 `compiler`

Responsibilities:

* IR → Lean;
* type translation;
* effect translation;
* generated declarations;
* specifications;
* proof obligations;
* source mapping.

## 20.4 `lean`

Responsibilities:

* semantic runtime model;
* Result;
* Effect;
* Context;
* State;
* resources;
* lemmas;
* tactics;
* specification helpers.

## 20.5 `cli`

Responsibilities:

```text
effect-lean init
effect-lean extract
effect-lean check
effect-lean prove
effect-lean report
effect-lean clean
```

## 20.6 `vscode`

Future component:

* diagnostics;
* proof status;
* source → Lean navigation;
* specification editing;
* proof-goal inspection.

---

# 21. Effect IR

## 21.1 IR Design Objectives

The IR must be:

1. deterministic;
2. versioned;
3. serializable;
4. independent of Lean;
5. expressive enough for future proof backends;
6. easier to reason about than raw TypeScript AST;
7. stable enough for golden tests.

A major architectural principle is:

> The IR should represent program semantics relevant to verification, not reproduce the TypeScript AST.

---

# 22. Proposed Core IR

Conceptually:

```ts
type Expr =
  | Pure
  | Fail
  | Bind
  | Map
  | Call
  | If
  | Match
  | GetService
  | Provide
  | StateGet
  | StateSet
  | Loop
  | Catch
  | Ensure
  | External
  | Assert
```

---

# 23. Example IR

Source:

```ts
const program = Effect.gen(function* () {
  const db = yield* Database
  const user = yield* db.findUser(id)

  if (!user.active) {
    return yield* Effect.fail(new InactiveUser())
  }

  return user
})
```

Possible conceptual IR:

```text
Bind(
  GetService(Database),
  λ db =>
    Bind(
      Call(db, "findUser", id),
      λ user =>
        If(
          not(user.active),

          Fail(InactiveUser),

          Pure(user)
        )
    )
)
```

This structure is considerably easier to translate into a formal calculus than arbitrary JavaScript control flow.

---

# 24. Type Representation

The IR type system should support:

```text
Primitive
Literal
Record
Tuple
Array
Union
Option
Either / Result
Function
Service
Effect
State
```

Potential future categories:

```text
Refinement
Indexed type
Branded type
Schema-derived type
```

The implementation should avoid prematurely reproducing every TypeScript type-system feature.

---

# 25. Effect Representation

A conceptual model for MVP can be:

```lean
inductive Result (E A)
  | success (value : A)
  | failure (error : E)
```

and:

```lean
structure Effect (R E A) where
  run : R → Result E A
```

This is a **formal model**, not a statement that the production Effect runtime is literally implemented as this function type.

The model may be sufficient for a sequential deterministic subset.

The distinction must be documented.

---

# 26. Requirements / Services Model

Because Effect exposes dependencies through its requirements/context system, the formal model should preserve this information.

Conceptually:

```lean
structure Env where
  database : Database
  gateway  : PaymentGateway
  auth     : Authorization
```

An extracted effect may therefore become:

```lean
Effect Env Error ResultType
```

rather than hard-coded global dependencies.

This is important because formal verification should distinguish:

```text
program logic
```

from:

```text
behavior assumed of dependencies.
```

---

# 27. External Contracts

External systems must be modeled through explicit contracts.

Example:

```lean
class PaymentGateway where
  charge :
    PaymentId →
    Amount →
    GatewayResult
```

The proof may then rely on a contract such as:

```text
gateway contract:
a successful charge is counted exactly once
```

or, depending on the system:

```text
gateway contract:
repeated requests with the same idempotency key
produce an observationally equivalent result.
```

The proof is only as strong as the external contract.

Therefore generated verification reports must show contract dependencies.

---

# 28. Trust Boundary

Effect Lean must maintain an explicit trust model.

The verification chain is:

```text
Source Code
   ↓
TypeScript compiler analysis
   ↓
Extraction
   ↓
Effect IR
   ↓
Lean model
   ↓
Specification
   ↓
Lean kernel checking
```

A central research/engineering requirement is to determine how the correspondence between:

```text
source semantics
```

and:

```text
generated formal semantics
```

will be established.

A generated Lean theorem can prove:

```text
property(model(program))
```

without automatically proving:

```text
property(actual_runtime(program))
```

unless the extraction/semantic correspondence has been established to the required assurance level.

This must be treated as a first-class product concern, not buried in documentation.

---

# 29. Correspondence Strategy

The project should pursue three increasing levels.

## Level 1 — Engineering correspondence

Demonstrate through extensive differential tests that the extracted model behaves equivalently for the supported subset.

## Level 2 — Semantic specification

Define formal operational/denotational semantics for the Effect IR and document the interpretation of every supported construct.

## Level 3 — Extraction soundness

Where feasible, prove key correspondence lemmas between source-level constructs and IR semantics.

This should be a longer-term research objective.

The product must not claim the strongest level unless it has actually been established.

---

# 30. Defects vs Typed Errors

Effect distinguishes expected typed errors from unexpected defects. [E12]

Effect Lean should preserve this distinction where relevant.

Conceptually:

```text
Failure<E>
Defect<D>
Interrupt<I>
```

The MVP may initially model only:

```text
Success
TypedFailure
```

with defects abstracted or rejected.

Later versions may model:

```text
Cause
Fail
Die
Interrupt
```

to reflect more of the Effect execution semantics.

---

# 31. Concurrency

Concurrency is explicitly a future-level semantic challenge.

Effect currently exposes fibers and structured concurrency. Its documentation describes fibers as runtime representations of executing effects and distinguishes them from the lazy immutable effect description. [E13]

Effect Lean should therefore not pretend that a sequential model proves arbitrary concurrent behavior.

## MVP

Restricted/no concurrency.

## V1

Selected structured concurrency patterns.

## Future

Formal model for:

* fiber spawning;
* joining;
* interruption;
* race;
* parallel composition;
* supervision;
* scheduling assumptions.

A formal concurrency semantics should be introduced only after sequential semantics are reliable.

---

# 32. Specifications

The specification layer is the central human-facing formalization surface.

A specification may define:

```text
Precondition
Postcondition
Invariant
Refinement
State transition
Assumption
Contract
```

Example conceptual API:

```ts
spec({
  name: "payment-idempotency",

  requires: [
    "paymentId !== undefined",
    "amount > 0"
  ],

  ensures: [
    "successfulChargeCount(paymentId) <= 1"
  ]
})
```

The exact syntax is intentionally subject to prototype evaluation.

The principle is more important than syntax:

> Specifications should remain close to business terminology and not force developers to encode every requirement directly as low-level Lean.

---

# 33. Specification Categories

## 33.1 Preconditions

Example:

```text
amount > 0
```

## 33.2 Postconditions

Example:

```text
success → receipt.paymentId = input.paymentId
```

## 33.3 State invariants

Example:

```text
∀ reachable state s,
balance(s) ≥ 0
```

## 33.4 Relational properties

Example:

```text
same request + same idempotency key
→ equivalent observable result
```

## 33.5 Conservation properties

Example:

```text
successful transfer
→ total ledger value preserved
```

## 33.6 Authorization properties

Example:

```text
successful sensitive operation
→ permission was present
```

---

# 34. Proof Obligations

The extractor/compiler should generate explicit proof obligations.

Example:

```text
Obligation EL-PAY-001

Property:
  successful charge count(paymentId) ≤ 1

Program:
  chargePayment

Dependencies:
  Database
  PaymentGateway

Assumptions:
  Database lookup returns existing record when committed
  Gateway contract satisfies specified idempotency behavior

Status:
  UNPROVEN
```

This improves traceability between code, business requirement and proof.

---

# 35. Proof Organization

Recommended repository:

```text
effect-lean.json

src/
  payment.ts

proof/
  Generated/
    Payment.lean
    Database.lean
    Types.lean

  Contracts/
    PaymentGateway.lean
    Database.lean

  Spec/
    PaymentSpec.lean

  Proof/
    PaymentIdempotency.lean
    PaymentAuthorization.lean
```

Generated files must never contain business-critical proof logic.

---

# 36. Lean Backend Requirements

## LB-001

The backend must emit valid Lean source.

## LB-002

Generated Lean must be deterministic.

## LB-003

Generated declarations must have stable names.

## LB-004

Source mappings must survive generation.

## LB-005

Generated code must be separately compilable.

## LB-006

Generated code must not overwrite human proof files.

## LB-007

Lean toolchain versions must be pinned.

## LB-008

Build output must include proof status.

---

# 37. Tactics

Effect Lean should provide a domain-specific tactic layer rather than requiring users to write all proofs from first principles.

Potential tactics:

```text
effect_simp
effect_reduce
effect_cases
effect_unfold
effect_invariant
effect_contract
effect_state
effect_result
```

Example conceptual workflow:

```lean
theorem transfer_preserves_total_balance :
  ...
:= by
  effect_reduce
  effect_cases
  simp
  omega
```

The exact tactic implementation is subject to feasibility work.

---

# 38. Source Mapping

A user must be able to trace:

```text
Lean proof obligation
        ↓
IR node
        ↓
TypeScript source location
```

Example diagnostic:

```text
Proof obligation failed

src/payment.ts:48:14

Expression:
  gateway.charge(amount)

Related invariant:
  PaymentIdempotency

Generated model:
  Generated.Payment.charge_42
```

This is essential for developer adoption.

---

# 39. Diagnostics

Diagnostics should have:

* code;
* severity;
* source range;
* category;
* explanation;
* affected property;
* suggested remediation.

Example categories:

```text
EL1000 Unsupported TypeScript construct
EL1100 Unsupported Effect operation
EL1200 Ambiguous dependency
EL1300 External behavior lacks contract
EL2000 Generated model mismatch
EL3000 Proof obligation unresolved
EL4000 Non-deterministic generation
EL5000 Specification error
EL6000 Toolchain mismatch
```

---

# 40. CLI

## 40.1 Initialize

```bash
effect-lean init
```

Creates:

```text
effect-lean.json
proof/
```

## 40.2 Extract

```bash
effect-lean extract
```

Output:

```text
✓ TypeScript project loaded
✓ 143 source files analyzed
✓ 17 Effect workflows discovered
✓ 15 workflows within supported subset
⚠ 2 workflows require unsupported contracts
✓ IR generated
```

## 40.3 Check

```bash
effect-lean check
```

Expected behavior:

```text
Extraction      PASS
IR validation   PASS
Lean generation PASS
Lean build      PASS
Proofs          13/15 PASS
```

## 40.4 Report

```bash
effect-lean report
```

Generates:

```text
verification-report.json
verification-report.html
```

---

# 41. CI Integration

Recommended CI workflow:

```yaml
- run: npm ci

- run: npm run build

- run: effect-lean extract

- run: effect-lean check
```

A branch should fail when a mandatory proof changes from:

```text
PROVEN
```

to:

```text
UNPROVEN
```

unless an explicit policy allows the change.

---

# 42. Verification Policies

Example:

```json
{
  "policies": {
    "criticalInvariants": "must-pass",
    "newUnverifiedCriticalCode": "fail",
    "warnings": "allow"
  }
}
```

Possible classifications:

```text
critical
important
advisory
experimental
```

The classification is a project policy, not an automatically inferred measure of business importance.

---

# 43. Example: Payment Verification Workflow

## Step 1

Developer writes normal Effect code.

## Step 2

Developer identifies critical property:

```text
one payment ID cannot produce multiple successful charges.
```

## Step 3

The extractor recognizes:

```text
Database service
PaymentGateway service
Effect.gen
Effect.flatMap
conditional branch
typed failures
```

## Step 4

The IR compiler produces formal semantics.

## Step 5

A specification declares:

```text
successfulChargeCount(paymentId) ≤ 1
```

## Step 6

Lean checks the proof.

## Step 7

CI prevents regressions.

---

# 44. Example Regression

Suppose a refactor changes:

```ts
const existing = yield* db.findPayment(paymentId)

if (existing) {
  return existing.receipt
}

const receipt = yield* gateway.charge(amount)
```

into:

```ts
const receipt = yield* gateway.charge(amount)

const existing = yield* db.findPayment(paymentId)

if (existing) {
  return existing.receipt
}
```

The code may still:

* type-check;
* compile;
* pass unrelated tests.

The formal invariant should fail if the model establishes that duplicate execution can cause multiple charges.

This is a core demonstration scenario for the pilot.

---

# 45. Testing and Formal Verification Model

Effect Lean must explicitly position itself alongside testing.

## Testing answers:

```text
Did the application behave as expected
for these executed examples?
```

## Formal verification answers:

```text
Does the formal model satisfy the specified
property for all states/inputs in its model?
```

## Property-based testing answers:

```text
Does the implementation continue to satisfy
the property across many automatically generated cases?
```

The recommended engineering stack is:

```text
Type system
    +
Unit tests
    +
Integration tests
    +
Property-based tests
    +
Formal proofs
    +
Runtime observability
```

No single layer should be represented as sufficient for all software assurance requirements.

---

# 46. Differential Validation

A critical engineering requirement is to compare:

```text
Effect execution
```

against:

```text
Lean model execution
```

for generated test cases.

For supported pure/sequential constructs:

```text
input
 ↓
real Effect program
 ↓
observable result

input
 ↓
extracted model
 ↓
Lean result
```

The results should be compared.

This does not itself establish mathematical soundness, but it is strong engineering evidence for semantic alignment.

---

# 47. Golden Tests

Each supported feature should have:

```text
TypeScript input
Expected IR
Expected Lean structure
Expected proof outcome
Expected diagnostics
```

Example:

```text
fixtures/
  effect-succeed/
  effect-fail/
  effect-map/
  effect-flatmap/
  effect-gen/
  catch/
  services/
  layers/
  invalid/
```

---

# 48. Negative Tests

The tool must test failure behavior as carefully as successful behavior.

Examples:

```text
unsupported Promise.race
dynamic property lookup
unmodeled exception
uncontracted external service
unsupported mutation
unsupported library function
```

The required behavior is:

```text
diagnostic
+
precise location
+
clear reason
```

not:

```text
silently generate an incorrect model.
```

---

# 49. Property-Based Testing

The implementation itself should use property-based tests for compiler correctness where practical.

Potential properties:

```text
IR serialization round trip preserves meaning
```

```text
generated identifiers remain stable
```

```text
equivalent TypeScript expressions lower to equivalent IR
```

```text
supported constructs never produce malformed Lean
```

Effect Schema already provides arbitrary-generation capabilities, which may become useful for future integrated verification/test workflows. [E10]

---

# 50. Performance Requirements

Initial performance targets should be measured empirically rather than asserted as final guarantees.

## Extraction

For a pilot repository, target:

```text
incremental extraction < 30 seconds
```

and investigate:

```text
full extraction < 2 minutes
```

These are proposed engineering targets, not evidence-backed industry benchmarks.

## Lean generation

Target:

```text
< 30 seconds incremental
```

for typical verified units.

## CI proof checking

The pilot should establish acceptable thresholds based on:

* repository size;
* number of proof obligations;
* proof complexity;
* available CI workers.

The key business requirement is:

> Verification must not create an uncontrolled CI bottleneck.

---

# 51. Incremental Verification

A major engineering feature should be content-based invalidation.

If:

```text
src/user.ts
```

changes but:

```text
src/payment.ts
```

and its dependencies do not, the system should avoid rebuilding unrelated formal models.

Potential dependency graph:

```text
TypeScript modules
        ↓
Effect IR modules
        ↓
Lean modules
        ↓
proof obligations
```

A future cache can store:

```text
source hash
compiler version
IR version
Lean version
proof environment
```

---

# 52. Reproducibility

Every verification artifact should include:

```text
source revision
Effect version
TypeScript version
effect-lean version
IR version
Lean version
configuration hash
contract versions
specification versions
timestamp
```

The result should be reproducible independently of the developer machine.

---

# 53. Version Compatibility

Effect Lean must not assume a permanently stable Effect API.

Recommended strategy:

```text
Effect frontend adapter
        │
   ┌────┴─────┐
   ▼          ▼
Effect v3   Effect v4
adapter     adapter
```

The IR should remain as version-independent as practical.

The initial product can target the Effect version selected by the pilot project and expand compatibility after semantic stability is established.

---

# 54. Configuration

Example:

```json
{
  "effectLean": {
    "effectVersion": "4",
    "entrypoints": [
      "src/payment.ts",
      "src/ledger.ts"
    ],
    "verification": {
      "mode": "strict"
    },
    "contracts": {
      "database": "./proof/Contracts/Database.lean",
      "paymentGateway": "./proof/Contracts/PaymentGateway.lean"
    },
    "output": {
      "directory": "./proof/Generated"
    }
  }
}
```

Exact schema should be designed during the prototype.

---

# 55. Verification Boundaries

A project should explicitly identify:

```text
Verified boundary
```

Example:

```text
src/domain/payment/**
```

and:

```text
Contract boundaries
```

such as:

```text
Database
PaymentGateway
Clock
Randomness
Network
```

The report should clearly distinguish:

```text
proved implementation properties
```

from:

```text
assumed external properties.
```

---

# 56. Security Requirements

## SEC-001

The extractor must not execute arbitrary application code during static extraction.

## SEC-002

Third-party code must not be treated as trusted simply because it compiles.

## SEC-003

External behavior must require explicit models/contracts when included in a proof.

## SEC-004

Generated artifacts must identify their provenance.

## SEC-005

CI must be able to run verification in an isolated environment.

## SEC-006

Toolchain dependencies should be pinned and audited.

---

# 57. Trusted Computing Base

The project should explicitly document the trusted computing base.

Potential components:

```text
Lean kernel
Lean compiler/toolchain
Effect Lean extraction logic
TypeScript compiler behavior
IR semantics
external contracts
specifications
```

A key long-term objective is to minimize what must be trusted for a final proof claim.

For example:

```text
Lean kernel checks theorem
```

is fundamentally different from:

```text
Effect Lean reports "verified"
```

The product must preserve that distinction.

---

# 58. Verification Report

Every verified target should be able to produce a report such as:

```text
Effect Lean Verification Report

Project:
  payments-service

Revision:
  8a31f6c

Tool:
  Effect Lean 0.1.x

Effect:
  vX

TypeScript:
  vX

Lean:
  vX

Verified units:
  12

Critical invariants:
  8

Proven:
  8

Unproven:
  0

Conditional:
  3

Excluded:
  1
```

Each property:

```text
Invariant:
  Payment Idempotency

Status:
  PROVEN

Source:
  src/payment.ts:31-67

Proof:
  Proof/PaymentIdempotency.lean

Assumptions:
  PaymentGateway contract v2
  Database contract v1

External systems:
  PaymentGateway
  Database
```

---

# 59. Formal Coverage

The product should define several distinct coverage concepts.

## 59.1 Invariant coverage

```text
critical business invariants formally specified
------------------------------------------------
critical business invariants identified
```

## 59.2 Proof coverage

```text
critical invariants with machine-checked proofs
------------------------------------------------
critical invariants selected for verification
```

## 59.3 Code coverage of formal semantics

```text
source constructs translated into verified model
-------------------------------------------------
source constructs inside selected boundary
```

These metrics must not be conflated.

A project could have:

```text
90% invariant proof coverage
```

without:

```text
90% code coverage.
```

That may be entirely acceptable if the verified invariants are the important ones.

---

# 60. KPI Framework

The KPI strategy should establish baselines before setting improvement claims.

## 60.1 Product KPI — Critical Invariant Coverage

Formula:

```text
formally specified critical invariants
--------------------------------------
identified critical invariants
```

Pilot target:

```text
≥80% of selected critical invariants
```

This is a proposed pilot target.

## 60.2 Product KPI — Proof Coverage

Formula:

```text
machine-checked critical invariants
-----------------------------------
selected critical invariants
```

Pilot target:

```text
≥90%
```

This is a proposed acceptance threshold for a selected verification scope, not an industry benchmark.

## 60.3 KPI — Extraction Success Rate

```text
successful extraction targets
-----------------------------
verification targets attempted
```

Initial target:

```text
≥90% for the explicitly supported subset
```

## 60.4 KPI — Proof Maintenance Cost

Measure:

```text
engineer-hours required to restore a proof
after an implementation change
```

Track:

* median;
* p75;
* p90.

This is likely more informative than raw proof count.

## 60.5 KPI — Cost per Verified Invariant

```text
total verification engineering cost
------------------------------------
number of successfully verified critical invariants
```

This should become a central economic metric.

## 60.6 KPI — Verification-Induced Delivery Friction

Measure:

```text
change lead time
CI duration
failed deployment rate
deployment rework
```

before and after adoption.

DORA currently identifies five software-delivery performance metrics, covering throughput and instability: change lead time, deployment frequency, failed deployment recovery time, change fail rate and deployment rework rate. [E14]

Effect Lean should not be introduced in a way that produces an unmeasured deterioration in delivery performance.

---

# 61. Proof Effectiveness KPI

Track:

```text
formal-proof-detected defects or previously
undemonstrated invariant violations
```

The important measure is not:

```text
number of proofs
```

but:

```text
evidence produced per verification effort.
```

Examples:

```text
bug found before production
refactor regression caught
missing authorization rule discovered
invalid state transition discovered
ambiguous requirement exposed
```

---

# 62. Defect Escape KPI

Where historical data exists:

```text
escaped critical defects
in formally verified components
```

should be compared with an appropriate baseline.

The PRD deliberately does **not** claim a fixed percentage reduction.

The pilot should produce the evidence.

---

# 63. DORA Guardrail KPIs

The project should monitor:

| KPI                             | Purpose                                    |
| ------------------------------- | ------------------------------------------ |
| Change lead time                | Detect delivery slowdown                   |
| Deployment frequency            | Detect release friction                    |
| Failed deployment recovery time | Monitor operational impact                 |
| Change fail rate                | Monitor deployment instability             |
| Deployment rework rate          | Monitor rework caused by production issues |

The goal is not to optimize every metric independently but to ensure verification does not create unacceptable engineering-system friction. [E14]

---

# 64. Business ROI Model

The business case should use risk-adjusted economics.

Define:

```text
Expected Risk Exposure
=
Probability of Failure
×
Business Impact
```

Then:

```text
Expected Benefit
=
Risk Reduction
+
Avoided Rework
+
Avoided Incident Cost
+
Assurance / Commercial Value
```

And:

```text
ROI
=
(Expected Benefit - Program Cost)
----------------------------------
Program Cost
```

This model should use actual client/project data whenever available.

---

# 65. Example ROI Calculation

Illustrative example only:

```text
Probability of critical failure = 5%
Potential impact               = €2,000,000

Expected risk exposure
= 0.05 × €2,000,000
= €100,000
```

If a formal-assurance program costs:

```text
€60,000
```

then the organization would need to evaluate whether the combined:

```text
expected risk reduction
+
rework reduction
+
assurance value
+
commercial value
```

justifies the investment.

This example is not a prediction of actual financial loss.

---

# 66. Commercial Value Proposition

Effect Lean can support a differentiated engineering service:

> We do not only test that critical business workflows work in selected scenarios; we can formally verify selected business invariants and provide reproducible proof evidence.

This can be valuable for clients operating systems involving:

* financial transactions;
* payments;
* identity;
* authorization;
* regulated workflows;
* contractual state machines;
* critical resource handling;
* high-value business rules.

The commercial proposition should not be:

```text
"we use Lean, therefore our software is better."
```

It should be:

```text
"for selected high-risk properties, we provide a stronger
level of assurance with machine-checked evidence."
```

---

# 67. Client Deliverables

A client-facing engagement could provide:

```text
1. Verified source boundary
2. Formal specifications
3. Generated model
4. Machine-checked proofs
5. Verification report
6. External-system assumptions
7. Known exclusions
8. CI verification pipeline
9. Proof-maintenance procedure
10. Verification KPI report
```

---

# 68. Proposed Client Service Model

A potential service lifecycle:

```text
Risk assessment
      ↓
Invariant identification
      ↓
Verification feasibility
      ↓
Formalization
      ↓
Extraction
      ↓
Proof
      ↓
CI integration
      ↓
Verification report
      ↓
Continuous regression verification
```

The commercial unit can eventually become:

```text
verified critical invariant
```

rather than:

```text
number of lines of TypeScript verified.
```

This is more aligned with business value.

---

# 69. Adoption Strategy

The recommended adoption model is incremental.

## Stage 1

One critical workflow.

## Stage 2

A small family of related invariants.

## Stage 3

A domain boundary.

## Stage 4

Selected critical services.

## Stage 5

Organization-level verification policy.

This minimizes adoption risk and creates measurable learning.

---

# 70. Roadmap

# Phase 0 — Feasibility Study

**Indicative duration:** 2–4 weeks.

### Objectives

Determine:

* whether Effect extraction is technically feasible;
* which subset should be supported;
* whether the generated Lean is maintainable;
* whether representative client code can be modeled;
* expected proof effort.

### Deliverables

```text
working TypeScript extractor prototype
small Effect IR
minimal Lean backend
3–5 examples
one end-to-end proof
initial KPI baseline
```

### Go/No-Go criteria

Proceed when:

```text
representative Effect programs can be extracted
AND
meaningful invariants can be proved
AND
proof workflow is maintainable
AND
technical limitations are understood.
```

---

# 71. Phase 1 — MVP

**Indicative duration:** 6–10 weeks.

### Supported

```text
Effect.succeed
Effect.fail
Effect.map
Effect.flatMap
Effect.gen
Effect.catch*
Context.Service
basic Layer/provide
basic branching
records
unions
pure/sequential workflows
external contracts
```

### Deliverables

```text
effect-lean CLI
IR format
Lean core library
source mapping
verification reports
CI support
golden-test suite
documentation
```

---

# 72. Phase 2 — Production Pilot

**Indicative duration:** 8–12 weeks.

Use one real application or critical subsystem.

Measure:

```text
proof coverage
engineering effort
proof maintenance
CI time
developer friction
defects found
DORA impact
cost per invariant
client willingness to pay
```

No productization decision should be based solely on successful demonstrations.

---

# 73. Phase 3 — V1

Potential additions:

```text
Effect Schema integration
stronger state modeling
resource semantics
better diagnostics
incremental verification
VS Code integration
proof automation
reusable domain libraries
formal verification dashboard
```

---

# 74. Future Research Areas

Potential later capabilities:

```text
fiber semantics
structured concurrency
race/interruption reasoning
parallel effects
scheduling
stream semantics
workflow semantics
distributed state
probabilistic/random behavior
external protocol refinement
automatic invariant generation
specification synthesis
```

These should not be committed to MVP.

---

# 75. Team Requirements

A strong feasibility team would contain approximately:

```text
1 × senior TypeScript/Effect engineer
1 × Lean/formal-methods engineer
0.25–0.5 × architect/product lead
```

For the pilot, additional support may come from:

```text
1 domain expert
1 QA/test engineer
1 DevOps/CI engineer, shared
```

The actual staffing plan should follow the selected project.

---

# 76. Required Skills

The project requires expertise in:

### TypeScript

* Compiler API
* ASTs
* type resolution
* module resolution

### Effect

* Effect semantics
* Context
* Layer
* typed errors
* resources
* fibers
* scheduling
* schemas

### Lean

* inductive types
* theorem proving
* dependent types
* tactics
* elaboration
* Lean project management

### Formal methods

* operational semantics
* invariants
* refinement
* contracts
* soundness
* abstraction

### Engineering

* compiler architecture
* IR design
* CI
* reproducible builds
* developer tooling.

---

# 77. Repository Structure

Recommended repository:

```text
effect-lean/
│
├── packages/
│   ├── extractor/
│   ├── ir/
│   ├── compiler/
│   ├── cli/
│   └── vscode/
│
├── lean/
│   ├── EffectLean/
│   │   ├── Core.lean
│   │   ├── Result.lean
│   │   ├── Effect.lean
│   │   ├── Context.lean
│   │   ├── State.lean
│   │   ├── Resource.lean
│   │   ├── Fiber.lean
│   │   ├── Concurrency.lean
│   │   ├── Spec.lean
│   │   └── Tactics.lean
│   │
│   └── lakefile.lean
│
├── fixtures/
├── examples/
├── docs/
├── benchmarks/
├── proof-tests/
└── README.md
```

---

# 78. Package Boundaries

The TypeScript side should be separated from the Lean side.

```text
@effect-lean/extractor
@effect-lean/ir
@effect-lean/compiler
@effect-lean/cli
@effect-lean/vscode
```

Potential future package:

```text
@effect-lean/schema
```

The naming can be revisited before publication.

---

# 79. Documentation Requirements

Documentation must include:

```text
Getting Started
Supported TypeScript Subset
Supported Effect API
Unsupported Features
Specification Guide
Contract Guide
Lean Guide
CI Guide
Troubleshooting
Semantic Model
Soundness / Trust Model
Performance Guide
Client Verification Report Guide
```

The supported-subset document is particularly important.

---

# 80. Error Handling for Unsupported Programs

The tool must classify programs into:

```text
VERIFIABLE
PARTIALLY VERIFIABLE
REQUIRES CONTRACT
UNSUPPORTED
```

Example:

```text
PaymentService

Status:
  PARTIALLY VERIFIABLE

Verified:
  authorization
  input validation
  state transitions

Requires contract:
  database atomicity
  external payment gateway semantics

Unsupported:
  concurrent retry scheduler
```

This is much more useful than a binary:

```text
verified / not verified
```

---

# 81. Formal Confidence Levels

The tool should avoid producing artificial numerical confidence scores.

Instead use categorical evidence:

```text
PROVEN
PROVEN UNDER CONTRACTS
SPECIFIED BUT UNPROVEN
OUTSIDE VERIFICATION BOUNDARY
UNSUPPORTED
```

This preserves semantic clarity.

---

# 82. Proof Regression

A previously proven invariant should become a protected CI asset.

Example:

```text
PaymentIdempotency
  status: PROVEN
```

A change causes:

```text
status: UNPROVEN
```

CI should fail under a mandatory policy.

This makes formal proof function similarly to a powerful regression guard.

---

# 83. Refactoring Requirements

A core product-quality target is proof resilience.

Measure how frequently harmless implementation changes cause:

```text
proof breakage
```

Desired outcome:

```text
small implementation refactor
→ generated model changes
→ theorem remains provable with little/no maintenance
```

A bad outcome would be:

```text
small TypeScript refactor
→ dozens of proofs require manual rewriting.
```

Proof maintenance must therefore be a dedicated KPI.

---

# 84. Semantic Stability Requirement

Generated Lean should avoid exposing irrelevant implementation details wherever possible.

For example, changing:

```ts
Effect.succeed(x).pipe(Effect.map(f))
```

to an equivalent:

```ts
Effect.succeed(f(x))
```

should ideally produce semantically equivalent generated models.

This helps prevent proof brittleness.

---

# 85. Abstraction Boundary

Effect Lean should have two distinct conceptual layers:

```text
Execution Model
```

and:

```text
Business Model
```

Example:

```text
Execution Model:
Effect.map
Effect.flatMap
service lookup
failure propagation

Business Model:
Payment
Receipt
Account
Authorization
Ledger
```

The proof experience should primarily expose the second layer.

---

# 86. Domain Libraries

Longer-term, domain-specific proof libraries could provide reusable theorems.

Example:

```text
Payment
  ├── idempotency
  ├── authorization
  └── state transitions

Ledger
  ├── conservation
  ├── nonnegative balance
  └── transaction validity

Inventory
  ├── conservation
  ├── reservation rules
  └── release rules
```

This enables economies of reuse.

---

# 87. Requirement Traceability

Every critical invariant should be traceable:

```text
Business Requirement
        ↓
Specification
        ↓
Source Implementation
        ↓
Effect IR
        ↓
Lean theorem
        ↓
Proof result
```

Example:

```text
REQ-PAY-003
     ↓
SPEC-PAY-IDEMPOTENCY
     ↓
src/payment.ts
     ↓
IR.Payment.charge
     ↓
PaymentIdempotency.lean
     ↓
PROVEN
```

This could become one of the most important client-facing capabilities.

---

# 88. Requirement Traceability Data Model

Each invariant should include:

```text
id
name
description
businessOwner
sourceLocations
formalSpecification
dependencies
assumptions
proofFile
status
lastVerifiedRevision
```

This turns formal verification from a collection of proofs into an engineering assurance system.

---

# 89. Client-Facing Evidence

A mature engagement should produce an evidence package containing:

```text
source revision
formal specification
generated model
proof files
proof build logs
tool versions
configuration
contract definitions
assumptions
exclusions
verification status
```

The goal is reproducibility and traceability rather than marketing claims.

---

# 90. Risk Register

## R1 — Semantic mismatch

### Risk

The generated formal model may not faithfully reflect actual Effect runtime semantics.

### Severity

Critical.

### Mitigation

* explicit semantics;
* restricted subset;
* differential testing;
* source mapping;
* formal correspondence work;
* transparent trust model.

---

## R2 — Scope explosion

### Risk

Trying to support all Effect features causes the project to become a multi-year compiler/formalization effort before delivering business value.

### Mitigation

Start sequentially and restrict scope.

---

## R3 — Proof maintenance becomes expensive

### Risk

Developers may spend more time maintaining proofs than receiving value from them.

### Mitigation

Measure proof maintenance from the beginning.

---

## R4 — Weak developer adoption

### Risk

Developers avoid the system because Lean is perceived as inaccessible.

### Mitigation

* source-level diagnostics;
* automated tactics;
* Effect-native specifications;
* VS Code support;
* examples;
* training.

---

## R5 — False assurance

### Risk

Stakeholders interpret “verified” as “the entire application is correct.”

### Mitigation

Every report must state:

```text
verified property
model
assumptions
external contracts
excluded behavior
```

---

## R6 — Effect API evolution

### Risk

Changes in Effect APIs break the extractor.

### Mitigation

Version-specific adapters and a stable IR.

---

## R7 — CI performance

### Risk

Proof checking slows development.

### Mitigation

* incremental builds;
* caching;
* modular proofs;
* parallel CI;
* proof-size monitoring.

---

## R8 — Weak commercial demand

### Risk

The technology works but clients do not value the additional assurance enough to purchase it.

### Mitigation

Make commercial validation an explicit pilot KPI.

---

# 91. Feasibility Acceptance Criteria

The feasibility phase succeeds when the prototype can demonstrate:

### Technical

```text
1. Parse representative TypeScript projects.
2. Detect supported Effect constructs.
3. Generate deterministic IR.
4. Generate valid Lean.
5. Compile generated Lean.
6. Prove at least one meaningful business invariant.
7. Produce source-to-proof traceability.
8. Reject unsupported semantics explicitly.
```

### Engineering

```text
9. Generated code is separable from proof code.
10. A proof survives at least one controlled refactor.
11. Build process is reproducible.
```

### Business

```text
12. Cost of formalizing an invariant can be measured.
13. At least one use case has a credible business risk justification.
14. A client stakeholder recognizes tangible assurance value.
```

---

# 92. MVP Acceptance Criteria

MVP should satisfy:

```text
≥90% extraction success for the explicitly supported subset
≥90% proof completion for selected pilot invariants
deterministic generated output
source-level diagnostic mapping
CI integration
version-pinned Lean build
external contract support
verification report generation
golden test suite
negative test suite
documented limitations
```

These are proposed product acceptance thresholds, not external industry benchmarks.

---

# 93. Production Pilot Acceptance Criteria

Production pilot should demonstrate all of the following:

```text
1. At least one real critical business workflow verified.
2. Critical invariants identified independently of the tool team where possible.
3. Formal specifications traceable to business requirements.
4. Proof results reproducible in CI.
5. Proof maintenance effort measured over multiple changes.
6. CI impact measured.
7. DORA guardrails measured.
8. Verification cost measured.
9. At least one meaningful invariant demonstrated to be stronger than ordinary example testing.
10. Client stakeholders understand the scope and assumptions.
11. Commercial willingness to pay is tested.
12. Productization decision is supported by collected data.
```

---

# 94. Business KPIs for the Pilot

The pilot should measure:

| KPI                             | Baseline          | Target / Question                             |
| ------------------------------- | ----------------- | --------------------------------------------- |
| Critical invariant coverage     | measured at start | ≥80% selected scope                           |
| Proof coverage                  | measured at start | ≥90% selected scope                           |
| Extraction success              | measured weekly   | ≥90% supported subset                         |
| Median proof effort             | baseline          | establish actual cost                         |
| Median proof-maintenance effort | baseline          | establish actual cost                         |
| Verification CI time            | baseline          | agreed engineering threshold                  |
| Change lead time                | baseline          | no material unacceptable regression           |
| Change fail rate                | baseline          | monitor for regression                        |
| Deployment rework               | baseline          | monitor for regression                        |
| Critical defects found          | baseline          | track attributable discoveries                |
| Cost / verified invariant       | baseline          | establish commercial unit economics           |
| Client value perception         | baseline          | explicit stakeholder assessment               |
| Willingness to pay              | baseline          | validated through pilot/commercial discussion |

---

# 95. What Would Make the Product a Failure?

The project should be considered unsuccessful if evidence shows that:

```text
formalization cost consistently exceeds plausible benefit
```

or:

```text
proofs are too brittle to maintain
```

or:

```text
semantic correspondence cannot be trusted enough for the intended claims
```

or:

```text
verification creates unacceptable developer/CI friction
```

or:

```text
clients do not consider the assurance valuable
```

or:

```text
the useful subset is too small to cover realistic critical workflows.
```

This section is important because a credible PRD needs explicit failure criteria, not only success criteria.

---

# 96. What Would Make the Product a Strong Success?

Evidence supporting further investment would include:

```text
1. Real critical workflows can be extracted.
2. High-value invariants can be proved.
3. Developers can understand failures.
4. Proof maintenance is manageable.
5. CI overhead remains bounded.
6. Formal proofs catch meaningful regressions.
7. Specifications improve requirement clarity.
8. Clients understand the assurance value.
9. Cost per invariant decreases with reuse.
10. Reusable proof/domain libraries emerge.
```

---

# 97. Reuse Economics

One of the most important long-term economic hypotheses is:

```text
initial formalization cost is high
            ↓
proof/domain libraries accumulate
            ↓
future verification cost decreases
```

For example, proving a generic idempotency lemma once may enable many payment workflows to reuse it.

Therefore the project should track:

```text
new proof cost
reused theorem count
reuse percentage
proof library growth
```

---

# 98. Long-Term Platform Vision

Effect Lean can eventually become more than a compiler.

Potential platform:

```text
Effect Application
      │
      ├── Runtime
      │
      ├── Testing
      │
      ├── Observability
      │
      └── Formal Assurance
               │
               ├── Specifications
               ├── Proofs
               ├── Contracts
               └── Verification Reports
```

The final product could become an assurance layer for Effect-based systems.

---

# 99. Strategic Differentiation

The differentiation is not simply:

```text
Lean + TypeScript
```

because this can be framed as a generic language-integration problem.

The stronger proposition is:

```text
Effect-native formal verification
```

with first-class understanding of:

* typed failures;
* contextual dependencies;
* layers;
* workflows;
* resources;
* Effect-specific control flow;
* Effect Schema;
* domain invariants.

This creates a more coherent product boundary.

---

# 100. Why a Dedicated Tool Is Preferable to Generic Lean

A generic Lean workflow requires developers to manually construct a mathematical model of the application.

Effect Lean should automate much of the mechanical translation.

The difference is:

```text
Generic Lean

TypeScript
   ↓
human manually models system
   ↓
Lean
```

versus:

```text
Effect Lean

TypeScript + Effect
       ↓
automatic extraction
       ↓
Effect IR
       ↓
Lean
```

The product value therefore comes largely from reducing the distance between production code and formal model.

---

# 101. Why an IR Is Mandatory

A direct:

```text
TypeScript → Lean
```

compiler path would tightly couple:

* TypeScript AST changes;
* Effect API changes;
* semantic decisions;
* Lean code generation.

An explicit IR separates these concerns.

The architecture becomes:

```text
TypeScript frontend
        ↓
       IR
        ↓
Lean backend
```

This allows future backends or analyses without rebuilding the extractor.

It also follows the architectural pattern demonstrated by Aeneas/Charon. [E5]

---

# 102. Why the TypeScript Compiler Should Be the Frontend

Reimplementing TypeScript parsing and type analysis would create unnecessary technical debt.

The TypeScript compiler already exposes:

```text
Program
SourceFile
AST
Symbol
Type
TypeChecker
```

through its compiler APIs. [E4]

Therefore Effect Lean should treat the TypeScript compiler as the source-language frontend and concentrate engineering effort on:

```text
Effect recognition
semantic normalization
IR
Lean translation
proof integration
```

---

# 103. Effect API Recognition Strategy

The extractor should recognize APIs structurally, not by fragile textual patterns.

Bad:

```text
if sourceText.includes("Effect.gen")
```

Better:

```text
resolve symbol
→ identify declaration/module
→ classify API
→ lower to semantic IR
```

This reduces the chance that:

```ts
import { Effect } from "effect"
```

and:

```ts
const Effect = somethingElse
```

are confused.

---

# 104. IR Metadata

Every IR node should optionally retain:

```text
source file
source span
symbol identity
original TypeScript type
Effect operation
semantic category
```

Example:

```json
{
  "kind": "Bind",
  "source": {
    "file": "src/payment.ts",
    "start": 412,
    "end": 511
  },
  "effect": {
    "operation": "Effect.flatMap"
  }
}
```

This metadata enables high-quality diagnostics.

---

# 105. Determinism

The same input should produce the same logical IR and generated model.

Requirements:

```text
stable declaration ordering
stable generated identifiers
stable serialization
stable formatting
```

This is necessary for:

* Git review;
* CI caching;
* debugging;
* reproducibility.

---

# 106. Proof Artifact Versioning

Proof artifacts must be tied to:

```text
Effect Lean version
IR version
Lean version
Effect version
TypeScript version
```

A version mismatch should produce an explicit diagnostic.

---

# 107. Observability of the Verifier

The tool itself should expose metrics.

Example:

```text
files analyzed
files skipped
Effect operations recognized
unsupported operations
IR nodes generated
proof obligations generated
proof obligations proven
Lean compilation time
Lean proof-checking time
cache hit rate
```

This allows engineering management to monitor the tool independently of application KPIs.

---

# 108. Performance Dashboard

A future dashboard should show:

```text
Extraction time
Generation time
Proof time
Cache hit rate
Proof failures
Unsupported constructs
Proof churn
```

Trend analysis can answer:

> Is Effect Lean becoming more expensive as the application grows?

---

# 109. Proof Churn Metric

Define:

```text
proofs modified
----------------------
production changes
```

and:

```text
proof lines changed
-------------------
code lines changed
```

These metrics can identify excessive coupling between implementation details and proofs.

---

# 110. Requirement Churn Insight

An unexpected benefit of formalization may be identifying ambiguous business requirements.

For example:

```text
"payment cannot happen twice"
```

may be underspecified.

Does this mean:

```text
two gateway requests?
two successful charges?
two ledger entries?
two settlement events?
```

Writing the formal specification forces precision.

This is itself a potential product benefit:

> formalization can expose ambiguity before implementation.

This should be measured qualitatively and, where practical, quantitatively.

---

# 111. Governance

Each verified invariant should have:

```text
owner
business criticality
review date
assumptions
proof status
```

Proofs should not become forgotten technical artifacts.

A governance workflow might require review when:

```text
business requirement changes
external contract changes
Effect version changes
verification boundary changes
```

---

# 112. Change Management

A source change should trigger:

```text
impact analysis
```

Example:

```text
payment.ts modified
        ↓
affected IR nodes
        ↓
affected theorem dependencies
        ↓
proofs rechecked
```

The product should eventually show:

```text
12 proofs unaffected
2 regenerated
1 failed
```

---

# 113. Integration With Code Review

A pull request comment could report:

```text
Effect Lean Verification

Critical invariants:
  8 / 8 proven

Changed proof obligations:
  2

New critical obligations:
  1

Regressions:
  0
```

A failing PR could show:

```text
FAILED

PaymentIdempotency is no longer proven.

Source:
src/payment.ts:42

Reason:
The current implementation can perform gateway.charge
before verifying whether the payment already exists.
```

---

# 114. Developer Workflow

Preferred developer loop:

```text
edit code
  ↓
effect-lean check
  ↓
read source-level error
  ↓
edit code/spec
  ↓
check again
  ↓
commit
  ↓
CI
```

The system should not require developers to manually invoke a complex Lean toolchain for normal workflows.

---

# 115. Formal Proof Review

Proof review should distinguish:

```text
implementation change
```

from:

```text
specification change.
```

Changing a theorem to make it easier to prove is materially different from improving the implementation.

Therefore PR review should surface:

```text
Specification changed: YES/NO
Contract changed: YES/NO
Proof changed: YES/NO
Generated model changed: YES/NO
```

---

# 116. Specification Integrity

A dangerous workflow would be:

```text
implementation fails proof
        ↓
weaken specification
        ↓
proof succeeds
```

The tooling should therefore make specification changes visible in code review.

A future policy can require:

```text
critical specification change
→ explicit reviewer approval
```

---

# 117. Contract Integrity

External contracts must be versioned like code.

Example:

```text
PaymentGateway v1:
idempotency guaranteed

PaymentGateway v2:
idempotency only guaranteed for 24 hours
```

A proof dependent on v1 must not silently be considered valid under v2.

---

# 118. Formal Verification and Client Contracts

A client engagement should avoid language such as:

> "The application is formally verified."

Instead:

> "The specified properties X, Y and Z are machine-checked against the formal model generated from the defined application boundary, under the documented external contracts and assumptions."

This distinction is technically important and commercially defensible.

---

# 119. Product Documentation Language

Preferred:

```text
proved
verified
under specified assumptions
within supported subset
machine-checked
formal invariant
```

Avoid:

```text
bug-free
100% correct
guaranteed secure
formally verified entire system
```

unless a claim has a precise and defensible technical definition.

---

# 120. Evidence Limitations

The external evidence supports the **need and architectural direction**, but it does not establish the economic success of Effect Lean itself.

In particular:

* Aeneas demonstrates that an IR-based source-to-Lean workflow is technically viable for Rust, but does not prove the same architecture is optimal for Effect.
* TypeScript's Compiler API proves the availability of the parsing/type-analysis infrastructure, not that extraction from Effect will be easy.
* NIST and NASA support the general assurance role of formal methods, not a specific ROI for Effect Lean.
* The professional survey demonstrates adoption challenges, not a guaranteed market demand.
* DORA provides delivery metrics, not evidence that formal verification improves those metrics.

Therefore the central commercial and technical question remains empirical:

> **Can Effect Lean provide sufficiently strong assurance on realistic Effect code at a cost clients and engineering teams consider acceptable?**

The pilot is designed to answer exactly that question.

---

# 121. Recommended Product Decision

The recommended decision is not:

```text
build a full formal verification platform immediately.
```

The recommended decision is:

```text
fund a time-boxed feasibility and pilot program.
```

The investment should be explicitly conditional on measurable evidence.

The progression should be:

```text
Prototype
   ↓
Measure
   ↓
Pilot
   ↓
Validate economics
   ↓
Productize
```

not:

```text
Prototype
   ↓
Assume value
   ↓
Build large platform
```

---

# 122. Final Product Definition

Effect Lean is a proposed formal-verification toolchain for Effect applications that:

```text
1. Reads supported TypeScript/Effect applications.
2. Uses the TypeScript compiler's semantic information.
3. Extracts relevant program structure.
4. Lowers it into a versioned Effect IR.
5. Translates the IR into Lean.
6. Generates formal proof obligations.
7. Allows engineers to define business invariants.
8. Models external services through explicit contracts.
9. Checks proofs through Lean.
10. Reports proof status and assumptions.
11. Runs in CI as a regression gate.
12. Produces reproducible verification evidence.
```

Its central business objective is:

> **Reduce uncertainty around high-cost software failures by making selected critical business invariants mechanically provable within the Effect development ecosystem.**

---

# 123. Executive Product Summary

The business case for Effect Lean rests on five propositions.

### First

Effect already expresses application semantics in a structured model involving typed success, typed failure and requirements, giving a stronger extraction target than unrestricted JavaScript. [E1]

### Second

The TypeScript compiler already provides the AST and semantic/type information needed for a dedicated frontend. [E4]

### Third

Aeneas demonstrates the viability of an architecture in which source code is translated through an explicit IR into Lean rather than attempting direct arbitrary-source verification. [E5]

### Fourth

Formal-methods literature supports their use when the cost of certain failures justifies stronger assurance, while also warning that scalability, skills and cost are genuine barriers. [E7][E9]

### Fifth

The business value therefore depends on disciplined scope:

```text
critical system property
        ↓
formal specification
        ↓
supported program boundary
        ↓
machine-checked proof
        ↓
reproducible evidence
```

The project should be judged by:

```text
risk addressed
+
invariants proven
+
proof maintenance cost
+
delivery impact
+
client value
```

rather than by:

```text
lines of code verified
```

---

# 124. Proposed Initial Success Statement

After the pilot, the organization should be able to answer with actual measurements:

> “For this class of Effect applications, we can formally verify selected critical invariants with a measured engineering cost of X hours per invariant, a measured verification/CI overhead of Y, a proof-maintenance cost of Z, and documented business value against identified risks.”

That is the evidence required to justify moving Effect Lean from an experimental capability into a supported engineering product.

---

# 125. Evidence Register

**[E1] Effect — The Effect Type / Effect documentation**
Effect describes `Effect<Success, Error, Requirements>` and explains lazy effect descriptions, typed errors and requirements.
Source: Effect documentation.

**[E2] Effect — Services and Layers**
Effect documents `Context.Service`, `Context`, and `Layer` as mechanisms for representing and constructing dependencies.
Source: Effect documentation.

**[E3] Effect — Current repository/version information**
The current Effect repository identifies Effect v4 as a release candidate and documents current TypeScript/Node requirements.
Source: Effect GitHub repository.

**[E4] TypeScript Compiler API**
The TypeScript Compiler API documents `Program`, `SourceFile`, AST structures, symbols, types and `TypeChecker`.
Source: Microsoft TypeScript Compiler API documentation.

**[E5] Aeneas / Charon architecture**
Aeneas documentation describes the Rust → LLBC → Lean workflow and the use of Charon to produce LLBC before Aeneas translation.
Source: Aeneas documentation and repository.

**[E6] Lean 4 theorem proving**
The official Lean theorem-proving documentation covers propositions, proofs, inductive types, recursion, structures, type classes and tactics.
Source: Lean documentation.

**[E7] NIST — Cost Effective Uses of Formal Methods in Verification and Validation**
NIST notes the potential for significant verification improvements and the high cost/selective use of formal methods.
Source: NIST.

**[E8] NASA — Software IV&V / Software Assurance**
NASA describes rigorous verification and validation as part of software assurance and identifies benefits such as earlier discovery of high-risk errors and reduced rework.
Source: NASA.

**[E9] Formal methods professional survey**
A survey of 216 mission-critical software professionals/researchers reports increased intent to use formal methods and highlights scalability, skills and education as major challenges.
Source: Empirical Software Engineering / Springer.

**[E10] Effect Schema**
Effect Schema supports typed schemas, decoding/encoding, validation, arbitraries and additional schema-derived representations.
Source: Effect documentation.

**[E11] NIST — Formal Methods and Testing**
NIST explicitly discusses the complementary use of formal methods and testing and cautions about assumptions in formal specifications and mappings to implemented code.
Source: NIST.

**[E12] Effect Error Model**
Effect distinguishes expected typed failures from unexpected defects.
Source: Effect documentation.

**[E13] Effect Fibers**
Effect documents fibers as runtime representations of executing effects and distinguishes them from lazy immutable effect descriptions.
Source: Effect documentation.

**[E14] DORA Metrics**
DORA currently defines five software-delivery metrics covering change lead time, deployment frequency, failed deployment recovery time, change fail rate and deployment rework rate.
Source: DORA.

