# 01 — IDEA

> **Document ID:** HARNESS-01 · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

## 1. Purpose and inputs

The IDEA stage converts a raw idea into a **spec-ready decision set**: a captured pitch, one business invariant sentence, the sketch of the state it touches, its non-goals and not-claims, a roadmap status, the Proposed ADRs for any design question that must be settled before code, and the GQM frame that will later say whether it worked. It produces **no normative statement** — an idea is intent, and intent has somewhere to live that is not the behavior specification (`../qadi/spec/process/requirement-id-scheme.md` §2). The stage ends when the idea can enter spec-writing ([Stage 02](../02-spec-writing/README.md)) without a single unanswered scoping or design question.

It is the first production stage of the pipeline in [Stage 00](../00-process-model/README.md) and the human entry point of the authoring workflow (EL-COUNCIL-07-SPECS §10: PRD use case → three-amigos ritual → IDs → drafting → gates).

**Evidence classes.** Every practice claim below carries one of four tags:

| Tag | Class | Source form |
|---|---|---|
| **E1** | Persona | `@.agents/NNN-slug.md` normative sections (why-this-engineer, references-for-effect-lean, study-first) |
| **E2** | Precedent | exact path under `../qadi/` or `../hex-di/` + what it shows (including failure archaeology) |
| **E3** | In-repo decision | `EL-COUNCIL-04-BDD` (BDD-*), artifact 05 (`KPI-*`), artifact 07 (`SPD-*`), artifact 06 (`GXP-*`) |
| **E4** | Requirement | `PRD §n` in BODY numbering (use cases §11–16, principles §17, scope §18, boundaries §55) |

**Inputs.**

| Input | Used for | Class |
|---|---|---|
| PRD §11–§16 use cases (§11.1 idempotent payment as worked shape) | anchor the idea to a business use case | E4 |
| PRD §7 goals G1–G6, §8 secondary goals | Vision Alignment section | E4 |
| PRD §9 non-goals, §18.1 MVP exclusions, §55 verification boundaries | non-goals and not-claims at birth | E4 |
| PRD §17 principles P1–P6, §42 policy tiers | invariant formalization target, criticality tier | E4 |
| EL-COUNCIL-04-BDD §1–2 (BDD-D1, BDD-D2, BDD-G1) | the discovery ritual and its output | E3 |
| EL-COUNCIL-07-SPECS §5 SPD-T5/T6, §9 G4, §12, §13 | idea file lifecycle, ADR seeding, completeness, GQM, NB pattern | E3 |
| Artifact 05 KPI catalog (KPI-01, KPI-06, KPI-21, …) | the metric leg of GQM | E3 |
| `../hex-di/spec/tooling/{playground,devtools}/IDEA.md` | the capture template | E2 |
| `../qadi/spec/{roadmap,models/00-adoption-matrix,process/requirement-id-scheme,README}.md`, `decisions/016` | scope discipline, planning/normative split, Proposed-ADR seeding, failure archaeology | E2 |
| Personas 058, 091, 094, 096, 097, 098 | state-space-first, SCR-formed statements, not-claims, GQM, risk economics, information hiding | E1 |

**What this stage is not** (the stage applies its own P9 habit to itself): an idea document is not evidence of a capability; a Proposed ADR is not evidence of behavior; the GQM block is not the measurement — it is the promise of one, discharged by [measurement](../10-cross-cutting/measurement.md).

## 2. Practices

### IDEA-P1: Capture the raw idea in the seven-heading IDEA.md before anything else

**Grounding.** Hex-di's component pipeline starts every capability at `IDEA.md` — the `../hex-di/spec/tooling/devtools/` directory shows the lifecycle concretely: `IDEA.md → README.md → 01-overview.md → … → 08-definition-of-done.md`, continuous section numbers after it. The devtools `IDEA.md` is the template of record: `## What`, `## Key Goals` (numbered 1–8), `## Vision Alignment`, `## Scope`, `## Architecture`, `## Dependencies`, `## Non-Goals (for v0.1.0)`. The playground `IDEA.md` shows the tolerated floor: a `## Raw Idea` pitch plus key context ("Should share significant infrastructure with HexDi Devtools…"), deliberately loose. Artifact 07 fixes the contract: the Idea row of SPD-T6 is "Raw pitch: What / Key Goals / Non-Goals / Dependencies. Deliberately informal; **no IDs yet**." (E2, E3)

**Mechanism.** One `IDEA.md` per component folder, headings fixed, content rules per heading:

