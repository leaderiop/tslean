# Effect Lean Council — Artifact 04: BDD Strategy & Living Documentation

> **Document ID:** EL-COUNCIL-04-BDD · **Version:** 0.2-baseline · **Date:** 2026-09-22 · **Status:** Baseline (post GXP-FI-02 inspection; records in .reports/review/)
> **Scope:** BDD for the Effect Lean toolchain — the BDD loop, feature-file conventions and five-anchor binding, ten feature files, a framework-free automation harness, a property-based supplement, and the scenario→requirement→proof→KPI traceability skeleton.
> **Machine-readable sources:** `.reports/bdd/features/*.feature` (BDD-F01…BDD-F10), mirrored verbatim in §4.

## Contributors

- @.agents/025-makarius-wenzel.md — verdicts surface from live proof state (PIDE-style): CI/editor status is rendered evidence, never a stale badge.
- @.agents/054-c-a-r-hoare.md — a Gherkin scenario is a Hoare triple in business clothing (Given = {P}, When = op, Then = {Q}); monitor-style invariant-per-operation shapes transfer and state rules.
- @.agents/055-robert-w-floyd.md — universal scenario claims decompose into per-edge proof obligations over the IR flowgraph.
- @.agents/071-grigore-rosu.md — one semantics, many tools: Gherkin is a projection of the same spec the Lean model carries, never a second source of truth.
- @.agents/072-daejun-park.md — differential-oracle design (KJS precedent): validate the executable TS-subset semantics against a real corpus before trusting it as oracle.
- @.agents/084-koen-claessen.md — property-based supplement: generators, properties, shrinking applied to the extractor itself; state-machine PBT deferred with fiber concurrency.
- @.agents/085-john-hughes.md — property taxonomy (round-trip, oracle, invariant, metamorphic) classifying every PBT property in §5.2.
- @.agents/086-julien-verlaguet.md — golden-test substrate and triage economics: criticality tags set inspection depth and obligation priority.
- @.agents/089-michael-e-fagan.md — structured inspection of feature files before automation; defect measurement feeds proof-maintenance KPIs (PRD §83).

## 1. Why BDD for a verification toolchain

**BDD-D1 — Gherkin is the human-facing projection of one specification, kept alive by CI.** The Lean model is machine truth; feature files restate the same business invariants in business language — the semantics-derived-tooling position of @.agents/071-grigore-rosu.md. Two independently maintained specs would drift, so every scenario traces forward to a Lean obligation and evidence record (§6), and every obligation back to a scenario; a missing link on either side is an inspection defect (BDD-G1). The corpus cannot rot silently: binding completeness and verdicts are CI-checked (§5), so a scenario that stops matching the tool fails the build like a regression — PRD §45's layered model as a traceable spine, scenarios carrying the *examples* layer, proofs the *universals*. Per PRD §17-P6 and @.agents/089-michael-e-fagan.md, testing and human review stay mandatory beside proofs; BDD is where the human-readable and machine-checked layers are pinned together.

**BDD-D2 — the three-amigos ritual produces the formal spec, not just the scenario.**

| Ritual stage | Business owner (risk/compliance) | Developer (Effect) | FM engineer (Lean) | Output |
|---|---|---|---|---|
| Discover | states the invariant in money/business terms | walks the code path and services | drafts `{P} op {Q}` | invariant sentence |
| Formulate | confirms the wording *is* the meaning | reviews extractability (§43 step 3) | writes Gherkin + provisional Lean statement | inspected feature file |
| Automate | — | wires step-map entries | emits spec and per-edge obligations | runner entries |
| Verify | reads verdicts/counterexamples in business terms | keeps CI green | discharges or repairs proofs | evidence records |

Formulation is not translation loss: a scenario *is* a Hoare triple in business clothing (@.agents/054-c-a-r-hoare.md); invariants checked at operation boundaries (transfers, state transitions) are the 1974 monitor pattern. Universal claims ("for every execution…") are then distributed into per-edge obligations exactly as Floyd's flowgraph method prescribes (@.agents/055-robert-w-floyd.md).

**BDD-D3 — Fagan inspection gates automation (gate BDD-G1).** Per @.agents/089-michael-e-fagan.md: no scenario is automated until a structured inspection pass is recorded (`EV:inspection-record`). Checklist: business-language purity (no Lean identifiers in use-case scenarios; the model-projection scenarios S03–S05, S07, S09, S12, S16, S19 are whitelisted — they assert on the Lean obligation namespace by design); one business outcome per scenario; all five anchors present; Examples cover happy, negative, and boundary rows (checked per feature file, not per Scenario Outline); no implementation pinning (AP2); oracle tag matches the claim. Defects are logged with severity (major: wrong/missing anchor, misleading wording; minor: style) and *measured* — defects per feature file — per Fagan's 1986 measurement discipline. Triage economics follow @.agents/086-julien-verlaguet.md: `@criticality:high` gets a full pass, medium a checklist pass, low is sampled.

**Positioning.** BDD here is a traceability and review spine, not a soundness argument: differential evidence (§46) shows semantic alignment, not mathematical truth — that remains the kernel's job. The differential oracle must earn trust first: KJS validated an executable JavaScript semantics against 2,782 ECMAScript core tests (@.agents/072-daejun-park.md); corpus validation of the TS-subset semantics precedes any scenario relying on `@oracle:differential`.

## 2. The BDD loop

Discover → formulate → automate → verify, with two gates. Gate **BDD-G1** (Fagan inspection) blocks automation of uninspected scenarios; gate **BDD-G2** (proof gate) blocks merges that drop any protected invariant from PROVEN to UNPROVEN under mandatory policy (PRD §82). An UNPROVEN verdict re-enters the ritual as a *business* question — code change or spec change — never as a silent proof patch.

```mermaid
flowchart TD
    UC["PRD use cases (§11-§16)"] --> TA["Three-amigos session (BDD-D2)"]
    TA --> FF["Feature file: scenarios + five anchors (BDD-D4)"]
    FF --> G1{"Fagan inspection gate (BDD-G1)"}
    G1 -- "defects logged (EV inspection-record)" --> TA
    G1 -- "pass" --> RUN["Automation: fixed step map (BDD-D5)"]
    RUN --> EX["effect-lean extract / check; lean check as second opinion"]
    EX --> PO["Lean proof obligations per IR edge (Floyd)"]
    EX --> DO["Differential oracle (§46, corpus-validated semantics)"]
    EX --> GT["Golden fixtures (§47)"]
    PO --> G2{"Proof gate (BDD-G2, §82)"}
    G2 -- "PROVEN" --> EVD["GxP evidence store ([GXP-xx])"]
    G2 -- "UNPROVEN: mandatory policy" --> TA
    DO --> EVD
    GT --> EVD
    EVD --> KPI["KPI dashboards and quality gates ([KPI-xx])"]
    KPI -- "coverage or maintenance gaps" --> UC
```

