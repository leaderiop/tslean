# Effect Lean Council — Artifact 07: The Service-Port Dialect (the R-Channel)

> **Document ID:** EL-COUNCIL-07-SVC · **Version:** 0.1-draft · **Date:** 2026-09-24 · **Status:** Draft — design discussion record; decisions SVC-D1…D7 await the fixture census and ADR promotion before implementation.
> **Scope:** How Effect's requirements channel (Context.Tag services, provide) enters ELIR v1 and the generated Lean model, such that proofs of business invariants are **parameterized over port contracts** — program logic proven once, handler behavior assumed by named contract, per PRD §26's split and §27's "the proof is only as strong as the external contract."
> **Method:** Eight read-only panels, 17 council personas, each grounded in their roster file plus the live repo (`src/elir.ts`, `src/emitLean.ts`, `src/extract.ts`, PRD §22–27). Positions summarized faithfully; disagreements tabulated; the chair's synthesis in §5.

## Contributors

| Panel | Personas | Seated verdict |
|---|---|---|
| Algebraic effects & handlers | @.agents/010-matija-pretnar.md, @.agents/011-sam-lindley.md, @.agents/012-ohad-kammar.md | GetService alone is not the operation — `db.findUser(id)` is the algebraic operation `findUser`; operations must be named or contracts can never attach to them. Scoped/higher-order handlers are semantically unsettled (Hank) — first-order boundary for v0. |
| Extensible effects | @.agents/015-daan-leijen.md, @.agents/016-oleg-kiselyov.md | Koka's evidence-passing: requirements lower to first-order parameters, keeping `evalNode.induct` and decidability untouched. Free structures pay off only with multiple runtime interpreters — which the formal model explicitly is not (§25). |
| Graded / row-polymorphic | @.agents/013-danel-ahman.md, @.agents/014-daniel-hillerstrom.md | Requirements belong to the computation's signature, not a global world-record; closed per-module `Ports` is exactly what row quantification later abstracts — migration is mechanical, proofs unchanged. |
| Effect runtime ground truth | @.agents/080-michael-arnaldi.md, @.agents/081-tim-smart.md | A Tag is a typed reference; `yield*` is the only read path; Layer graphs are construction-time DAGs orthogonal to the per-call requirement channel — modeling them buys no invariant proofs. Stub bodies must live in the existing pure dialect or they are fixture bugs. |
| Semantic anchor | @.agents/002-william-howard.md, @.agents/006-eugenio-moggi.md, @.agents/009-philip-wadler.md | **ELIR already is the free structure.** Re-reifying in Lean duplicates the program and adds a second bridge to the trust chain (§28). Under the direct encoding the emitted def IS the verified artifact (Howard); Wadler's parametricity yields handler-independence for free. |
| Specification & contracts | @.agents/054-c-a-r-hoare.md, @.agents/059-k-rustan-m-leino.md, @.agents/062-aleksandar-nanevski.md | The port contract is a spec module; a program proof never unfolds the handler, only the contract. Leino/Boogie lesson: an unsatisfiable spec proves anything — spec well-formedness is itself an obligation. The hypothesis list IS the reliance footprint (P4). |
| Verified-compiler precedents | @.agents/046-son-ho.md, @.agents/048-andrea-lattuada.md, @.agents/051-vytautas-astrauskas.md | Charon translates Rust trait bounds to dictionary **structures, never classes**; Verus verifies generic fns against the trait's `ensures` only, instantiation discharges separately. Kernel-checkability demand: zero typeclass-resolution steps in obligation proofs. |
| Cross-repo evidence | @.agents/040-gerwin-klein.md (refinement seam; evidence from `../qadi` port-calls + `../hex-di` effect-contracts) | qadi BEH-QD-227/229: a port call is named and structured; **an unwired port names its absence** — never a blank "missing dependency". hex-di `EffectContract<In,Out,Err>`: the declared error channel is part of the contract triple. Klein: program proof over the port abstraction; handler refinement is a separate, later lemma. |