| Heading | Rule | Devtools exemplar |
|---|---|---|
| What | one paragraph, no futures | "standalone web dashboard… `npx @hex-di/devtools` on `localhost:4200`… over WebSocket" |
| Key Goals | numbered, each falsifiable | 8 goals incl. "Multi-target inspection", "Compile-time typed LibraryInspector protocol" |
| Vision Alignment | names the PRD goal/phase it serves | "Follows VISION.md Phase 4: COMMUNICATION"; here: PRD §7 G-number + §11–16 use case |
| Scope | what gets built, concrete | "Standalone Vite + React web dashboard on its own port" |
| Architecture | sketch, packages/nodes | "Two packages: `@hex-di/devtools` … `@hex-di/devtools-client`" |
| Dependencies | split Existing / New | "Existing: InspectorAPI, UnifiedSnapshot… New: WebSocket transport layer" |
| Non-Goals | every row with a reason (IDEA-P4) | "Network/HTTP inspection (outside DI scope)" |

**Precedent.** The playground file proves the template degrades gracefully — an idea that shares a completed sibling spec can open with context instead of structure. What it may not skip is captured scope (P4) and the discovery sentence (P2).

Resulting file skeleton (order fixed; gate 1 checks it):

```markdown
# <Component> — IDEA
> Slug: <slug> · Tier: critical|important|advisory|experimental (PRD §42) · Entered: <date>
## What
## Key Goals
## Vision Alignment          <!-- PRD §7 G-number + §11–16 use case -->
## Scope
## Architecture              <!-- state sketch (P3) lives here for stateful ideas -->
## Dependencies              <!-- Existing / New -->
## Non-Goals                 <!-- reason + disposition per row (P4) -->
## Discovery                 <!-- invariant sentence + three role owners (P2) -->
## Not-Claims                <!-- NC rows with because (P9) -->
## GQM                       <!-- Goal / Question / Metric / Risk retired (P8) -->
## Roadmap                   <!-- exactly one state + why (P5) -->
```

The four stage-owned sections (Discovery, Not-Claims, GQM, Roadmap) are this harness's extension of the hex-di template: hex-di leaves those concerns to the surrounding system (its `IDEA.md` carries only the seven pitch headings), and this stage pulls them into the idea file because they are what makes an idea *spec-ready* rather than merely *captured*.

### IDEA-P2: Run the three-amigos discovery; the output is an invariant sentence, not a ticket

**Grounding.** BDD-D2 (EL-COUNCIL-04-BDD §1) fixes the ritual and its output row: at Discover, the **business owner states the invariant in money/business terms**, the **developer walks the code path and services**, the **FM engineer drafts `{P} op {Q}`** — output: an *invariant sentence*. A scenario is a Hoare triple in business clothing (Given = {P}, When = op, Then = {Q}); formulation is not translation loss. The PRD's own use cases show the sentence's shape in money terms: "the business process must not execute a successful gateway charge more than once" (PRD §11.1), and its formal target: `For every execution, count(successfulGatewayCharge(paymentId)) ≤ 1` (PRD §17 P1: formalize the business invariant, not merely the implementation). (E3, E4)

**Mechanism.** The session happens while the idea is still informal — before IDs, before spec drafts (EL-COUNCIL-07-SPECS §10 puts the ritual first). The sentence is recorded in `IDEA.md` under `## Discovery` with the three role names. SCR discipline applies from the first sentence: each statement is verifiable over **defined variables** — name them (payment ID, receipt, charge count) — never "reasonable" or "as appropriate" (@.agents/091-constance-heitmeyer.md: SCR models requirements formally, then mechanically checks properties against the model; the regulated-industry precedent for pinning business invariants before any generation). Business-language purity starts here: no Lean identifiers, no verifier vocabulary — the same rule BDD-G1 later enforces on feature files (E3).

**Precedent.** The failure when this layer is skipped is on record: qadi's `@qadi/http` package "entered the chain at the Decision link, so nothing normative sat between the ADR's prose and the code", and an unannotated — fail-open — endpoint shipped **with a test asserting it correct** (CCR-QD-058/059, `../qadi/spec/README.md` Document history). (E2)

The IDEA stage owns exactly one row of the ritual; the rest is handoff, and the handoff targets are named so nothing is re-discovered downstream:

| Ritual stage (BDD-D2) | Who | What happens | Owning stage |
|---|---|---|---|
| Discover | business owner / developer / FM engineer | invariant sentence in money terms; code walk; draft `{P} op {Q}` | **01 IDEA** |
| Formulate | same three | wording confirmed as the meaning; Gherkin + provisional Lean statement | 02 spec-writing + 04 behavior-testing |
| Automate | developer / FM engineer | step-map entries; spec + per-edge obligations | 04 behavior-testing |
| Verify | all three read verdicts | evidence records; UNPROVEN re-enters as a business question | 03 spec-validation → back to 01 |

An UNPROVEN verdict or a failed inspection re-enters **here**, as a business question — change the code or change the spec — never as a silent proof patch (BDD-G2 posture, EL-COUNCIL-04-BDD §2).

### IDEA-P3: For stateful ideas, sketch the state space and invariant before any behavior