One ritual pass end to end, including the counterexample path that keeps business owners in the loop when a proof fails:

```mermaid
sequenceDiagram
    participant B as Business owner (risk/compliance)
    participant D as Developer (Effect)
    participant F as FM engineer (Lean)
    B->>D: states the invariant in business terms
    D->>F: walks the code path and services
    F->>F: drafts triple P, operation, Q and per-edge obligations
    F->>B: proposes the Gherkin scenario (human-readable triple)
    B->>F: confirms wording equals business meaning
    Note over F,D: Fagan inspection of the feature file (BDD-G1), defects logged and measured
    F->>F: emits Lean spec and proof obligations
    D->>D: runner replays the step map: effect-lean check
    alt proof holds for all model executions
        F-->>B: verdict PROVEN, evidence record [GXP-xx]
    else counterexample found or verdict UNPROVEN
        F-->>B: counterexample restated in business terms
        B->>D: decision: change the code or change the spec
    end
```

## 3. Feature-file conventions and the five-anchor binding

Conventions (enforced by BDD-G1 and the binding linter): first line of each file carries the stable ID and PRD anchors as a comment; one `Rule:` per business rule; scenario titles read as business statements; declarative steps only — no UI, no selectors, no generated-artifact text in use-case scenarios (AP2, AP8); data-driven behavior uses `Scenario Outline` + `Examples`, never sibling scenarios differing only by data (AP6); every scenario carries its ID tag plus the anchors below; unbound behavior is `@phase:future` and excluded from all gates (AP7). The verdict vocabulary is fixed once by decision BDD-D6 (below).

**BDD-D6 — the verdict vocabulary is a hyphenated projection of PRD §80 plus §82, decided once for tags and runner alike.** Tokens: `VERIFIABLE`, `PARTIALLY-VERIFIABLE`, `REQUIRES-CONTRACT`, `UNSUPPORTED`, `PROVEN`, `UNPROVEN` — multi-word tokens are hyphenated so the tag form and the prose form coincide. The runner never re-derives verdicts: it reads the verification report's top-level `status` (overall verdict) and `gate` (`pass`|`block`) fields (artifact 03 §10) and requires `status` to equal the scenario's `@verdict:` tag. PRD §81 confidence levels are deliberately not re-expressed at the BDD layer: contracted parts (`REQUIRES-CONTRACT`) recover their §81 level from the verification report (`EV:verification-report`), whose per-invariant status `CONDITIONAL` covers PROVEN UNDER CONTRACTS.

**BDD-D4 — five-anchor binding.** Every scenario binds (a) a PRD use case — `@UC-A…@UC-F` for the six business features, `@UC-TOOL` for the four toolchain features (F07–F10), whose PRD anchor is the requirement sections cited in the file header (BDD-T2) — (b) the CLI command(s) under test, (c) the expected Lean artifact/verdict, (d) a `[KPI-xx]` placeholder, and (e) a GXP evidence type. Tags are machine-greppable; `[KPI-xx]`/`[GXP-xx]` are literal placeholders resolved once by the integration traceability pass. Tag dictionary:

| ID | Anchor | Syntax | Binds to | Vocabulary | Final owner |
|---|---|---|---|---|---|
| BDD-T1 | scenario identity | `@BDD-Snn` tag | traceability key across all artifacts | BDD-S01…BDD-S36 | this artifact |
| BDD-T2 | use case | `@UC-X` feature tag | PRD use case, §11–§16; toolchain files cite their requirement sections | UC-A…UC-F, UC-TOOL (toolchain scenarios, F07–F10) | PRD |
| BDD-T3 | lifecycle phase | `@phase:pilot\|mvp\|future` | GAMP-style validation stage | pilot, mvp, future | CouncilGxp |
| BDD-T4 | criticality | `@criticality:high\|medium\|low` | risk class; sets inspection depth | high, medium, low | triage (@.agents/086-julien-verlaguet.md) |
| BDD-T5 | command under test | `@cmd:verb` | CLI command(s) exercised | init, extract, check, report, prove, contract; `check` = full pipeline (extract→IR→gen→build→proofs, PRD §40.3; policy gate §41/§82) and implies `lean check` | artifact 03 (API, §3.1) |
| BDD-T6 | expected verdict | `@verdict:V` | expected Lean artifact verdict | §80 classes + PROVEN, UNPROVEN | PRD §80, §82 |
| BDD-T7 | oracle class | `@oracle:proof\|differential\|golden\|report\|diagnostic\|gate` | how the Then is checked | proof (§43), differential (§46), golden (§47), report (§80), diagnostic (§48), gate (§82) | PRD §43, §46–§48, §80, §82 |
| BDD-T8 | KPI hook | `[KPI-xx]` in scenario description | KPI placeholder for integration | `[KPI-xx]` until resolved | CouncilKpi |
| BDD-T9 | evidence type | `@EV:type` tag + `[GXP-xx]` | GxP evidence category | see table below | CouncilGxp |

Evidence-type vocabulary (ALCOA+ attributes noted; final `GXP-` numbering owned by CouncilGxp):

| Evidence type | Artifact produced | ALCOA+ notes |
|---|---|---|
| `EV:invariant-report` | per-invariant verification report: verdict, obligation, theorem path | attributable, contemporaneous (CI-generated) |
| `EV:gate-log` | CI gate decision log incl. PROVEN↔UNPROVEN transitions (§82) | complete, consistent, enduring |
| `EV:golden-diff` | golden fixture diff report (§47) | accurate, available |
| `EV:differential-log` | Effect-vs-Lean execution comparison log (§46) | attributable, contemporaneous |
| `EV:diagnostic-log` | refusal diagnostics with location and reason (§48) | complete, legible |
| `EV:verification-report` | module classification report (§80) | complete, consistent |
| `EV:inspection-record` | Fagan inspection minutes + defect log (BDD-G1) | attributable, original |

## 4. Feature files

Ten files live in `.reports/bdd/features/` — six for PRD use cases A–F, four for toolchain behavior — mirrored verbatim below.