## 1. The design question

ELIR v0 carries the E-channel (`fail` → `Except.error`) and excludes the R-channel: `src/elir.ts` — "suspension, services, and fibers are v1". The PRD already commits to shapes: §22 names `GetService`/`Provide` IR nodes; §23 sketches `Bind(GetService(Database), λ db => Call(db, "findUser", id) …)`; §24 lists `Service`/`Effect` types; §25 fixes the formal model `Effect (R E A) where run : R → Result E A` (sequential deterministic subset, documented as model-not-runtime); §26 sketches the `Env` record and demands the program-logic / assumed-behavior split; §27 sketches a `class PaymentGateway` with contract clauses and requires reports to show contract dependencies.

The council was asked to settle six questions (D1 IR surface, D2 Lean encoding, D3 contract placement, D4 unwired ports, D5 v0 scope, D6 differential discipline) and to resolve the PRD's internal tension: §26's Env-record vs §27's typeclass are two different encodings, and the repo's postures (one Lean rendering per node — MOD-EL-001; kernel-audited axioms; P4 exposed assumptions) constrain the choice harder than the PRD's sketches anticipated.

**Ground truth that constrains everything:** `src/extract.ts` (E021) refuses member calls — `db.findUser(id)` is not extractable today; the callee must be a bare identifier. *Some* node or call-machinery change is unavoidable; the question is which.

## 2. Panel positions (condensed)

**AlgEff (Pretnar/Lindley/Kammar).** D1: add `op {svc, op, args, ret}` + `provide` + `{k:"svc"}` type; methods MUST lift to named ops or proofs never see them. D2: op-inductive *shape* with handler-record interpretation — reject plain Env-record (field projection has no laws), reject typeclass (implicit, instance diamonds), reject full free-monad API (pay one interpretation, not two). D3: contract predicate `def GatewayContract (h : GatewayHandler) : Prop`; theorems `∀ h (hc : GatewayContract h)` — parametric by binder structure. D5 boundary: acquire/release and Layer memoization out (scoped higher-order handlers unsettled); rows out until multi-port extraction exists. Open: port-local error channel; provide shadowing; contract authorship.