**Grounding.** Lamport's discipline is the stage's rule for stateful ideas: specify the state space and the invariant first, then reason about behavior; computation is a sequence of states under an actions relation; safety claims reduce to predicates over states and actions (@.agents/058-leslie-lamport.md: *Specifying Systems*, *Computation and State Machines*, TLA+ 1994). Artifact 07 encodes the same ordering for behavior docs — "state-space and invariant before behavior (Lamport)" (SPD-T3) — so the IDEA stage must already carry the raw material. (E1, E3)

**Mechanism.** If the idea has state (orders, accounts, sessions, caches, history), `IDEA.md ## State sketch` lists: **state variables**, **the invariant(s)** over them, and the **action vocabulary** — one table, before any transition is described. The invariant is written as an every-execution claim (PRD §11.1's `∀ execution` shape), because that is what later decomposes into per-edge proof obligations. The sketch needs no tool support; it needs completeness of the *answer space*.

**Precedent.** Qadi's decision-history enabler shows what this buys at idea time: enumerating the port's possible answers exposed that "no boolean default can fail closed under a negative policy" — `hasActed` and `hasNotActed` cannot share a boolean default — so the port was designed **three-valued** (`"Acted" | "NotActed" | "Unknown"`), and the corollary rule "hasNotActed(e) is not not(hasActed(e))" fell out before any code existed (`../qadi/spec/models/00-adoption-matrix.md` §E5; ADR-QD-020: "History is a three-valued port — a boolean cannot fail closed under negation"). (E2)

### IDEA-P4: Write non-goals with reasons; promote capability-level exclusions to a scope-boundary ADR

**Grounding.** Every precedent model does this three times over: the devtools `IDEA.md` gives each non-goal a reason and a disposition — "Browser extension (future)", "Time-travel debugging (future — needs store action history)", "Performance profiling (future — needs deeper tracing)", "Network/HTTP inspection (outside DI scope)"; qadi's roadmap carries an `Explicitly not planned` **table with a Why column** (GxP → ADR-QD-016; authentication → "the caller supplies an authenticated subject"; predecessor-JSON compatibility → "a migration script is cheaper than a permanent compatibility layer"); and the PRD itself states non-goals as boundaries (PRD §9.1–9.5, §18.1 MVP exclusions). Artifact 06's ALCOA+ **Complete** attribute, restated for docs (SPD-G4), makes excluded content staying visible a compliance property: "roadmap 'Explicitly not planned' with reasons". (E2, E3, E4)

**Mechanism.** `## Non-Goals` is mandatory and every row carries `reason` + `disposition`:

| Disposition | Meaning | Lands as |
|---|---|---|
| Deferred (future) | wanted later; name what it needs | roadmap Planned/Under-consideration row |
| Excluded | outside this capability, permanently | roadmap Explicitly-not-planned row |
| Boundary decision | exclusion shapes other work or reverses an expectation | **scope-boundary ADR** (Proposed, P7) |

A boundary ADR follows the qadi shape exactly (`../qadi/spec/decisions/016-gxp-out-of-scope.md`): Context = the forces including the failure that motivates the exclusion; Decision = one sentence ("Regulated-environment support is out of scope."); Consequences = **Positive / Negative / Trade-off accepted** — qadi's trade-off sentence is the register's model: "shipping unassembled compliance primitives and qualification evidence that asserts more than it tests is worse than shipping neither." (E2)

### IDEA-P5: Give every idea a roadmap status the day it is decided — planned, under consideration, or explicitly not planned

**Grounding.** Qadi's roadmap keeps exactly three forward states and records why each exists. **Planned**: an Accepted-but-unfinished decision must appear here — ADR-QD-049 "appeared in no section of this roadmap between being accepted (CCR-QD-068) and CCR-QD-076, which is the failure mode this document exists to prevent: a decision taken, recorded as an ADR, and then in no list of what is left to do." **Under consideration**: the section is "retained rather than deleted, because 'undecided' is a real state and having nowhere to record it is how undecided things become accidentally decided" — and its exit rule is sharpness, not enthusiasm: "an item is ready when its objection is sharp enough to build against" (policy simplification left by being built *because of* its objection). **Explicitly not planned**: the P4 table. (E2: `../qadi/spec/roadmap.md` §Planned/§Under consideration/§Explicitly not planned)

**Mechanism.** Every IDEA.md closes with a roadmap row in exactly one state, written the same day the idea is decided or declined. An idea never sits in zero states; a Proposed ADR's idea always sits in Planned or Under consideration; a declined idea lands in Explicitly not planned with its Why. Consumed by [change control](../10-cross-cutting/change-control.md). (E2, E3)

### IDEA-P6: Keep planning un-normative — idea-stage files allocate no verification IDs

**Grounding.** Qadi separates planning from specification by identifier series, and says why in three places. The adoption matrix header: "This document is **not normative**… A model becomes normative only when it acquires a behaviour…, an invariant…, and a scenario"; its REQUIREMENT fence: "A model document MUST NOT allocate BEH-QD, INV-QD or REQ-QD identifiers… The predecessor's qualification evidence claimed properties no test exercised, and the identifier series is what keeps that claim honest here." The ID scheme §2: `MOD-QD-NNN` is "the one series that asserts no verified behaviour… so that intent has somewhere to live that is not the behaviour specification." The spec README: model docs carry MOD ids "precisely so that **describing a capability cannot be mistaken for having verified one**." Artifact 07 adopts the rule for our tree (SPD-I1 `MOD-EL` row; SPD-T6 Idea row "no IDs yet"). (E2, E3)

**Mechanism.** `IDEA.md` carries a slug, never an ID. IDs (URS/BEH/INV/ADR/REQ-EL) are allocated in Stage 02 when the statement can carry a verification claim. The planning/normative boundary is therefore mechanical: an idea file that cites a normative ID as if it described built behavior has crossed a line the tooling can detect (§3). The failure this prevents is not hypothetical — it is the predecessor's IQ/OQ/PQ package: "most of its operational qualification steps were `typeof x === 'function'` checks; one step labelled 'signature-related exports are accessible' tested three functions unrelated to signatures, and another was hardcoded to pass" (ADR-QD-016 Context). (E2)

### IDEA-P7: Seed design-setting decisions as Proposed ADRs before implementation starts

**Grounding.** Qadi's register documents the path explicitly: "ADR-QD-018 through ADR-QD-024 were each written *Proposed* first — recording a decision whose implementation had not landed — and moved to Accepted when the capability shipped with its behaviour, invariant and scenario… for ADR-QD-020 and ADR-QD-021 it was **mandatory**: the matrix required each of their design questions settled before any code… The status is what tells the two apart, and **nothing may cite a Proposed decision as evidence of behaviour**." CCR-QD-011 marks ADR-QD-018 as "first *Proposed* decision in the set". Artifact 07 gives the template and lifecycle (SPD-T5): title **is** the decision sentence; Proposed may not be cited as evidence; qualified statuses ("Accepted — implementation deferred") live in the Status line. (E2, E3)

**Mechanism.** When an idea cannot proceed without settling a question — state shape (P3), scope boundary (P4), failure semantics, ownership of a port — write the ADR **now**, as `Proposed`, with alternatives-considered (each with the reason it lost), and block implementation against it. Two corollaries: (a) an unsettled question is not a reason to skip the ADR and "decide in code"; (b) a Proposed ADR authorizes design and review only — no scenario, evidence record, or doc may cite it as behavior. Promotion to Accepted happens in later stages, on the three-part test: behavior + invariant + scenario landed. Qualified cases are stated, never implied. (E2, E3)

**Precedent for what settles first.** E1's question ("an action is a property of the request, not a permission segment — neither may be derived from the other, and an absent action is an error") was settled in the ADR before code; the build then still found the one non-obvious part (the evaluator's `referencesAction` check, INV-QD-011). Settling first does not mean foreseeing everything; it means the discovery lands in a framed decision, not a re-litigation (`../qadi/spec/models/00-adoption-matrix.md` §E1). (E2)