**BDD-D8 — the markdown mirrors the feature files on disk byte-for-byte.** The `.feature` files under `.reports/bdd/features/` are the automation source of record; the gherkin fences in §4 mirror them verbatim, and CI diffs every fence against its file and fails on any difference — documentation and automation cannot drift.

| ID | File | Source (PRD) | Scenarios | Primary oracle |
|---|---|---|---|---|
| BDD-F01 | idempotent_payment.feature | §11.1, §43, §44, §82, §83 | BDD-S01…S05 | proof |
| BDD-F02 | transfer_invariants.feature | §12 | BDD-S06…S09 | proof |
| BDD-F03 | authorization.feature | §13 | BDD-S10…S13 | proof |
| BDD-F04 | state_machine.feature | §14 | BDD-S14…S16 | proof |
| BDD-F05 | resource_lifecycle.feature | §15 | BDD-S17…S19 | proof |
| BDD-F06 | data_validation.feature | §16 (future) | BDD-S20…S22 | differential |
| BDD-F07 | extraction_subset.feature | §43, §47, §48, §80 | BDD-S23…S25 | golden |
| BDD-F08 | determinism.feature | §49, §11.7, §13.9, §83, §84 | BDD-S26…S29 | golden |
| BDD-F09 | diagnostics.feature | §48, §80 | BDD-S30…S32 | golden |
| BDD-F10 | ci_proof_gate.feature | §43 step 7, §82, §83 | BDD-S33…S36 | proof |

```gherkin
# BDD-F01 — Use Case A (PRD §11.1; workflow §43; regression §44; resilience §83)
@UC-A @phase:pilot
Feature: Idempotent payment processing
  Business rule: for a given payment ID, the business process must not execute
  a successful gateway charge more than once, regardless of retries, restarts,
  or code refactors (PRD §11.1).

  Rule: a fresh payment ID is charged exactly once
    @BDD-S01 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario: First charge for a fresh payment ID succeeds and records a receipt
      KPI [KPI-xx]; evidence [GXP-xx]
      Given an Effect payment workflow for payment "P-100"
      And no stored payment record for "P-100"
      When the payment workflow completes
      Then the gateway issued exactly 1 successful charge for "P-100"
      And the stored receipt is the gateway receipt

  Rule: repeated attempts return the original receipt
    @BDD-S02 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario Outline: Repeat runs for a paid payment ID never charge again
      KPI [KPI-xx]; evidence [GXP-xx]
      Given payment "P-100" already has receipt "R-001" stored
      When the payment workflow runs again after <event>
      Then the gateway issued 0 additional charges for "P-100"
      And the workflow returns receipt "R-001"
      Examples:
        | event                  |
        | a duplicate submission |
        | a process restart      |
        | a slow network retry   |

  Rule: the claim covers every execution, not just tested ones
    @BDD-S03 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario: Idempotency invariant is discharged over all model executions
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the extracted Lean model of the payment workflow
      When the invariant "successful charges per payment ID <= 1" is checked
      Then the proof obligation is discharged for every execution path
      And the verification report records PaymentIdempotency as PROVEN

  Rule: refactors that break idempotency are caught by verification
    @BDD-S04 @cmd:check @verdict:UNPROVEN @oracle:proof @EV:gate-log @criticality:high
    Scenario: Moving the charge before the lookup makes the invariant unprovable
      PRD §44 pilot demonstration; KPI [KPI-xx]; evidence [GXP-xx]
      Given the payment workflow with "gateway.charge" issued before "db.findPayment"
      When the verifier checks the idempotency invariant
      Then the verdict is UNPROVEN with a counterexample showing two successful charges
      And the proof status of PaymentIdempotency changes from PROVEN to UNPROVEN

  Rule: harmless refactors keep the theorem provable
    @BDD-S05 @cmd:check @verdict:PROVEN @oracle:proof @EV:gate-log @criticality:medium
    Scenario: Renaming a local variable does not break the proof
      PRD §83; KPI [KPI-xx]; evidence [GXP-xx]
      Given a proven payment workflow
      When a developer renames a local variable and re-extracts
      Then the regenerated model verifies without proof edits
      And PaymentIdempotency remains PROVEN
```

```gherkin
# BDD-F02 — Use Case B (PRD §12)
@UC-B @phase:pilot
Feature: Financial transfer invariants
  Business rule: a successful Transfer(from, to, amount) debits the sender by
  exactly amount, credits the receiver by exactly amount, and conserves the
  total balance; failed transfers leave every balance untouched (PRD §12).

  Rule: a successful transfer moves exactly the transferred amount
    @BDD-S06 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario Outline: Transfer updates both balances by the amount
      KPI [KPI-xx]; evidence [GXP-xx]
      Given account "alice" has balance <from-balance>
      And account "bob" has balance <to-balance>
      When a transfer of <amount> from "alice" to "bob" succeeds
      Then the balance of "alice" is <expected-from>
      And the balance of "bob" is <expected-to>
      Examples:
        | from-balance | to-balance | amount | expected-from | expected-to |
        | 100          | 50         | 30     | 70            | 80          |
        | 10           | 0          | 10     | 0             | 10          |
        | 250          | 250        | 1      | 249           | 251         |

  Rule: money is conserved and balances stay non-negative
    @BDD-S07 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario: Total balance is unchanged by transfers with fees excluded
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the extracted transfer model with fees excluded from scope
      When the property "total balance before = total balance after" is checked
      Then the proof obligation is discharged for every successful transfer
      And no account balance in any reachable state is negative

  Rule: invalid transfers are rejected without state changes
    @BDD-S08 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario Outline: Transfers violating preconditions fail with typed errors
      KPI [KPI-xx]; evidence [GXP-xx]
      Given account "alice" has balance <balance>
      When a transfer of <amount> from "alice" is attempted
      Then the transfer fails with error <error>
      And the balance of "alice" is still <balance>
      Examples:
        | balance | amount | error             |
        | 100     | 0      | InvalidAmount     |
        | 100     | -5     | InvalidAmount     |
        | 20      | 50     | InsufficientFunds |

  Rule: conservation holds across sequences, not just single transfers
    @BDD-S09 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:medium
    Scenario: Sequences of valid transfers preserve conservation and non-negativity
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the extracted transfer model
      When arbitrary finite sequences of valid transfers are considered
      Then total balance conservation and non-negativity hold at every step
```