**ExtEff (Leijen/Kiselyov).** D1: only `getService` + `provide`; port ops stay plain calls on the bound service value. D2: per-port structure parameters (Koka ICFP'17 evidence-passing — production-validated path); reject global Env (proves nothing about dependence locality), reification (round-trip tax on every theorem), rows (duplicated info — the nodes already carry it). D4: unwired = dangling parameter + located diagnostic; typed into the signature. D5 rule: *a feature enters only when its absence makes a business invariant unprovable; none of these do.*

**Graded (Ahman/Hillerström).** D1: two nodes + a static requirement annotation in fn metadata (`requires: [{tag, typeRef, contracts}]` — the coeffect grading). D2: per-function closed `Ports` structure; `Effect Ports E A := Ports → Result E A` — §25 *literally*. D3: contract lemmas as section hypotheses; handler-satisfies-contract proven once per concrete handler. D4: the requirement list IS the signature; absence is a metadata fact — located diagnostics without a Lean roundtrip. D5: rows are the mechanical v1 abstraction of the closed structures. Open: shared `Ports` across overlapping requirement sets; per-method vs per-port contracts.

**EffectRt (Arnaldi/Smart).** D1: `getService {service}` + `provide`; **`svcCall` needed only because v0 `call` refuses member callees**; the service is a `Context.GenericTag` declaration marker — the iface already names the ops, no new type kind. D2: per-service handler record parameter (`DatabaseOps (m) where findUser : UserId → m (Option User)`); §27's class is the contract home, §26's Env is its implementation; global Env conflates services with caller environment. D4: **no axiom per unwired port** (axioms stay the recorded three) — absence is a check-time missing-argument error with span, plus the report row. D5: Layer graphs/memoization are Smart's construction-time turf — out; scoped release would invalidate the "handler is total for the fn's duration" reading contracts rely on — out. D6: stub extracted through the same pipeline into `stubDb : DatabaseOps (Except E ·)`; oracle = TS-stub outcome vs `program stubDb args`.

**Semantics (Howard/Moggi/Wadler).** D2: direct-value only — **reification is already done; ELIR is the free structure**; under direct encoding the emitted def is the verified artifact, under reified it is an interpreter of a copy (two encodings, one more §28 bridge, a `bind`-unfolding tax on every proof). Parametricity over `ports : Ports` gives Wadler's free-theorem handler-independence without reification. Reify only when syntactic program properties (statically counting port calls) are needed — v1 territory. D4: a distinguished `unwired` constant in Lean is tolerable; extraction-side naming is mandatory. Open: provide shadowing; where contract hypotheses live; whether §27's idempotence clause (repeated calls) is expressible without reification — yes, as a relation over successive `portCall` results in the direct model.

**Contracts (Hoare/Leino/Nanevski).** D1: `getService` + `portCall`; **provide is NOT a node — wiring is a module-level record** (`wiring: [{svc, impl}]`). D2: Env-record parameter, generalized opaque. D3: contracts in a hand-authored spec module per port (`proof/Spec/<Port>.lean`); program proof unfolds ONLY the contract module, never the handler; spec well-formedness is an obligation (unsatisfiable spec proves anything); the single contract hypothesis is the entire reliance footprint. Relational clauses (§27 counted-once) expressed with ghost history in the spec module (`chargedOnce log p`), consumed as an axiom-style hypothesis. D6: **the contract, not either implementation, arbitrates** — stub and Lean instantiation both reference contract clause ids; divergence fails reporting the clause id.

**IRPrec (Son Ho/Lattuada/Astrauskas).** D2: dictionary-passing **structures, never classes** — the exact move Charon makes for Rust trait bounds; obligation proofs then check by kernel alone with zero instance search, preserving the axiom-audit posture. Verus: generic fn verified against trait `ensures` only; impl discharge is a separate instantiating lemma that can never invalidate the generic proof. Prusti: every assumed behavior gets a NAMED model function. D4: never a default/no-op handler — "a default makes 'nothing asked' look like 'asked and answered'". D6: `stubDatabase` emitted as an example instantiation used by smoke theorems only, never by obligation theorems. Boundary rationale (Astrauskas): one trusted encoding — every feature that changes obligation generation multiplies the trusted surface.

**CrossRepo (Klein + qadi/hex-di evidence).** D1: ServiceId must be a named, closed identifier — qadi's five-member `PortCall` union (BEH-QD-227): a port call is named and structured; each call names its port the way `qadi.attribute` names its span. No port-call *observation* node — observability is handler-side (qadi: "the span already exists; keeping the object is the whole of it"). D2: reject typeclass with the qadi shadowing incident as evidence — a devtools panel shadowing a `Context.Reference` silently turned an application's tracing off: **implicit wiring hides absence**. D3: hex-di `EffectContract<In,Out,Err>` transposed: input, output, and declared errors are part of the port's signature, checked against the same fixture stub on both sides. D4: `error[EL1201 unwired-port]: 'PaymentGateway.charge' at main.elir:14:5 has no provide; expected contract ChargeContract` — port, node, contract, all named. Klein's refinement split: Level 1 program proof over `Ports` + contracts; Level 2 a `RealPorts.refines : RealContract → PortContract` transfer lemma, per-handler, later.

## 3. Disagreements

| Question | Majority | Dissent | Chair's ruling |
|---|---|---|---|
| D1: dedicated port-call node? | Yes (AlgEff, Semantics, Contracts, IRPrec; EffectRt as `svcCall`) — contracts and diagnostics need the semantic event | No (ExtEff, Graded, CrossRepo): plain calls on the bound value; ExtEff: node would duplicate info | **Node.** E021 makes a change mandatory anyway; a named node is the one-rendering-safe way to make the port call a first-class event (qadi BEH-QD-227) and gives contracts/diagnostics an anchor. |
| D1: `provide` as node vs module wiring | Node with scoped body (AlgEff, ExtEff, Graded, Semantics, EffectRt-flat-only) | Module wiring record, not a term (Contracts); parse-and-reject unless whole-program (IRPrec) | **Module wiring field in v0.** No fixture uses scoped provide; v0 posture is "exactly what the corpus uses plus nothing". Scoped provide is the v1 node — its shadowing semantics (Semantics OQ) must be pinned by a golden fixture first. |
| D2: per-port parameters vs bundled `Ports` record | Bundled module record (Graded, Contracts, Semantics, CrossRepo; §25/§26 literal) | Per-port parameters only (ExtEff, EffectRt, IRPrec) — Env proves nothing about dependence locality | **Fusion:** per-service op-*structures* as field types, one module-level `Ports` record as the R of `Effect R E A := R → Result E A`. §25/§26 stay literal; per-port structure keeps named ops; dependence locality is a report projection (Graded's metadata), not a soundness need; Graded's own migration argument makes rows the mechanical v1 refinement. |
| D4: unwired port in the model | Typed hole / `Port.Unwired` inhabitant so the model still evaluates (Contracts, Semantics, IRPrec-Option variant) | Absence is extraction-time only; the model has no Unwired (ExtEff, Graded, EffectRt-missing-argument) | **Extraction-time only.** No ghost constructor in the value model, no default handler (IRPrec's reject), no axiom (EffectRt's constraint). An unwired port means no stub exists, so there is nothing to differentially evaluate — the located diagnostic naming port+site+expected contract IS the deliverable (qadi BEH-QD-229). |

Unanimous (no dissent, therefore decisions without a table row): structure-of-handlers over typeclasses; direct-value over reification; contracts hand-authored in the proof layer over emitted specs; Layer/memoization/scoped-resources/fibers/rows/handler-machinery out of v0.

## 4. Convergences (with deciding evidence)

**C1 — Never `class` (§27's sketch is overruled as literal encoding).** Typeclass resolution makes reliance implicit: instance search is a simp/TC step, not a kernel term — breaking the disposable-generated-Lean and axiom-audit postures (IRPrec); it hides which handler a proof consumed, defeating §27's own reporting requirement (Semantics, Graded); and the qadi shadowing incident shows implicit wiring *hides absence* (CrossRepo). §27's *contract text* is adopted verbatim; its `class` keyword is not. `structure` fields with `Prop`-typed contract hypotheses keep everything kernel-checkable.

**C2 — Never reify (§25 stays direct-value).** ELIR already is the free structure; a Lean `Prog` inductive + `interp` duplicates the program, adds an interpreter-soundness bridge to the §28 trust chain, taxes every obligation with `bind`-unfolding, and buys nothing for a sequential-deterministic verifier (Semantics, ExtEff, IRPrec, EffectRt, independently). The Howard criterion: under the direct encoding the emitted definition IS the verified artifact.

**C3 — Parametricity by binder structure.** Program theorems quantify over `ports : Ports` plus named contract hypotheses; no concrete handler can appear without failing to generalize (every panel). Modularity is then structural, checkable by reading the binder list — which the report prints as the reliance footprint (§27, P4). Handler-satisfies-contract is a separate per-handler lemma that can never invalidate the generic proof (Verus discipline).

**C4 — The boundary follows the settled theory.** Scoped resources need higher-order handler semantics still contested in the literature (Kammar/Hank); Layer memoization is construction-time scheduling orthogonal to per-call requirements (Smart); rows are the eventual abstraction of the closed record with mechanical migration (Hillerström); fibers are out of the model's reach entirely (§25). Nothing deferred makes any current business invariant unprovable (ExtEff's entry rule).

## 5. The dialect — decisions

| ID | Decision | Rationale / anchor |
|---|---|---|
| SVC-D1 | ELIR v1 adds: `ElirType.service {name}` (tag reference); `getService {service}` expr; `portCall {recv, op, args, ret}` expr; module-level `wiring: Array<{service, impl}>`. Service op names come from the existing iface declaration; the tag is recognized at the `Context.GenericTag<Iface>()` declaration site. | §22/§23/§24; E021 forces a call-surface change; named semantic event per qadi BEH-QD-227. |
| SVC-D2 | Scoped `provide` is **not** in v0: wiring is module-level; a scoped provide is a located diagnostic (`provide-scoping-unsupported`, names the span). | Corpus uses none; Contracts/IRPrec/EffectRt concur; shadowing semantics need a pinned golden fixture first. |
| SVC-D3 | Lean emission: per-service `structure <Svc> where <op> : τ → … → Except E ρ`; per-module `structure Ports where <svc> : <Svc> …`; every extracted fn takes `(ports : Ports)`; `getService` lowers to field projection, `portCall` to `ports.<svc>.<op> args`. One rendering per node, prelude-only, no classes/instances. | §25/§26 literal; Charon dictionary-passing; zero TC search in obligations (kernel-audit preserved). |
| SVC-D4 | Contracts: hand-authored `proof/Spec/<Svc>.lean` — per-op pre/post hypotheses and relational clauses (ghost history allowed in the spec module); program obligations consume ONLY these hypotheses; the emitter emits shapes, never specs (P4). The report lists each theorem's consumed contract hypotheses (the reliance footprint) and well-formedness/non-vacuity of specs is a registered follow-up obligation. | §27 contract text + reporting; Leino's unsatisfiable-spec lesson; proof-layer authorship per AlgEff OQ ruling. |
| SVC-D5 | Unwired port = extraction-time located diagnostic naming service, op, source span, and expected contract; no model-level inhabitant, no default handler, no axiom. The `Ports` field is a plain required field — absence is unrepresentable in the model by construction. | qadi BEH-QD-229; IRPrec's default-handler reject; EffectRt's axiom-budget constraint; Contracts' diagnostic shape (EL1201-style). |
| SVC-D6 | Out of dialect v0 (each = located diagnostic, not silent): Layer graphs/memoization, scoped provide, acquire/release & Scope, fiber concurrency/interruption, effect rows & row inference, deep handlers/forwarding/mask/transform, port-op effect polymorphism (op errors are values of the program's E-channel). | §25 sequential-deterministic; C4; Smart's Layer turf; Hank unsettled. |
| SVC-D7 | Differential discipline: fixture stubs are deterministic pure-dialect handlers, extracted by the existing pipeline into a concrete instantiation (`stub<Svc> : <Svc>`); smoke theorems assert `program stubPorts args = <TS-observed>`; stub outputs are asserted against the spec module's postcondition clauses; the contract module arbitrates divergence and names the clause. Stub and Lean instantiation come from the same source body — a stub the extractor refuses is a fixture bug. | EffectRt/IRPrec/CrossRepo/Contracts concur; oracle validates the program translation, obligations stay universal. |

**Port error channel (ruling on AlgEff OQ1):** v0 port ops return `Except E ρ` with the *program's* E — port failures are values of the existing error channel, mirroring hex-di's `EffectContract<In, Out, Err>` where the declared errors are part of the triple. Port-local error types are a v1 refinement once a fixture needs them.

## 6. The concrete shape

ELIR (elir/1, dialect svc-0):

```ts
type ElirType = … | { k: "service"; name: string }
type ElirExpr = …
  | { k: "getService"; service: string }                                   // yield* Database
  | { k: "portCall"; recv: ElirExpr; op: string; args: ElirExpr[]; ret: ElirType } // yield* db.findUser(id)
interface ElirModule { …; wiring: Array<{ service: string; impl: string }> }
```

Generated Lean (one rendering each; `E` = the module's error type):

```lean
structure Database (E : Type) where
  findUser : UserId → Except E User

structure Ports (E : Type) where
  database : Database E

-- getService  →  ports.database
-- portCall    →  ports.database.findUser id

def activateUser (ports : Ports String) (id : UserId) : Except String User := …
```

Obligation (hand-authored; consumes only the contract; parametric by binders):

```lean
-- proof/Spec/Database.lean  (hand-authored contract module)
def Database.Spec (db : Database String) : Prop :=
  ∀ id u, db.findUser id = Except.ok u → u.id = id

-- proof/Proof/ActivateUser.lean
theorem activateUser_activates_known
    (ports : Ports String) (hdb : Database.Spec ports.database) (id : UserId)
    (hok : activateUser ports id = Except.ok u) :
    u.active = true := by
  -- uses only hdb; handler swap never invalidates this proof
```

Relational contract (§27 counted-once, ghost history in the spec module):

```lean
def chargedOnce (log : List (PaymentId × Amount)) (p : PaymentId) : Nat :=
  log.countP (fun q => q.1 = p)
-- hypothesis: charge's ok-results, appended to the log, raise chargedOnce 0 → 1
```

## 7. Extraction contract

Recognized in v0: `const X = Context.GenericTag<Iface>()` declaration (tag site); `yield* X` in binding position (`getService`); `yield* x.method(args)` where `x` is a getService-bound identifier (`portCall`); module-level `Effect.provide` at the entry-point boundary (lowers to the `wiring` record). Refused with located diagnostics: scoped provides, Layer construction, `Context.Reference` defaults, memoized/context-cached reads, member calls on non-service values (existing E021 unchanged). The requirement list per function is derivable from its body's `getService`/`portCall` nodes and emitted as fn metadata (`requires`) — Graded's annotation — for diagnostics and report projections; it is not part of the Lean signature (SVC-D3's single `Ports` parameter).

## 8. Traceability

| Anchor | Use |
|---|---|
| PRD §22, §23 | Node surface (GetService/Provide; the `Call(db, "findUser", id)` precedent → `portCall`) |
| PRD §24 | `Service` type category → `ElirType.service` |
| PRD §25 | `Effect R E A := R → Result E A` — the direct-value model, kept literally |
| PRD §26 | `Env`/`Ports` record; the program-logic vs assumed-behavior split = the `ports` / `h*` binder split |
| PRD §27 | Contract text verbatim; class-sketch overruled by C1; contract-dependency reporting = SVC-D4 |
| PRD P4, §28, §48 | Reliance footprint; one fewer bridge; fail-closed diagnostics |
| qadi BEH-QD-227/229, ADR-QD-040 | Named port calls; absence naming; unwired-port diagnostic shape |
| hex-di effect-contract.md | `<In, Out, Err>` contract triple incl. declared errors |
| ARC-02 (EL-COUNCIL-02) | ARC-C4.DS data structures (Result/Env/contract typeclasses) — this artifact refines the typeclass item to structures per C1 |

## 9. Follow-up register (to ADRs, in order)

1. **ADR: fixture census for scoped provide** — no corpus use today; pin shadowing semantics on a golden fixture before SVC-D2 lifts. (Semantics/AlgEff OQ)
2. **ADR: spec non-vacuity** — a check that contract hypotheses are satisfiable (Leino lesson); placement inside `effect-lean check` vs a separate spec gate. (Contracts OQ2)
3. **ADR: contract hypothesis bundling** — one `Spec` conjunction vs per-op hypotheses; determines report layout of the reliance footprint. (Contracts OQ1)
4. **ADR: ghost state discipline** — whether relational clauses (counted-once logs) stay spec-module-local or become a second spec parameter, ahead of the idempotent-payment port work. (Contracts OQ3)
5. **v1: rows** — abstract the closed `Ports` to requirement rows when multi-port heterogeneous providers appear; migration mechanical per Graded. (Graded OQ1)
6. **v1: reified dialect** — only when syntactic program properties (static port-call counting) become a requirement. (Semantics criterion)

*Draft status: this record's decisions are binding for design until the fixture census and ADR promotion say otherwise; nothing here is implemented in `src/` yet.*