The mapping question→ADR→before-code is not an idealized pattern; qadi ran it seven times in a row, and the register shows which questions had to be settled before any code:

| Enabler | ADR (Proposed first) | The question settled before code | Why it could not wait for code |
|---|---|---|---|
| E1 action dimension | ADR-QD-018 | action = request property, never derived from a permission token; absent action is an error, not a denial | eight documented models (Bell–LaPadula, Biba, …) were blocked on the answer |
| E2 obligations | ADR-QD-019 | an obligation is a condition on permission; obligations union, never intersect | field-set narrowing intuition would have produced a quiet grant |
| E5 decision history | ADR-QD-020 | a boolean port cannot fail closed under negation → three-valued | the matrix flagged it as the phase's one genuine safety trap |
| E4 label lattice | ADR-QD-021 | dominance is four-valued; the label never enters the policy | the ★-property trap existed only in the rung-shaped alternative |
| E6 subject sets | ADR-QD-022 | asked by nobody; reports rather than enforces | the ambient-subject replacement had to be settled at the type level |
| E3 combining algorithms | ADR-QD-023 | new `Rules` variant; first non-overridable rule decides | a required `combining` field would have invalidated every serialized policy |
| E7 predicate output | ADR-QD-024 | a predicate is a second interpreter shipped with its reference semantics | two interpreters demand a runnable agreement property, not an argument |

For E5 and E4 the ordering was **mandatory** ("the matrix required each of their design questions settled before any code"); for the others it was the same discipline applied by habit. Note also what the record shows about proportionality: ADR-QD-022's question "the matrix said did not exist" — the ritual produced the question, the Proposed ADR settled it (qadi `spec/README.md`, Decisions).

### IDEA-P8: GQM-frame the idea — goal, question, metric — and name the risk it retires