```gherkin
# BDD-F03 — Use Case C (PRD §13)
@UC-C @phase:pilot
Feature: Authorization
  Business rule: only users holding permission P can successfully execute
  operation O; every other attempt fails with a typed denial (PRD §13).

  Rule: success implies permission
    @BDD-S10 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario Outline: Operation succeeds only for permitted roles
      KPI [KPI-xx]; evidence [GXP-xx]
      Given user "u" holds role <role>
      When "u" attempts operation "refund"
      Then the outcome is <outcome>
      Examples:
        | role       | outcome |
        | admin      | success |
        | support    | success |
        | viewer     | denied  |
        | unassigned | denied  |

  Rule: denial is explicit and typed
    @BDD-S11 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:medium
    Scenario: A denied attempt produces a typed authorization failure
      KPI [KPI-xx]; evidence [GXP-xx]
      Given user "u" holds role "viewer"
      When "u" attempts operation "refund"
      Then the failure type is "AuthorizationDenied"
      And no side effect of "refund" is recorded

  Rule: the authorization claim holds for all reachable states
    @BDD-S12 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario: Successful operation implies permission is proven universally
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the extracted model of roles, permissions, and operations
      When the implication "successful(O(user)) implies permission(user, P)" is checked
      Then the proof obligation is discharged over the complete reachable state space

  Rule: revocation takes effect for subsequent operations
    @BDD-S13 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:medium
    Scenario: A revoked user is denied on the next attempt
      KPI [KPI-xx]; evidence [GXP-xx]
      Given user "u" held permission P and it was revoked
      When "u" attempts the same operation again
      Then the outcome is denied
      And the model records no successful execution
```

```gherkin
# BDD-F04 — Use Case D (PRD §14)
@UC-D @phase:pilot
Feature: Valid order state transitions
  Business rule: an order moves Pending to Authorized to Captured to Settled
  and never backwards; every reachable state is a valid state (PRD §14).

  Rule: legal transitions are accepted
    @BDD-S14 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario Outline: Allowed transitions move the order forward
      KPI [KPI-xx]; evidence [GXP-xx]
      Given an order in state <from>
      When the transition to state <to> is executed
      Then the order state is <to>
      Examples:
        | from       | to         |
        | Pending    | Authorized |
        | Authorized | Captured   |
        | Captured   | Settled    |

  Rule: illegal transitions are impossible
    @BDD-S15 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario Outline: Forbidden transitions are rejected by the model
      KPI [KPI-xx]; evidence [GXP-xx]
      Given an order in state <from>
      When a transition to state <to> is attempted
      Then the transition is rejected with error "InvalidTransition"
      And the order state remains <from>
      Examples:
        | from       | to         |
        | Settled    | Pending    |
        | Captured   | Authorized |
        | Authorized | Pending    |
        | Settled    | Captured   |

  Rule: reachability preserves validity
    @BDD-S16 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario: Every reachable state of the order lifecycle is valid
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the transitions encoded as an inductive relation in Lean
      When the property "every reachable state is valid" is checked
      Then the proof obligation is discharged by induction over the relation
```

```gherkin
# BDD-F05 — Use Case E (PRD §15)
@UC-E @phase:pilot
Feature: Resource lifecycle
  Business rule: every successfully acquired resource is released, and release
  happens even when the workload fails or exits early (PRD §15). Concurrent
  resource semantics are out of scope until sequential semantics are stable.

  Rule: normal use acquires and releases
    @BDD-S17 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:medium
    Scenario: A resource used on the happy path is released exactly once
      KPI [KPI-xx]; evidence [GXP-xx]
      Given a workload that acquires one resource and completes normally
      When the workload finishes
      Then the resource was released exactly 1 time

  Rule: failures still release
    @BDD-S18 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high
    Scenario Outline: A failing workload still releases its resource
      KPI [KPI-xx]; evidence [GXP-xx]
      Given a workload that acquires one resource and then <failure>
      When the workload terminates with a failure
      Then the resource was released exactly 1 time
      And no workload step ran after release
      Examples:
        | failure                      |
        | raises a typed error         |
        | short-circuits with a defect |

  Rule: the model guarantees acquire implies release
    @BDD-S19 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:medium
    Scenario: Acquire-implies-release is discharged over the model
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the extracted resource-scoped workload model
      When the property "every successful acquire is followed by release" is checked
      Then the proof obligation is discharged for all executions in scope
```

```gherkin
# BDD-F06 — Use Case F (PRD §16; future phase, not MVP)
@UC-F @phase:future
Feature: Data validation from a single schema source
  Business rule: one Effect Schema definition drives runtime validation,
  TypeScript types, and the formal Lean type, so all three accept exactly the
  same values (PRD §16). This is a strategically valuable future direction,
  not an MVP requirement.

  Rule: valid payloads are accepted everywhere
    @BDD-S20 @cmd:check @verdict:PROVEN @oracle:differential @EV:differential-log @criticality:medium
    Scenario Outline: A schema-valid payload is accepted by runtime and model alike
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the Effect Schema "Payment" compiled to runtime checks and a Lean type
      When payload <payload> is validated at runtime
      Then the runtime accepts it
      And the Lean model accepts the corresponding term
      Examples:
        | payload                      |
        | {"id": "P-1", "amount": 10}  |
        | {"id": "P-2", "amount": 9999} |
        | {"id": "P-9", "amount": 999999999999} |

  Rule: invalid payloads are rejected consistently
    @BDD-S21 @cmd:check @verdict:PROVEN @oracle:differential @EV:differential-log @criticality:medium
    Scenario Outline: A schema-invalid payload is rejected identically everywhere
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the Effect Schema "Payment" compiled to runtime checks and a Lean type
      When payload <payload> is validated at runtime
      Then the runtime rejects it with error <error>
      And the Lean model rejects the corresponding term
      Examples:
        | payload                      | error          |
        | {"id": "P-3"}                | missing amount |
        | {"id": "P-4", "amount": -1}  | negative amount |
        | {"id": "P-5", "amount": 0}   | zero amount    |

  Rule: agreement between runtime and model is checked continuously
    @BDD-S22 @phase:future @cmd:check @verdict:PROVEN @oracle:differential @EV:differential-log @criticality:low
    Scenario: Runtime validation outcome equals model acceptance for generated payloads
      KPI [KPI-xx]; evidence [GXP-xx]
      Given a corpus of generated payloads for the "Payment" schema
      When every payload is run through runtime validation and the Lean model
      Then the two outcomes agree on every payload in the corpus
```

BDD-S22 note (AP4): randomized or generated payload content never gates as a BDD scenario. S22 is retained only under `@phase:future` — excluded from all gates (AP7) — and may not leave that phase until its corpus is pinned to a fixed, reviewed fixture set. The standing §46 agreement check is owned by property BDD-P5; the §6 row for S22 cross-references it.

```gherkin
# BDD-F07 — Toolchain: extraction subset (PRD §43 step 3; fixtures §47; classification §80)
@phase:pilot @oracle:golden
Feature: Extraction of the supported Effect subset
  The extractor recognizes the supported surface, Effect.gen, Effect.flatMap,
  conditionals, typed failures, and service accesses, and lowers it to IR and
  Lean. Anything outside the subset is reported, never silently modeled
  (PRD §43, §48, §80).

  Rule: supported constructs extract cleanly
    @BDD-S23 @UC-TOOL @cmd:extract @verdict:VERIFIABLE @EV:golden-diff @criticality:high @oracle:golden
    Scenario Outline: A fixture using <construct> lowers to the recorded golden shape
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the golden fixture "<fixture>"
      When the developer runs extraction on the fixture
      Then the generated Lean matches the recorded golden structure
      And the recorded proof outcome for the fixture is unchanged
      Examples:
        | construct          | fixture        |
        | Effect.succeed     | effect-succeed |
        | Effect.fail        | effect-fail    |
        | Effect.map         | effect-map     |
        | Effect.flatMap     | effect-flatmap |
        | Effect.gen         | effect-gen     |
        | typed catch        | catch          |
        | service access     | services       |
        | layer construction | layers         |

  Rule: module classification is graduated, never binary
    @BDD-S24 @UC-TOOL @cmd:check @verdict:PARTIALLY-VERIFIABLE @EV:verification-report @criticality:high @oracle:report
    Scenario: A service module reports verified, contracted, and unsupported parts
      PRD §80 worked example; KPI [KPI-xx]; evidence [GXP-xx]
      Given the PaymentService module with database, gateway, and retry scheduler
      When the verifier classifies the module
      Then the report classifies PaymentService as PARTIALLY VERIFIABLE
      And it lists authorization, input validation, and state transitions as verified
      And it lists database atomicity and gateway semantics as requiring contracts
      And it lists the concurrent retry scheduler as unsupported

  Rule: unsupported constructs are refused at the boundary
    @BDD-S25 @UC-TOOL @cmd:extract @verdict:UNSUPPORTED @EV:diagnostic-log @criticality:high @oracle:golden
    Scenario Outline: A fixture using <construct> produces a refusal, not a model
      PRD §48; KPI [KPI-xx]; evidence [GXP-xx]
      Given a fixture that uses <construct>
      When the developer runs extraction on the fixture
      Then extraction stops with a diagnostic naming the unsupported construct
      And no Lean artifact is emitted for that module
      Examples:
        | construct                     |
        | Promise.race                  |
        | dynamic property lookup       |
        | unmodeled exception           |
        | uncontracted external service |
        | unsupported mutation          |
        | unsupported library function  |
```

```gherkin
# BDD-F08 — Toolchain: determinism and stable naming (PRD §49; §83, §84 stability)
@phase:pilot @oracle:golden
Feature: Deterministic extraction and stable naming
  The same input repository, toolchain version, and configuration must produce
  byte-identical IR and Lean artifacts, so proofs function as CI regression
  guards rather than churn sources (PRD §49, §82, §83, §84).

  Rule: repeated extraction is byte-identical
    @BDD-S26 @UC-TOOL @cmd:extract @verdict:VERIFIABLE @EV:golden-diff @criticality:high @oracle:golden
    Scenario: Two consecutive extractions of an unchanged repository match exactly
      KPI [KPI-xx]; evidence [GXP-xx]
      Given a pinned repository state and toolchain version
      When extraction runs twice in a clean workspace
      Then both IR and Lean artifacts are byte-identical between the runs

  Rule: generated names do not drift
    @BDD-S27 @UC-TOOL @cmd:extract @verdict:VERIFIABLE @EV:golden-diff @criticality:high @oracle:golden
    Scenario: Generated identifiers are unchanged after an unrelated edit
      PRD §49; KPI [KPI-xx]; evidence [GXP-xx]
      Given a repository with no functional changes
      When extraction is re-run after an unrelated file is touched
      Then every generated identifier in the affected modules is unchanged

  Rule: equivalent programs lower to equivalent models
    @BDD-S28 @UC-TOOL @cmd:extract @verdict:VERIFIABLE @EV:golden-diff @criticality:medium @oracle:golden
    Scenario Outline: Equivalent TypeScript lowers to equivalent IR
      PRD §49 metamorphic property; KPI [KPI-xx]; evidence [GXP-xx]
      Given a TypeScript expression and an equivalent variant <variant>
      When both variants are extracted
      Then the two IR results are equivalent
      Examples:
        | variant                             |
        | alpha-renamed local bindings        |
        | Effect.map written as flatMap+sync  |
        | gen block with reordered pure lets  |

  Rule: serialization round-trips
    @BDD-S29 @UC-TOOL @cmd:extract @verdict:VERIFIABLE @EV:golden-diff @criticality:medium @oracle:golden
    Scenario: IR survives a serialize-parse round trip without meaning change
      PRD §49; KPI [KPI-xx]; evidence [GXP-xx]
      Given an arbitrary supported IR module
      When it is serialized and parsed again
      Then the parsed module is semantically equal to the original
```