**Grounding.** Basili: metrics are derived from questions that matter, goals before questions before metrics (@.agents/096-victor-r-basili.md, GQM, IEEE TSE 1984); artifact 05 derives the whole KPI catalog this way (Q→M map) and artifact 07 §12 applies the pattern to the doc system itself. Boehm supplies the risk leg: each spiral iteration names "which invariants, which proofs, what risk retired", and risk exposure is probability × impact (@.agents/097-barry-w-boehm.md, *Software Engineering Economics*, spiral model). The PRD already fixes the goals an idea may serve (§7 G1–G6) and the measuring posture (G5: measure proof effort, maintenance, extraction success). (E1, E3, E4)

**Mechanism.** `IDEA.md ## GQM` — four rows, no more:

| Field | Content | Example (idempotency idea) |
|---|---|---|
| Goal | PRD §7 G-number + §11–16 use case | G1, Use Case A (§11.1) |
| Question | "How would we know it worked?" | "Can a refactor that breaks charging-once be caught before merge?" |
| Metric | existing `KPI-nn` or a **declared measurement gap** | KPI-01 (critical invariant coverage), KPI-02 (proof coverage) |
| Risk retired | probability × impact, one line | double-charge in retries: medium × high |

The metric must land in the KPI machinery, not prose. Precedent: qadi replaced "five hand-run [mutation] passes whose results were quoted into ADRs as prose — evidence nobody but its author could reproduce" with an enforced gate whose numbers anyone can reproduce (ADR-QD-025); and its roadmap keeps hand-maintained measured numbers under an honesty label — "this one carries measured numbers and is maintained by hand, so it is the one to distrust first" (`roadmap.md` Current state). A metric that cannot say where it will be collected is a declared gap, never a decoration. (E2)

Metric anti-patterns, each named by the register that killed it:

| Anti-pattern | Why it fails | Register evidence |
|---|---|---|
| Metric quoted as prose from a hand-run pass | nobody but its author can reproduce it | ADR-QD-025 replaced five such passes with an enforced `stryker run` gate |
| Metric with no collector named | it is an aspiration wearing a number's clothes | artifact 05 gives every KPI a **Source** column (job → artifact) before a threshold |
| Threshold invented before a baseline exists | a made-up number is quoted as evidence | artifact 05 KPI-05/KPI-07 are **fail-closed PENDING** until P0 baselines are ratified |
| Coverage kinds conflated | 90% proof coverage with low code coverage may be entirely correct | artifact 05 P-6: invariant (KPI-01), proof (KPI-02), semantic code (KPI-04) are distinct |

Baseline-first is the artifact 05 posture and it binds the idea stage too: an idea whose GQM Metric cell would need a KPI that does not exist records the gap in [measurement](../10-cross-cutting/measurement.md) and proceeds — it does not block on inventing a threshold.

### IDEA-P9: State the not-claims at birth

**Grounding.** Neumann's editorial standard: state assumptions, bounds, and exclusions explicitly; overclaimed assurance is the recurring RISKS failure class (@.agents/094-peter-g-neumann.md, *Computer-Related Risks*, RISKS Digest). The PRD models the form at product level: §9.3 "The product will not promise complete automation"; §9.1 "reject or abstract unsupported runtime behavior rather than pretending to prove it"; §9.4 formal verification "cannot automatically establish that Stripe behaves according to a contract…"; §55 requires every project to separate the **verified boundary** from **contract boundaries** and "proved implementation properties" from "assumed external properties". Artifact 04 writes one at stage level: "BDD here is a traceability and review spine, **not a soundness argument**"; artifact 07 §13 keeps a numbered NB table. (E1, E3, E4)

**Mechanism.** `IDEA.md ## Not-claims` — what this idea does **not** claim, each with because:

```text
NC-1: does not claim the property is proven — claims it is statable and worth proving
NC-2: does not claim coverage of <external system X> — contract boundary (PRD §55)
NC-3: does not claim the unsupported constructs it touches are verifiable — refusal path
      instead (PRD §17 P2: never silently approximate)
```

Not-claim taxonomy — the five classes an idea may need, with the destination each feeds:

| Class | Not-claim form | Feeds |
|---|---|---|
| Soundness | "does not claim X is proven — claims it is statable and worth proving" | PRD §55 proved-vs-assumed split; artifact 04 Positioning pattern |
| Reach | "does not claim behavior outside `src/domain/payment/**`" — the verified boundary | PRD §55 verified boundary; KPI-04 boundary census |
| Contract | "does not claim Database/Gateway/Clock/Network behave" — the contract boundaries | PRD §55 contract boundaries; assumption register (GXP-DR-06 seed) |
| Support | "does not claim unsupported constructs verify — they refuse with diagnostics" | PRD §17 P2; §48 negative tests; Stage 03 refusal corpus |
| Completeness | "does not claim the non-goal list is exhaustive — unbuilt capability is named in the roadmap" | IDEA-P5 states; SPD-G4 Complete |

These rows are the seed of the downstream boundary declaration and the assurance assumption register (artifact 06 §11 via SPD-A1 `assurance/ … (GXP-DR-06)`), and they are what keeps the idea honest when quoted later — an idea file without not-claims has no defense against being cited for more than it said. (E3, E4)