```gherkin
# BDD-F09 — Toolchain: negative tests and diagnostics (PRD §48, §80)
@phase:pilot @oracle:golden
Feature: Diagnostics for unsupported and invalid programs
  Failure behavior is tested as carefully as success: every refusal carries a
  diagnostic, a precise location, and a clear reason, never a silently
  incorrect model (PRD §48).

  Rule: every refusal has a location and a reason
    @BDD-S30 @UC-TOOL @cmd:extract @verdict:UNSUPPORTED @EV:diagnostic-log @criticality:high @oracle:golden
    Scenario Outline: Refusing <fixture> reports file, position, and reason
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the negative fixture "<fixture>"
      When extraction runs on it
      Then the diagnostic cites file "<file>" and line <line>
      And the reason mentions <reason>
      And the exit status is non-zero
      Examples:
        | fixture              | file            | line | reason                  |
        | invalid/promise-race | promise-race.ts | 12   | unsupported concurrency |
        | invalid/dyn-lookup   | dyn-lookup.ts   | 7    | dynamic property access |
        | invalid/mutation     | mutation.ts     | 19   | unsupported mutation    |
        | invalid/ext-service  | ext-service.ts  | 4    | service lacks a contract |

  Rule: partial extraction still reports precisely
    @BDD-S31 @UC-TOOL @cmd:check @verdict:PARTIALLY-VERIFIABLE @EV:diagnostic-log @criticality:medium @oracle:golden
    Scenario: Mixed modules enumerate supported and unsupported parts with locations
      KPI [KPI-xx]; evidence [GXP-xx]
      Given a module mixing supported logic with one unsupported call
      When the toolchain processes the module
      Then the report names the supported parts with their proofs
      And the unsupported call is listed with file, position, and reason

  Rule: diagnostics are cataloged and stable
    @BDD-S32 @UC-TOOL @cmd:extract @verdict:UNSUPPORTED @EV:diagnostic-log @criticality:low @oracle:golden
    Scenario: Every emitted diagnostic code has a stable catalog entry
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the diagnostic catalog
      When a negative fixture triggers a diagnostic
      Then the emitted code exists in the catalog with stable text and a remediation hint
```

```gherkin
# BDD-F10 — Toolchain: CI proof gate (PRD §43 step 7; §82; §83)
@phase:pilot @oracle:proof
Feature: CI proof gate
  A proven invariant is a protected CI asset: any change that drops its status
  from PROVEN to UNPROVEN fails the pipeline under mandatory policy; restoring
  the proof re-opens the gate (PRD §82).

  Rule: proven status keeps CI green
    @BDD-S33 @UC-TOOL @cmd:check @verdict:PROVEN @EV:gate-log @criticality:high @oracle:proof
    Scenario: CI allows a merge while all protected invariants remain PROVEN
      KPI [KPI-xx]; evidence [GXP-xx]
      Given a protected invariant registry recording PaymentIdempotency as PROVEN
      When CI verifies the current commit
      Then every protected invariant reports PROVEN
      And the CI gate allows the merge

  Rule: losing a proof fails the build
    @BDD-S34 @UC-TOOL @cmd:check @verdict:UNPROVEN @EV:gate-log @criticality:high @oracle:proof
    Scenario: A commit that turns PaymentIdempotency UNPROVEN is rejected
      PRD §82 mandatory policy; KPI [KPI-xx]; evidence [GXP-xx]
      Given a commit whose refactor breaks the idempotency proof
      When CI verifies the commit
      Then PaymentIdempotency reports UNPROVEN with the offending commit noted
      And the CI gate blocks the merge with a mandatory-policy failure

  Rule: recovery re-opens the gate
    @BDD-S35 @UC-TOOL @cmd:check @verdict:PROVEN @EV:gate-log @criticality:medium @oracle:proof
    Scenario: Restoring the proof restores the gate
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the branch that previously failed the proof gate
      When the developer restores the invariant and CI re-verifies
      Then PaymentIdempotency reports PROVEN
      And the CI gate allows the merge

  Rule: verification status is visible, not buried
    @BDD-S36 @UC-TOOL @cmd:report @verdict:PROVEN @EV:verification-report @criticality:medium @oracle:golden
    Scenario: The status report lists every invariant with its verdict
      KPI [KPI-xx]; evidence [GXP-xx]
      Given a repository with verified and partially verified modules
      When the developer requests the verification status report
      Then every invariant is listed with module, verdict, and proof asset path
      And PARTIALLY VERIFIABLE modules list their contracted and unsupported parts
```

## 5. Automation harness and property-based supplement

### 5.1 Deterministic runner (BDD-D5; report contract BDD-D6)

**BDD-D5 — the runner consumes a fixed per-scenario tag→command binding table; no free-text step parsing.** The feature files are documentation and binding records; the executor is a fixed, code-reviewed table with one entry per scenario ID, each entry composed only from that scenario's §3 anchors (`@cmd`, `@verdict`, `@oracle`, `@EV`). An ID without an entry — or an entry reaching outside the anchor vocabulary — is an inspection defect (BDD-G1). Two IDs may share one entry when a single run evidences both claims; the sharing is recorded in the table (S01+S03 below).

Scope: §5.1 publishes the runner excerpt and the shared-core step-text mapping for the toolchain features (F07–F10); use-case features (F01–F06) carry no command semantics in their step text and bind through the §3 tag→command table (BDD-T5–T7), executed by the same runner primitives. Determinism rules: pinned fixtures, pinned toolchain, fixed seeds, no clock or network. **Exit codes are the only truth**, using artifact 03's classes: 0 pass (proof gate green), 1 extraction/spec/diagnostic failure, 2 proof-gate failure (mandatory policy), 3 toolchain mismatch, 4 contract/config error; an independent `lean check gen/<Module>.lean` second-guesses the proof for `@oracle:proof` scenarios; report.json's top-level `status` and `gate` fields (BDD-D6) must equal `@verdict` and the expected gate. Per @.agents/025-makarius-wenzel.md, verdicts rendered by CI and the editor come from the live proof state, so the gate can never report a stale badge.