### IDEA-P10: Graduate by extending, never by rewriting the idea record

**Grounding.** The hex-di lifecycle is additive: `IDEA.md` survives as the raw pitch while `README.md` (metadata block: Packages/Version/Status/Created), `01-overview.md` (`1.2 Goals`, `1.3 Non-Goals`, Contains/Does-NOT-Contain boundary tables) and the numbered spec files restate the idea in checkable form (`../hex-di/spec/tooling/devtools/`; SPD-T6). Parnas supplies the principle twice: each document hides one design decision — the idea file hides the capability-boundary decision — and the rational-design-process honesty rule: documents are maintained accurate-at-review-time, never rewritten to pretend the process was linear (@.agents/098-david-l-parnas.md; SPD-P7 "corrected, never silently rewritten"; SPD-P8). (E1, E2, E3)

**Mechanism.** Graduation to Stage 02 creates the component folder scaffold and **copies forward**: Goals → `01-overview.md` §1.2; Non-Goals → §1.3 + Contains/Does-NOT-Contain tables; Discovery invariant sentence → the feature file's docstring and the first `{P} op {Q}`; Not-claims → boundary/assumption records; GQM → [measurement](../10-cross-cutting/measurement.md). Corrections to the idea file land as dated asides recording what it previously got wrong (SPD-P7), because a laundered idea record destroys the audit trail that shows why the design changed. (E2, E3)

## 3. Machine enforcement

Cheap structural gates, placed before slow suites in `pnpm check` (SPD-C ordering discipline; qadi added each gate only once the artifact it protects existed and drifted — CCR-QD-034: overview drifted twice → `check-api-surface.mjs`, which caught 94 drifts on first run). Full catalog: [checker-catalog](../20-appendices/checker-catalog.md).

| # | Check | Doc-invariant enforced | Precedent / basis |
|---|---|---|---|
| 1 | `check-idea-structure` | Every `**/IDEA.md` carries the seven headings (P1) + `## Not-claims` (P9) + `## GQM` (P8) + `## Discovery` (P2); registry in the component `index.yaml` matches disk both directions | hex-di devtools IDEA.md shape; SPD-T6 Idea row; qadi verify checks 1+5 |
| 2 | `check-idea-no-normative-ids` | No `URS|BEH|INV|ADR|REQ-EL-\d+` allocation in idea-stage files; idea slugs only | MOD rule made mechanical: `../qadi/spec/models/00-adoption-matrix.md` REQUIREMENT fence; id-scheme §2 |
| 3 | `check-idea-nongoals` | `## Non-Goals` has ≥1 row, each with reason + disposition; boundary-class rows cite an ADR file that exists | devtools Non-Goals with reasons; roadmap Why column; SPD-G4 Complete |
| 4 | `check-roadmap-status` | Every idea slug appears in exactly one roadmap state; every `Accepted — implementation deferred` ADR appears in **Planned**; fails in both directions (a stale row is a failure too) | ADR-QD-049 in no section, CCR-QD-068→076; both-directions budgets (CCR-QD-075 "Claims of absence" pattern) |
| 5 | `check-proposed-citations` | No file under evidence/test/verification paths cites an ADR whose status is `Proposed` | "nothing may cite a Proposed decision as evidence of behaviour" (qadi README Decisions) |
| 6 | `check-idea-gqm` | GQM Metric cell cites an existing `KPI-nn` (artifact 05 catalog) or a registered gap in [measurement](../10-cross-cutting/measurement.md) | GQM derivation; ADR-QD-025 (no metrics quoted as prose) |
| 7 | `check-boundary-adr` | A scope-boundary ADR (P4) has Context/Decision/Consequences with a `Trade-off accepted` line and title-as-decision-sentence | ADR-QD-016 structure; SPD-T5 |

Checker ergonomics per SPD-C4: small scripts, shared fence/registry libs, PASS/FAIL/SKIP table, `--strict` for merge context. Each checker documents what it does **not** verify (SPD-C3): these gates verify structure and references — they cannot verify that a non-goal list is complete or an invariant sentence is the right one; that is the three-amigos ritual's job, inspected under GXP-FI-00 (SPD-G2).

## 4. Artifacts produced

| Artifact | Location | Fixed by | Consumed by |
|---|---|---|---|
| `IDEA.md` (7 headings + Discovery + State sketch + Not-claims + GQM + Non-Goals) | `spec/components/<slug>/IDEA.md` | SPD-T6 Idea row; P1/P2/P3/P8/P9 | Stage 02 ([spec-writing](../02-spec-writing/README.md)) |
| Invariant sentence (business terms, named variables, three role owners) | `IDEA.md ## Discovery` | BDD-D2; P2 | Stage 02 (feature docstring, first `{P} op {Q}`); Stage 04 ([behavior-testing](../04-behavior-testing/README.md)) |
| Proposed ADRs (design-setting, boundary) | `spec/decisions/NNN-*.md` + `index.yaml` status | SPD-T5; P7 | Stage 02; Stage 05 ([implementation](../05-implementation/README.md)) |
| Roadmap row (Planned / Under consideration / Explicitly not planned + why) | `spec/roadmap.md` (or stage-00 equivalent) | P5; SPD-G4 Complete | [change control](../10-cross-cutting/change-control.md) |
| GQM rows (Goal/Question/Metric/Risk) | `IDEA.md ## GQM` + measurement feed | P8; artifact 05 | [measurement](../10-cross-cutting/measurement.md) |
| Not-claims rows | `IDEA.md ## Not-claims` | P9; PRD §55 | [evidence-gxp](../10-cross-cutting/evidence-gxp.md) (assumption register seed) |
| Component folder scaffold + metadata README | `spec/components/<slug>/` | SPD-T6; P10 | Stage 02 |

## 5. Failure modes

| Failure | Real precedent | Preventing practice |
|---|---|---|
| Planning prose reads as a verified claim; evidence asserts untested properties | Predecessor shipped unassembled compliance primitives; IQ/OQ/PQ steps were `typeof x === "function"` checks, one hardcoded to pass (ADR-QD-016 Context; matrix header) | IDEA-P6 — planning carries no normative IDs; gate 2 makes it mechanical |
| A decision is accepted, then appears in no list of what is left to do | ADR-QD-049 in no roadmap section between CCR-QD-068 and CCR-QD-076 — "the failure mode this document exists to prevent" | IDEA-P5 + gate 4 (Accepted-deferred must appear in Planned) |
| "Undecided" has nowhere to live, so undecided things become accidentally decided | qadi keeps the Under-consideration section *retained* with that exact rationale | IDEA-P5 — every idea sits in exactly one state |
| Design question settled by writing code; the trap is found in the built thing | E5 history port: no boolean default fails closed under both polarities → shipped three-valued (ADR-QD-020; matrix §E5) | IDEA-P3 + IDEA-P7 — state-space sketch, then Proposed ADR before code |
| Nothing normative sits between decision prose and code; the rejected alternative ships with a test asserting it correct | CCR-QD-058/059: fail-open unannotated endpoint in `@qadi/http`, "entered the chain at the Decision link" | IDEA-P2 — invariant sentence before implementation; IDEA-P7 — Proposed ADR blocks start |
| Documents claim checks that do not exist | Six docs claimed examples "type-checked in CI" when no CI existed (CCR-QD-035); gate registry weaker than the real gate, eight stale step references (CCR-QD-075) | IDEA-P8/P9 — not-claims + metric-must-be-mechanical; gates 5–6 |
| Evidence quoted as prose, irreproducible by anyone else | Five hand-run mutation passes quoted into ADRs → replaced by enforced `stryker run` gate (ADR-QD-025) | IDEA-P8 — GQM Metric names its collector; declared gaps over decorations |
| Idea overclaims by omission — no bounds stated, later quoted for more than it said | PRD §9.3/9.4 not-claims exist precisely because the claims otherwise creep; artifact 04's own Positioning NB | IDEA-P9 — Not-claims section mandatory; gate 1 |

## 6. Stage exit criteria

An idea is **spec-ready** — it may enter [Stage 02](../02-spec-writing/README.md) — when every box below is checkable in the idea package:

- [ ] `IDEA.md` exists with all seven headings, registered in the component index (gate 1). *(P1)*
- [ ] `## Discovery` records the invariant sentence in business terms with named variables and the three role owners — business owner, developer, FM engineer. *(P2, BDD-D2)*
- [ ] Stateful ideas carry `## State sketch`: state variables, every-execution invariant(s), action vocabulary — transitions may not be described before them. *(P3)*
- [ ] `## Non-Goals` is populated, every row with reason + disposition; capability-level exclusions have a Proposed scope-boundary ADR with a trade-off-accepted line. *(P4, gate 3/7)*
- [ ] The idea holds exactly one roadmap status, recorded the day it was decided; no zero-state and no double-listing. *(P5, gate 4)*
- [ ] No normative ID appears anywhere in the idea package; the slug is the only handle. *(P6, gate 2)*
- [ ] Every design question that must precede code has a Proposed ADR: title-as-decision-sentence, alternatives with reasons, consequences; none of them cited as evidence anywhere. *(P7, gate 5)*
- [ ] `## GQM` maps the idea to a PRD §7 goal + §11–16 use case, states the question, and names an existing `KPI-nn` or a declared measurement gap; the retired risk is stated as probability × impact. *(P8, gate 6)*
- [ ] `## Not-claims` states at minimum: not-proof-of-property, contract boundaries, unsupported-construct posture. *(P9)*
- [ ] Criticality tier assigned (PRD §42) so downstream ceremony is proportional, never enthusiastic (SPD-P6). *(E3, E4)*
- [ ] Component folder scaffolded with metadata README, ready for `01-overview.md` — the idea file itself untouched except dated corrections. *(P10)*