```bash
#!/usr/bin/env bash
# tools/bdd/run.sh — deterministic BDD runner (framework-free, BDD-D5).
# Excerpt: the entries below sample the per-scenario tag→command table; the full
# table covers all 36 IDs. Exit codes are the only truth (artifact 03 §3): 0 pass
# (proof gate green), 1 extraction/spec/diagnostic, 2 proof-gate failure,
# 3 toolchain mismatch, 4 contract/config error.
set -euo pipefail
cd "$(dirname "$0")/../.."
FX=fixtures  OUT=.reports/bdd/out  GEN=.reports/bdd/gen
mkdir -p "$OUT" "$GEN"

# Runner contract (BDD-D6): no .diag files — combined stdout+stderr of every command
# is captured to $OUT/<scenario>.log; assertions grep that log or read report.json's
# top-level status/gate fields.
begin()   { S=$1; : > "$OUT/$S.log"; }                                            # one entry per scenario ID
extract() { effect-lean extract "$FX/$1.ts" --out "$GEN" >> "$OUT/$S.log" 2>&1; }  # When "... runs extraction on ..."
check()   { effect-lean check  "$FX/$1.ts" --report "$OUT/report.json" >> "$OUT/$S.log" 2>&1; }  # When "the verifier checks ..."
proof()   { lean check "$GEN/$1.lean" >> "$OUT/$S.log" 2>&1; }                     # Then "... is discharged" — addresses gen/<Module>.lean
verdict() { test "$1" = "$(jq -r .status "$OUT/report.json")"; }                   # Then "the report classifies ... as <V>"
golden()  { diff -u "goldens/$1.lean" "$GEN/$1.lean" >> "$OUT/$S.log" 2>&1; }      # Then "... matches the recorded golden"
diag()    { grep -qF "$1" "$OUT/$S.log"; }                                        # Then "the diagnostic cites <file:line>"
gate_blocks() { test "block" = "$(jq -r .gate "$OUT/report.json")"; }              # Then "the CI gate blocks the merge"
expect_exit() { local want="$1"; shift; local got=0; "$@" || got=$?
  test "$got" -eq "$want" || { echo "BDD FAIL: want exit $want, got $got: $*" >&2; exit 1; }; }

# BDD-S01+S03 (BDD-F01): shared entry, recorded per BDD-D5 — one check run evidences both
# the fresh-charge path (S01) and the universal discharge (S03); proof addresses the module.
begin BDD-S01 && extract payment_service && check payment_service && proof PaymentService && verdict PROVEN
# BDD-S04 (BDD-F01): PRD §44 regression — reordered charge stays UNPROVEN, exit class 2
begin BDD-S04 && extract payment_reordered && expect_exit 2 check payment_reordered && verdict UNPROVEN
# BDD-S23 (BDD-F07): golden fixture still lowers to the recorded structure
begin BDD-S23 && extract effect-gen && golden effect-gen
# BDD-S30 (BDD-F09): refusal carries precise location and reason (ids per artifact 03 §12, e.g. EL3001)
begin BDD-S30 && expect_exit 1 extract invalid/promise-race && diag "promise-race.ts:12" && diag "unsupported concurrency"
# BDD-S34 (BDD-F10): PROVEN -> UNPROVEN under mandatory policy -> gate blocks the merge
begin BDD-S34 && extract payment_reordered && expect_exit 2 check payment_reordered && gate_blocks
```

Step text → command mapping — shared-core excerpt for the toolchain features (F07–F10); the binding of record is always the per-ID table (BDD-D5), and the runner never parses step text. Use-case features (F01–F06) bind through the §3 tag→command table (BDD-T5–T7) into the same primitives; unmapped step text is an inspection defect:

| Gherkin step pattern | Runner command | Pass criterion |
|---|---|---|
| `Given the golden fixture "<name>"` | stage `fixtures/<name>.ts` | file present |
| `When the developer runs extraction on the fixture` | `effect-lean extract <fixture> --out gen/` | exit 0; refusals exit 1, diagnostic on the scenario log |
| `When the verifier checks/proves <module>` | `effect-lean check <fixture> --report out/report.json`, then `lean check gen/<M>.lean` | exit 0; 2 expected for `@verdict:UNPROVEN` |
| `Then the report classifies <module> as <V>` | `verdict <V>` (report.json top-level `status`) | statuses equal |
| `Then … matches the recorded golden structure` | `diff -u goldens/<name>.lean gen/<name>.lean` | empty diff |
| `Then the diagnostic cites file "<file>" and line <n>` | `grep -F '<file>:<n>' $OUT/<scenario>.log` | match |
| `When CI verifies the current commit` | `effect-lean check <repo> --report out/report.json` | exit 0; 2 expected when `@verdict:UNPROVEN` |
| `Then the CI gate allows/blocks the merge` | `verdict <V>` / `gate_blocks` (report.json top-level `gate`) | gate field matches the anchor |

### 5.2 Property-based supplement (BDD-D7)

**BDD-D7 — the PBT supplement is scoped to the toolchain and owned by the FM engineers.** Scope: the extractor, IR, generator, and diagnostics — properties BDD-P1…P6 below; business invariants stay in Gherkin scenarios, and randomized or fuzz content never becomes one (AP4; see the S22 note in §4). Ownership: FM engineers own generators, properties, seeds, and shrinking; a shrunk failure is promoted into the negative-fixture corpus feeding BDD-F09 — the only path a PBT finding takes back into BDD.

Taxonomy per @.agents/085-john-hughes.md; generator/property/shrink architecture per @.agents/084-koen-claessen.md. Fixed seed and iteration count per CI run. Generators may reuse Effect Schema arbitraries (PRD §49).

| ID | Property (PRD §49 unless noted) | Hughes class | Generator | Oracle | Shrink |
|---|---|---|---|---|---|
| BDD-P1 | IR serialize→parse round trip preserves meaning | round-trip | arbitrary IR module | semantic equality | smallest differing module |
| BDD-P2 | generated identifiers stable across runs | invariant | repo snapshot + unrelated edit | identical name maps | minimal edit |
| BDD-P3 | equivalent TypeScript lowers to equivalent IR | metamorphic | alpha-equivalent pairs, desugarings | IR equivalence | smaller pair |
| BDD-P4 | supported constructs never emit malformed Lean | invariant | valid programs over supported grammar | `lean check` exit 0 | offending construct |
| BDD-P5 | Effect execution result equals Lean model result (§46) | oracle | arbitrary inputs for supported programs | cross-implementation comparison | failing input |
| BDD-P6 | every diagnostic carries file, line, reason (§48) | invariant | negative corpus + input mutants | diagnostic schema check | minimal mutant |

State-machine PBT of the Effect fiber runtime (Claessen/Hughes 2009 pattern) is acknowledged but deferred with the concurrency semantics per PRD §15; it is not specified here.

## 6. Traceability skeleton

Integration cross-links URS→FR→DS→BDD→KPI→Evidence; `[KPI-xx]`/`[GXP-xx]` resolve there. Proof-obligation names are provisional and owned by the architecture artifact's naming scheme. Toolchain rows (BDD-S23–S36) carry the `@UC-TOOL` use-case anchor (BDD-T2) alongside their PRD requirement sections.