Exit is **binary**: a box that cannot be ticked sends the idea back to Discover (P2) or to decision (P7) — it never enters spec-writing "with exceptions to be cleaned up later", because the qadi record shows that undeclared gaps are how fail-opens and ghost gates happen.

Sign-off is per-role, mirroring the ritual: the boxes are not ticked by whoever wrote the file.

| Boxes | Ticked by | Grounding |
|---|---|---|
| Invariant sentence, business terms (2); criticality tier (10) | Business owner (risk/compliance) | BDD-D2 role; PRD §42 tier owner |
| State sketch (3); non-goals dispositions (4); roadmap status (5) | Developer | walks the code path; owns scope honesty (P5) |
| Proposed ADRs (7); `{P} op {Q}` draft within the sentence (2) | FM engineer (Lean) | BDD-D2 role; SPD-T5 lifecycle |
| GQM metric (8); not-claims (9) | FM engineer + [measurement](../10-cross-cutting/measurement.md) owner | artifact 05 derivation discipline |
| Structure, IDs, registry (1, 6, 11) | Gate — mechanical, nobody ticks by hand | §3 checks 1–2, SPD-C1 |

## 7. Evidence index

| Claim | Source (read 2026-09-22) |
|---|---|
| Seven-heading IDEA.md template; Existing/New dependency split; non-goals with reasons | `../hex-di/spec/tooling/devtools/IDEA.md` |
| Tolerated informal floor (Raw Idea + context) | `../hex-di/spec/tooling/playground/IDEA.md` |
| Lifecycle IDEA.md → README → 01-overview → … → 08-definition-of-done; metadata block | `../hex-di/spec/tooling/devtools/` (directory); `../hex-di/spec/tooling/devtools/README.md` |
| Three roadmap states; ADR-QD-049 gap; undecided-is-real-state; objection-sharpness exit; not-planned Why table; hand-maintained-numbers distrust note | `../qadi/spec/roadmap.md` §Current state, §Planned, §Under consideration, §Explicitly not planned |
| Not-normative planning; MUST-NOT-allocate fence; status legend; priority on demand and cost; E1/E5 findings (three-valued port, referencesAction check) | `../qadi/spec/models/00-adoption-matrix.md` header, §1, §2 (E1, E5) |
| MOD-QD as the one non-verification-asserting series; permanence rules | `../qadi/spec/process/requirement-id-scheme.md` §2–3 |
| Scope-boundary ADR shape; unassembled-primitives archaeology; trade-off-accepted wording | `../qadi/spec/decisions/016-gxp-out-of-scope.md` |
| Proposed→Accepted lifecycle (ADR-QD-018..024); no-evidence-from-Proposed rule; qualified statuses; CCR-QD-011; CCR-QD-034/035/058/059/075 failure records; planning-vs-spec sentence | `../qadi/spec/README.md` (normativity statement, Decisions section, Document history) |
| Three-amigos ritual and invariant-sentence output; Hoare-triple framing; BDD-G1 purity; stage-level not-claim | EL-COUNCIL-04-BDD §1–2 (BDD-D1, BDD-D2, BDD-G1), §1 Positioning |
| Idea row "no IDs yet"; ADR template + lifecycle; doc-GQM table; NB table; workflow order; gate placement; ALCOA+ Complete; checker ergonomics/limits | EL-COUNCIL-07-SPECS §5 (SPD-T5/T6), §6 (SPD-C3/C4), §9 (SPD-G2/G4), §10, §12, §13 |
| KPI catalog and GQM derivation; KPI-01/02 coverage, KPI-06 cost-per-verified-invariant (Boehm), KPI-21 | Artifact 05 (`CL-KPI-05`) |
| State-space-first; computation as states + actions; safety as predicates over states/actions | `@.agents/058-leslie-lamport.md` |
| SCR: statements verifiable over defined variables; formal model before generation | `@.agents/091-constance-heitmeyer.md` |
| State assumptions/bounds/exclusions; overclaimed-assurance taxonomy | `@.agents/094-peter-g-neumann.md` |
| GQM origin; experience factory | `@.agents/096-victor-r-basili.md` |
| Spiral: risk retired per loop; risk exposure = probability × impact; cost drivers | `@.agents/097-barry-w-boehm.md` |
| Information hiding; rational-design-process honesty | `@.agents/098-david-l-parnas.md` |
| Use-case sentence shape and formal property | `PRD.md` §11.1 |
| Goals G1–G6; secondary goals | `PRD.md` §7–8 |
| Product non-goals and MVP exclusions | `PRD.md` §9.1–9.5, §18.1 |
| Principles P1 (business invariant), P2 (no silent approximation), P6 | `PRD.md` §17 |
| Verified vs contract boundary; proved vs assumed | `PRD.md` §55 |
| Policy tiers (criticality proportionality input) | `PRD.md` §42 (via EL-COUNCIL-07-SPECS SPD-P6/G1) |