| Scenario | PRD | Proof obligation / oracle | KPI | Evidence |
|---|---|---|---|---|
| BDD-S01 | §11.1 | `PaymentIdempotency.one_charge_per_id` (fresh path) (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S02 | §11.1 | `one_charge_per_id`: no extra charge on repeat (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S03 | §11.1, §43 | universal form of `one_charge_per_id` (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S04 | §44, §82 | counterexample obligation; PROVEN→UNPROVEN transition (proof) | [KPI-xx] | [GXP-xx] EV:gate-log |
| BDD-S05 | §83 | proof stability under harmless refactor (proof) | [KPI-xx] | [GXP-xx] EV:gate-log |
| BDD-S06 | §12 | `Transfer.post_balances` (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S07 | §12 | `Transfer.conservation` + `balances_nonneg` (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S08 | §12 | `Transfer.preconditions_reject` (typed failure) (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S09 | §12 | conservation over transfer sequences (induction) (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S10 | §13 | `Auth.success_implies_permission` per role (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S11 | §13 | typed denial + no side effects on denial (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S12 | §13 | universal `successful(O(u)) → permission(u,P)` (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S13 | §13 | revocation effective for subsequent operations (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S14 | §14 | `StateMachine.valid_step` per legal edge (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S15 | §14 | no illegal edge reachable (Settled→Pending, …) (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S16 | §14 | every reachable state valid (inductive relation) (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S17 | §15 | acquire→use→release exactly once (happy path) (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S18 | §15 | release on failure/early-exit paths (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S19 | §15 | `acquire_implies_release` universal (proof) | [KPI-xx] | [GXP-xx] EV:invariant-report |
| BDD-S20 | §16 | schema agreement, valid payloads (differential) | [KPI-xx] | [GXP-xx] EV:differential-log |
| BDD-S21 | §16 | schema agreement, invalid payloads (differential) | [KPI-xx] | [GXP-xx] EV:differential-log |
| BDD-S22 | §16 | runtime-vs-model agreement over generated corpus (differential; cf. BDD-P5) | [KPI-xx] | [GXP-xx] EV:differential-log |
| BDD-S23 @UC-TOOL | §43, §47 | golden fixture set lowers to recorded shapes (golden) | [KPI-xx] | [GXP-xx] EV:golden-diff |
| BDD-S24 @UC-TOOL | §80 | graduated classification (PARTIALLY VERIFIABLE) (report) | [KPI-xx] | [GXP-xx] EV:verification-report |
| BDD-S25 @UC-TOOL | §48 | refusal with diagnostic, never silent model (golden + diagnostic) | [KPI-xx] | [GXP-xx] EV:diagnostic-log |
| BDD-S26 @UC-TOOL | §49, §11.7, §13.9, §83 | byte-identical determinism of IR/Lean output (golden) | [KPI-xx] | [GXP-xx] EV:golden-diff |
| BDD-S27 @UC-TOOL | §49, §84 | stable generated identifiers across runs (golden) | [KPI-xx] | [GXP-xx] EV:golden-diff |
| BDD-S28 @UC-TOOL | §49 | equivalent TS lowers to equivalent IR (metamorphic) (golden) | [KPI-xx] | [GXP-xx] EV:golden-diff |
| BDD-S29 @UC-TOOL | §49 | IR serialize/parse round trip (golden) | [KPI-xx] | [GXP-xx] EV:golden-diff |
| BDD-S30 @UC-TOOL | §48 | diagnostic carries file:line + reason, non-zero exit (diagnostic) | [KPI-xx] | [GXP-xx] EV:diagnostic-log |
| BDD-S31 @UC-TOOL | §80 | partial report lists supported/unsupported with locations (diagnostic) | [KPI-xx] | [GXP-xx] EV:diagnostic-log |
| BDD-S32 @UC-TOOL | §48 | diagnostic catalog entries stable (diagnostic) | [KPI-xx] | [GXP-xx] EV:diagnostic-log |
| BDD-S33 @UC-TOOL | §82 | gate green while all protected invariants PROVEN (gate) | [KPI-xx] | [GXP-xx] EV:gate-log |
| BDD-S34 @UC-TOOL | §82 | PROVEN→UNPROVEN blocks merge (mandatory policy) (gate) | [KPI-xx] | [GXP-xx] EV:gate-log |
| BDD-S35 @UC-TOOL | §82, §83 | restored proof re-opens the gate (gate) | [KPI-xx] | [GXP-xx] EV:gate-log |
| BDD-S36 @UC-TOOL | §80, §43 | status report lists every invariant + verdict (report) | [KPI-xx] | [GXP-xx] EV:verification-report |

## 7. Anti-patterns

What must never become a BDD scenario in this program:

| ID | Anti-pattern | Why forbidden | Where it belongs instead |
|---|---|---|---|
| BDD-AP1 | "Proving the verifier" via scenarios (kernel soundness) | circular; the kernel is the trusted base | kernel docs; formal meta-theory |
| BDD-AP2 | Use-case scenarios asserting generated artifact text | pins implementation; churns on harmless refactors (PRD §83) | golden tests (§47; BDD-F07/F08) |
| BDD-AP3 | Tautologies: `Then the command exits 0` with no business observable | gates nothing; false confidence | KPI probe scripts, not BDD |
| BDD-AP4 | Exploratory, fuzz, or randomized content as scenarios | non-deterministic; neither evidence nor regression value | PBT supplement (BDD-P1…P6) |
| BDD-AP5 | Performance/latency acceptance inside scenarios | measured, not asserted (PRD §50) | KPI dashboards with thresholds |
| BDD-AP6 | Sibling scenarios differing only by data | table bloat; inflated scenario counts | `Scenario Outline` + `Examples` |
| BDD-AP7 | Unbound or aspirational scenarios inside the gate | a gate that can lie is worse than no gate | `@phase:future`, excluded until bound (BDD-T3/T5) |
| BDD-AP8 | Logic in step definitions / a Turing-complete runner | the runner becomes a second program to verify | fixed step map (BDD-D5); logic in tool code |
| BDD-AP9 | Concurrency scenarios before sequential semantics are stable | PRD §15 defers them explicitly | later phase, after the §15 prerequisite lands |

## 8. Open integration points

- `[KPI-xx]` (36 scenario rows above) resolve against the KPI artifact's registry; `[GXP-xx]` and `EV:*` numbering against the GxP artifact, which also owns the `EV:inspection-record` template.
- `@cmd:` verbs are final per artifact 03 §3.1 (`init`, `extract`, `check`, `report`, `prove`, `contract`); diagnostic ids (e.g. `EL3001`) are owned by artifact 03 §12 and bound by BDD-S32.
- The BDD-G1 inspection checklist and defect-log format should be ratified jointly with the GxP artifact so inspection records satisfy ALCOA+ from day one.
- CI timing watch (PRD §50 intent; AP5): scenario wall-clock and proof-budget trends are watched on the KPI dashboards, never asserted inside a scenario — §50 is deliberately not a bindable feature-file anchor.
