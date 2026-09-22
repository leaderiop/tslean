# 05 — Implementation vs Spec Conformance & Gap Detection

> **Document ID:** HARNESS-05-IMPL · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

## 1. Purpose and inputs

This stage is where the program earns or forfeits its normativity claim. Stages 01–04 produce intent, specs, scenarios, and tests; this stage answers the only question that matters at merge time: **does the thing that landed agree with the thing that was specified — and if not, which one is the defect?** The stage covers four conformance mechanics (exports↔overview, fence compilation, verdict↔report, golden stability), the proof side of implementation (obligations, gate, axioms, correspondence), and the review protocols that catch the gaps no checker can.

**Inputs** (all read 2026-09-22):

| Input | What this stage takes from it |
|---|---|
| `../qadi/AGENTS.md` §11–12, §15 | Normativity rule verbatim; fence-language discipline; "gated, not remembered" |
| `../qadi/spec/README.md` (Document history) | CCR-QD-034/035/058/059/068/074/075/077 — the failure archaeology this stage exists to prevent |
| `../qadi/spec/process/definitions-of-done.md` | 24-step merge gate; per-change checklist; "what done excludes" |
| `../hex-di/spec/tooling/playground/verifications/final-verification.md` + `tasks.md` | Implementation review as gap detection; spec-pointer task convention |
| `.reports/council/04-bdd-strategy.md` §4–5 | BDD-G2, BDD-D6, BDD-F10, scenarios S05/S27 |
| `.reports/council/06-gxp-assurance.md` §5, §7, §8, §12 | Kernel trust + correspondence ladder; CAPA/impact assessment; change-control pipeline; not-claims |
| `.reports/council/07-specs-docs-authoring.md` §6, §8, §9 | SPD-C1 checker inventory, SPD-F5 golden protocol, SPD-G3 PR-flag routing |
| `.reports/council/05-kpis-metrics.md` | KPI-05, KPI-15, KPI-19, KPI-C4 |
| Personas | @.agents/036 (Leroy), 040 (Klein), 042 (Jung), 055 (Floyd), 071 (Roșu), 072 (Park), 086 (Verlaguet), 100 (Humphrey) |

### 1.1 The case that defines this stage: the fail-open endpoint

The single most instructive artifact in either precedent repo is a pair of CCR entries recording a security defect that **every gate passed**. The narrative, reconstructed from `../qadi/spec/README.md` (CCR-QD-058, CCR-QD-059, and the CCR-QD-108 retrospective note):

| Question | Answer from the record |
|---|---|
| **What shipped?** | `@qadi/http` — a package whose entire purpose was enforcing authorization at the HTTP boundary — shipped with **(1) an unannotated endpoint that was served**: an endpoint annotated with neither `RequiredPermission` nor `PublicEndpoint` was silently allowed for three revisions, and `PermissionRegistry`'s `/__permissions` route shipped unguarded by default (BEH-QD-180). **(2) A fail-open `guard` in `@qadi/core`**: `Qadi.ts` passed `resource` to the handler and ran `enforce(policy, options)` with `options.resource`, which no caller set — so `guardRoute`'s central parameter was authorization-inert. A `ResourceRef` resolved to `undefined`, and `neq` against `undefined` is `true`, so a `hasAttribute("homeTenant", neq(resource("tenant")))` policy served a subject whose home tenant *was* the resource's. A test asserted the first defect's behavior was correct. |
| **Why did no gate catch it?** | The package was born into a normative vacuum: it shipped under ADR-QD-036 with **no `spec/behaviors/` entry, no BEH-QD identifiers, and no traceability rows** — it "entered the chain at the Decision link, so nothing normative sat between the ADR's prose and the code" (CCR-QD-059). The spec gates (traceability, registries, doc examples) all check documents *against each other*; with no behavior document in the chain, every gate was vacuously green. The behavioral test suite passed because a test *pinned the wrong behavior as correct*. Neither defect was visible from the HTTP package, and both were found by a later **manual read of the code against the ADR** — the one check that existed only because someone did it. |
| **What prevents it here?** | IMPL-P2: a capability cannot enter the codebase ahead of its normative layer — new public surface requires behavior doc + invariant + traceability rows in the **same change**, and review asks "what normative statement does this code answer to?" before "is the code right?". IMPL-P1 makes code↔spec disagreement a defect *by definition*, so the manual read becomes a standing review duty instead of an act of heroism. IMPL-P6's impact machinery plus the mutation gate over enforcement packages (qadi later added `stryker.http.mjs` precisely because of this shipped fail-open, CCR-QD-108) close the detection half. |

Everything else in this document is a generalization of that lesson: **a conformance check can only fail when there are two things to compare. The stage's first job is making sure the second thing always exists.**

### 1.2 Stage boundaries

| This stage owns | This stage does NOT own |
|---|---|
| Conformance of landed code against `spec/`; the same-change rule at merge time | Writing the specs themselves (`../06-docs-writing/README.md` and stage 02 own authoring) |
| The proof-side merge controls: gate, axiom audit, impact assessment | Scenario authoring and the Fagan inspection gate (stage 04 / stage 03; BDD-G1 precedes automation) |
| Golden update protocol, verdict↔report equality, claims-of-absence registration | The BDD runner contract itself (artifact 04 §5.1 is the design record; this stage operates it) |
| Implementation review as gap detection (final-verification deliverable) | Phase-gate audits and UAT validation (stage 03 and `../10-cross-cutting/change-control.md`) |
| Proof-maintenance measurement *inputs* (logs, triage classifications) | KPI thresholds and catalog governance (`../10-cross-cutting/measurement.md`; artifact 05 owns the registry) |

## 2. Practices

### IMPL-P1: Treat `spec/` as normative — code follows it, and any disagreement is a defect

**Grounding.** qadi states the rule in one breath: "`spec/` is normative. Code follows the spec, not the reverse. Changing public behavior means updating the behavior doc, the invariant, and the traceability matrix in the same change" (`../qadi/AGENTS.md` §11). Its master index makes the disagreement clause explicit: "This specification is **normative**. Code follows it; where they disagree, one of them is a defect" (`../qadi/spec/README.md`). Artifact 07 generalizes it into the precedence chain (SPD-A2): exactly one location is authoritative for each fact; duplicates fail `check-registries`.

**Mechanism.**
- The **same-change rule** is the unit of work, not an aspiration: a PR that changes public behavior without its behavior doc, invariant entry, and traceability row is incomplete *as a PR*, regardless of whether its code is correct. qadi's per-change checklist (`definitions-of-done.md`) is the working form: behavior doc → invariant naming its enforcement mechanism → ADR when a real alternative existed → traceability + registry entries.
- **Direction of authority resolves the ambiguity** the fail-open case leaves: when code and spec disagree, you do not get to pick which is "right" ad hoc. The default is that the *code* is the defect; only a spec-approval event (IMPL-P7) may conclude the spec was wrong — and that is a signature event with its own record.
- Sibling wiring: matrix mechanics in `../10-cross-cutting/traceability.md`, doc-side authoring rules in `../06-docs-writing/README.md`.

**Precedent.** The rule is what makes qadi's CCR register read as a *defect* log rather than a changelog: CCR-QD-068 ("auditing the five remaining screens found three of their recorded gaps were already closed — `02-screens.md` had not been told, and would have sent an implementer to build five things where one was needed") and CCR-QD-061 ("marking a gap in markdown records a problem; it does not fix one") are both same-change-rule violations caught by audit instead of by process.

### IMPL-P2: Ship the behavior doc before the capability — never leave a normative vacuum

**Grounding.** The fail-open case study (§1.1) is the complete argument: CCR-QD-059's diagnosis is not "the code was wrong" but "the code was wrong *and nothing in the repository structure could have noticed*". qadi later closed the class structurally — `stryker.http.mjs` exists because `@qadi/http` "is the one package in that family with a *shipped* fail-open defect on record" (`definitions-of-done.md`, step 21 note).

**Mechanism.**
- Every new public package, endpoint, CLI surface, or exported abstraction lands **with** its behavior document, BEH-/INV-class identifiers, and traceability rows — the chain entry point is the Behavior link, never the Decision link.
- Review checklist question, in order: (1) *what normative statement does this code answer to?* (2) does that statement have an invariant and a test/proof? (3) only then, *is the code a faithful implementation?* If (1) has no answer, the PR is missing scope, not just documentation.
- "Proposed" ≠ shipped: a Proposed ADR "may not be cited as evidence of behavior" (`../qadi/spec/README.md`, ADR lifecycle). Implementation status moves the ADR to Accepted only "when the capability shipped with its behaviour, invariant and scenario".

### IMPL-P3: Conform exports to the overview table — the API surface is gate-checked, not remembered

**Grounding.** qadi's `spec/overview.md` drifted **twice in one session**: CCR-QD-025 fixed it, and "six commits later it was missing ten exports and the whole `@qadi/promise` package, while BEH-QD-042 had gone from 'four services' to 'five' when there were six" (CCR-QD-034). The CCR draws the process conclusion explicitly: "Two occurrences in one working session is not an oversight but a property of the process — nothing connected an export to its documentation". The third fix was a gate (`check-api-surface.mjs`, merge gate 13), which caught **94 drifts on its first run**.

**Mechanism.**
- Conformance direction is bidirectional: every export of every public package must be named in the overview table, and every name in the tables must be a real export (qadi adds: every package in its Packages table).
- **Omission with a reason is legal; silent omission is not** — qadi's "Not listed above" table (`AGENTS.md` §15: "to leave an export out of the tables, put it in that document's 'Not listed above' table with a reason").
- Cost placement: the check runs in milliseconds ahead of the 90-second mutation gate, so drift fails before anything expensive starts (`definitions-of-done.md` step-13 note).

### IMPL-P4: Compile every runnable example — the fence language is load-bearing

**Grounding.** qadi's fence rule (`AGENTS.md` §12): ` ```typescript ` is a **runnable example** — extracted, compiled, and it "must import what it uses and must type-check against the real API"; ` ```tsx ` compiles the same way; ` ```ts ` is a **reference-only fragment**, never compiled. The failure that justifies the strictness is CCR-QD-077: AGENTS.md §2's own example "carried `resolve(attribute, resource?)` and omitted `name` — a signature no version of this library has had", and it "was noticed four separate times before anyone changed it", because AGENTS.md lives outside `spec/` and its `ts` fences are reference material nothing compiles. The predecessor repo was worse: "every README example called a signature that no longer existed — which is worse than no documentation, because readers and models pattern-match against it" (§12).

**Mechanism.**
- Prefer `typescript` wherever an example can be made to compile (qadi's stated default); a `ts` fence is a *claim that this is reference material*, checked at review, not a hiding place.
- Runnable examples must import what they use — no implicit ambient context — because the compile environment is the reader's environment.
- Fences carrying the §2-example class of defect are found by *compilation*, which is why artifact 07 keeps `check-doc-examples` in the checker inventory (SPD-C1 #4) rather than in style guides. Checker catalog: `../20-appendices/checker-catalog.md`.

### IMPL-P5: Pin verdicts to reports — the runner's word and the report's word must agree

**Grounding.** BDD-D6 (artifact 04 §5.1): `report.json`'s top-level `status` and `gate` fields must equal the scenario's `@verdict:` / gate anchor; the runner asserts `verdict <V>` and `gate_blocks` by reading the report, and "exit codes are the only truth" (classes: 0 pass, 1 extraction/spec/diagnostic, 2 proof-gate failure, 3 toolchain mismatch, 4 contract/config). Artifact 07 makes it a standing checker (`check-verdicts.mjs`, SPD-C1 #6). The anti-type is CCR-QD-075's meta-lesson: qadi's DoD *table* drifted from the gates actually run in both directions at once — a Stryker run performed but unlisted, and eight references naming a step number two off after an insertion (CCR-QD-048 renumbering) — plus step 17 "running untabled since CCR-QD-067", which "misled a reader of this repository into reporting a devtools-only score as the whole picture".

**Mechanism.**
- For every scenario executed by the runner: report `status` == `@verdict`, report `gate` == gate anchor. A mismatch is a toolchain defect (class 3), not a test failure.
- **The table that describes the gate is itself gated** (`check-dod-table.mjs`): "the table must be the commands `pnpm check` runs, in order, and a 'gate N' anywhere must name the command it means so the number can be checked" (`AGENTS.md` §15). Name the script, not just the number.
- **A claim that CI does X is true exactly when X is in `pnpm check`** — before CCR-QD-036 there was no CI at all and six documents said there was (CCR-QD-035: "six documents claimed runnable examples were 'type-checked in CI' and there is no CI"). Check the workflow before writing the words.

### IMPL-P6: Run impact assessment on every change — source → IR nodes → theorem closure

**Grounding.** PRD §112: `payment.ts modified → affected IR nodes → affected theorem dependencies → proofs rechecked`, with the eventual display "12 proofs unaffected / 2 regenerated / 1 failed". Artifact 06 §8 puts impact analysis as the *first* station of the change pipeline — before review triage, before policy evaluation — and its CAPA record format carries the triple as fields (`sourceChange`, `affectedIrNodes`, `theoremDependencies`, artifact 06 §7).

**Mechanism.**
- The dependency chain is mechanical because the extractor maintains obligation provenance: source hash → IR nodes → generated model → theorem names. A changed source resolves to the set of obligations whose provenance chain intersects the diff; that set is the re-verification scope (artifact 06 §8 rule 1: the PR summary states `N proofs unaffected / M regenerated / K failed`).
- **PR flags (PRD §115)** are declared, not inferred: `Specification changed: YES/NO · Contract changed: YES/NO · Proof changed: YES/NO · Generated model changed: YES/NO`. They route approval (artifact 06 §8: spec/contract changed → dual approval + spec-approval record; proof/implementation only → standard review) and they feed the KPI-13/KPI-25 measurement story. Artifact 07 (SPD-G3) routes them mechanically via CODEOWNERS: any diff under spec behaviors/invariants/URS requires the spec-approver review.
- Contract changes never silently validate dependent proofs (PRD §117; artifact 06 §8 rule 4): `PaymentGateway v1` idempotency cannot be cited under `v2`'s 24-hour guarantee.

### IMPL-P7: Treat spec-weakening as a signature event, never a fix path

**Grounding.** PRD §116 names the dangerous workflow: *implementation fails proof → weaken specification → proof succeeds* — "changing a theorem to make it easier to prove is materially different from improving the implementation" (§115). Artifact 06 carries it as FMEA row **GXP-FM-10** (S=9, "invariants silently hollowed out", cause: schedule pressure, proof gaming) with mitigation: critical spec change ⇒ dual approval + CAPA record (**GXP-AT-09**), spec-diff highlighted in the verification summary. Artifact 06 §7 adds the closure rule that gives the event teeth: a PROVEN→UNPROVEN transition on a `critical` invariant "can never be closed by policy edits"; closure requires (a) implementation fix + kernel re-acceptance, or (b) a *specification* change processed as a spec-approval event with its own CAPA record.

**Mechanism.**
- The §115 `Specification changed: YES` flag is the tripwire. When the same PR contains both an implementation change and a spec change, review must answer **why the spec changed** in the PR description — alignment with a revised business requirement (legal, §111 trigger), or accommodation of the implementation (the §116 anti-pattern, escalate).
- Escalation is a *record*, not a frown: critical spec change → dual approval + CAPA + spec-diff in the verification summary; the CAPA register is where the pattern becomes visible across PRs (artifact 06 §7 trigger list includes "spec drift" as a root-cause category).
- qadi's house-style budgets (CCR-QD-039's `SWITCH_BUDGET`: a rule claiming two exceptions when there were four, "enforced by memory alone") are the same discipline applied to implementation rules — declared, counted, failing in both directions. Weakening anything normative means editing the declaration, never the enforcement.

### IMPL-P8: Emit per-edge proof obligations from the IR — obligations are generated, not remembered

**Grounding.** @.agents/055-robert-w-floyd.md: Floyd "attached a proof obligation to each edge of a program's flowgraph — literally the mechanism by which the Effect IR compiler will emit per-statement obligations". PRD §34: "the extractor/compiler should generate explicit proof obligations". This is what makes IMPL-P6's closure mechanical: if every IR edge carries an obligation name, the source→IR→theorem mapping is bookkeeping, not archaeology.

**Mechanism.**
- The extractor emits one obligation per IR edge (per Floyd 1967), each with provenance (source range, IR node ids) and a discharge channel: standard tactic battery, hand-authored proof, or contract assumption.
- Discharge stats are measured, not assumed: KPI-17 (obligation auto-discharge rate) reads `lean-check` provenance; "manual = any hand-written step beyond the battery" (`.reports/council/05-kpis-metrics.md`).
- Universal claims in specs are stated as *every-execution* claims precisely so they decompose into per-edge obligations rather than tested instances (artifact 07 SPD-T3; the Lamport/Hoare formulation).

### IMPL-P9: Enforce the proof gate — PROVEN→UNPROVEN blocks merge, and recovery re-opens the loop

**Grounding.** PRD §82: "a previously proven invariant should become a protected CI asset"; a PROVEN→UNPROVEN transition "should fail CI under a mandatory policy" — proof functions as a regression guard. BDD-G2 (artifact 04 §2) blocks merges that drop any protected invariant; BDD-F10's scenario (BDD-S34) runs it end-to-end: reordered charge stays UNPROVEN, exit class 2, `gate_blocks` reads the report's gate field. Artifact 04 §2 also fixes the recovery semantics: an UNPROVEN verdict "re-enters the ritual as a *business* question — code change or spec change — never as a silent proof patch."

**Mechanism.**
- The gate compares current proof status against the release baseline; the per-PR count of gated invariants that lost a proof must be 0 (**KPI-C4**, consuming `metrics/proof-regressions.json`).
- On regression: merge blocked under mandatory policy; deviation record auto-opened (artifact 06 §7 — "the regression *is* a deviation record"); claims quarantined; recovery path chosen deliberately (fix code → kernel re-accepts, or spec-approval event per IMPL-P7).
- Regression evidence precedes the fix: a claimed-regression scenario has its failing log committed under `evidence/` before the fix merges (SPD-C1 #11; ALCOA+ contemporaneous, see `../10-cross-cutting/evidence-gxp.md`).

### IMPL-P10: Keep the axiom base honest — kernel acceptance, not toolchain reports, is the claim

**Grounding.** Artifact 06 §5 fixes the kernel-trust conditions: pinned kernel version; "`#print axioms` on every PROVEN theorem must resolve only to the approved base" (Appel: "state soundness relative to a small axiom base"); no `sorry`/`native_decide`-class escapes in `critical` proofs. The approved base is exactly `propext`, `Classical.choice`, `Quot.sound`, version-controlled (KPI-19). And the honesty boundary is **GXP-NB-01**: PROVEN = kernel-checked theorem about the *generated model* — the kernel-checks-vs-toolchain-reports distinction is "preserved in every artifact", with copy-text wording where a reader could misread it (SPD-G5).

**Mechanism.**
- `axiom-audit` runs in CI per PR (**KPI-C1**: count of gated proofs whose axioms fall outside the approved base = 0, absolute, fail-closed from P0). A waiver is a signed TCB deviation record, not a lint suppression.
- Reports, docs, and client decks carry the NB-01/NB-02 wording verbatim where "verified" could be over-read (GXP-FM-05's compensating control); the not-claims list is mandatory, see `../10-cross-cutting/evidence-gxp.md`.
- Toolchain (elaborator, tactics, Mathlib) is explicitly *untrusted for soundness* — output the kernel re-checks (artifact 06 §5, GXP-SQ-02) — so "the tool said so" is never evidence-class language.

### IMPL-P11: Climb the correspondence ladder explicitly — claim level matches evidence level

**Grounding.** PRD §29 defines three increasing levels; artifact 06 §5 adopts seL4 as the existence proof: a three-level refinement claim — abstract spec → executable spec → implementation — "machine-checked and repository-organized for external audit" (@.agents/040-gerwin-klein.md, whose `l4v` repository practice is the template for organizing `proof/`). Leroy supplies the composition method (@.agents/036-xavier-leroy.md): per-pass simulations that compose into whole-program correspondence, with "validated vs fully-verified passes as a cost/assurance dial". The honesty constraint is **GXP-NB-02**: `property(model(program))` ≠ `property(actual_runtime(program))` until correspondence is established to the claimed level.

**Mechanism.**
- Every report states its correspondence level; `critical` claims may not close on Level-1-only evidence (artifact 06 §14 open point; PQ closure bar).
- Each TS→IR and IR→Lean pass carries either a proved simulation or a run-time **validator** (Leroy's dial) — declared per pass, so the composite claim is computable.
- Correspondence-level coverage is watched against claim tier (**GXP-TP-03**): crossing the threshold suspends affected claims and downgrades report wording — a measurement event, not a judgment call.

### IMPL-P12: Differentially test the model against the runtime — the oracle is executable

**Grounding.** PRD §46: compare Effect execution against Lean-model execution "for generated test cases"; "this does not itself establish mathematical soundness, but it is strong engineering evidence for semantic alignment". The precedents are exact: @.agents/072-daejun-park.md's KJS — an executable JavaScript semantics "validated against **2,782** ECMAScript core tests — same playbook for validating a TS/Effect semantics"; @.agents/042-ralf-jung.md's Miri — an IR interpreter as ground-truth differential oracle, plus model-derivation-by-testing for pinning semantics. Roșu (@.agents/071) supplies the architecture: one operational semantics yielding interpreter, verifier, and model checker.

**Mechanism.**
- BDD-P5 (artifact 04 §5.2) is the property form: Effect execution result equals Lean model result over arbitrary inputs for supported programs, oracle = cross-implementation comparison, shrink = failing input.
- A shrunk differential failure promotes into the negative-fixture corpus plus a named scenario — never a loosened property (SPD-F4 promotion rule).
- qadi runs the same pattern *inside* BDD: its `Bridge.ts` `agreesWith` "runs two interpreters over one tree and compares them inside every scenario" — the invariant as a scenario, not a belief (SPD-B3).
- Differential results feed the translator-defect SPC chart (**KPI-21**): out-of-control signals block tool releases (KPI-C5), because a drifting translator is a toolchain defect, not noise.

### IMPL-P13: Goldens change by protocol, not by hand

**Grounding.** SPD-F5 (artifact 07 §8): "goldens change only via `pnpm fixtures:update <name>`, which regenerates **and** prints the diff for the PR description; a golden diff inside an unrelated change is a review defect." This enforces PRD §47's golden-fixture discipline (TypeScript input → expected IR → expected Lean structure → expected proof outcome → expected diagnostics) at the point where goldens would otherwise rot silently.

**Mechanism.**
- Golden scenarios (BDD-S23–S29) diff recorded structures; byte-identical determinism is its own scenario (BDD-S26), stable generated identifiers another (BDD-S27 — an unrelated edit must not rename anything, PRD §49/§84).
- The update command is the *only* sanctioned write path, and the printed diff is the review artifact: reviewers approve semantic movement of recorded structure, not hand-edits to expected files.
- Rationale to keep at hand: an unrelated-change golden diff is how an unintended semantic change smuggles through review wearing an expected-update costume.

### IMPL-P14: Review implementation as gap detection — the final-verification protocol

**Grounding.** hex-di's `spec/tooling/playground/verifications/final-verification.md` is a review *deliverable*, not an email: header (Spec, Date, Verifier, **Status: Passed with Issues**), Executive Summary, then numbered sections — Tasks Verification (all 38 tasks across 8 phases, each with what landed), Documentation Verification, Roadmap Updates, Test Suite Results (206/206 playground; 140/141 devtools-ui with the one failure *named, dated, and argued unrelated* — "pre-existing theme token value mismatch, unrelated to the playground implementation"), E2E verification (five browser tests with screenshot paths), Architecture Verification (component hierarchy verified via source, execution pipeline verified via E2E, key implementation files listed). Its tasks file makes the review cheap by construction: every task cites `**Spec:** <file> Section N` (hex-di `tasks.md`), so task↔spec↔test traceability is a lookup, not an investigation. qadi supplies the gap-detection payoff: CCR-QD-068's audit found three recorded gaps already closed — the spec "would have sent an implementer to build five things where one was needed."

**Mechanism.**
- End-of-phase (or end-of-spec) review walks four correspondences: **tasks ↔ spec ↔ tests ↔ architecture**, recording each with evidence paths — and records *incomplete items* rather than quietly absorbing them. Status vocabulary is three-valued: Passed / Passed with Issues / Failed.
- Review is bidirectional gap detection: gaps the spec claims that code closed (CCR-QD-068), code that shipped with no spec behind it (CCR-QD-059), and claims that three increments made false (CCR-QD-074: "seven false claims in `spec/devtools-spec/`, all of them made false by the three increments immediately before").
- "Marking a gap in markdown records a problem; it does not fix one" (CCR-QD-061) — findings route to code or to the deviation register, never to a doc-only note claiming resolution.

### IMPL-P15: Classify refactors, measure proof-maintenance cost, and triage verifier findings

**Grounding.** PRD §83 sets the resilience target and its failure mode in two lines: good — "small implementation refactor → generated model changes → theorem remains provable with little/no maintenance"; bad — "small TypeScript refactor → dozens of proofs require manual rewriting"; "proof maintenance must therefore be a dedicated KPI". Humphrey supplies the measurement discipline (@.agents/100-watts-s-humphrey.md): PSP showed engineers can measure their own defect injection/removal — proof-repair cost is tracked "per commit in Effect Lean's CI" from **contemporaneous logs, never recall** (KPI-05; hours from contemporaneous log + CI timer delta). Verlaguet supplies the triage culture (@.agents/086-julien-verlaguet.md): an industrial analyzer lives or dies by "which reports matter".

**Mechanism.**
- Proof-maintenance cost per commit: KPI-05 (median/p75/p90 engineer-hours to restore proofs; p90 ≤ 2.0× P0 median provisional threshold), fed by breakage events with obligation provenance plus the developer's PSP log.
- Proof churn: KPI-15's ratios — r1 = proofs modified ÷ production PRs, r2 = proof lines changed ÷ code lines changed; **r2 > 1.0 sustained 30 days triggers architecture review** (spec/model coupling is wrong; fix the coupling, not the proofs).
- Verifier-finding triage is a counted discipline, and qadi's mutation sweep is the model (CCR-QD-037): 157 survivors read → **62** `StringLiteral` (surviving is correct — reason wording), **52** logic-affecting with **one real gap** (`fieldMatch`'s `isObject` conjunction that every existing test agreed with by accident), **two** that were the auditor's own reproduction errors. Triage outcomes are classified (correct-survival / real-gap / reviewer-error) because each class has a different corrective action.
- Refactor classes map to expected proof cost: renames/reformatting → zero (BDD-S05: "renaming a local variable does not break the proof", §83); control-flow-equivalent rewrites → regenerated obligations, no hand-edits (PRD §84: `Effect.succeed(x).pipe(Effect.map(f))` ≡ `Effect.succeed(f(x))`); semantic changes → new obligations via change control. Cost outside its class is the KPI-05/15 signal.

## 3. Machine enforcement

**One gate, appended checkers.** All conformance checks compose into `pnpm check`; CI runs that and nothing else (SPD-C2, qadi CCR-QD-036). Numbering is append-only because docs cite gate numbers (SPD-C5). Full checker catalog: `../20-appendices/checker-catalog.md`.

### 3.1 Conformance checklist: artifact type → check → gate

| Artifact type | Conformance check (both directions unless noted) | Gate |
|---|---|---|
| Public export / package surface | Every export named in `spec/overview.md`; every table name a real export; omissions in the "Not listed above" table **with reason** | `check-api-surface` |
| Runnable doc example (` ```typescript `/` ```tsx ` fence) | Compiles against the real API; imports what it uses | `check-doc-examples` |
| Reference fence (` ```ts `) | Never compiled; review-verified as reference-only (the CCR-QD-077 lesson: this class is otherwise unpoliced) | review duty (IMPL-P4) |
| Scenario verdict / gate field | `report.json` `status`/`gate` == scenario `@verdict`/gate anchor | `check-verdicts` |
| DoD/gate table | Table == commands `pnpm check` runs, in order; "gate N" cites its command | `check-dod-table` |
| Claim that something is absent | Registered in the claims-of-absence table with the reason it still holds (qadi's devtools-spec rule, CCR-QD-074/075) | `check-devtools-claims` (adopt as claims-of-absence) |
| Behavior doc / invariant / traceability row | RTM rows resolve both directions; registries match disk; PR-flagged spec diffs route to spec-approver | `check-traceability` + CODEOWNERS (SPD-G3) |
| Golden fixture | Diff vs recorded structure empty; updates only via `fixtures:update` with printed diff in PR (SPD-F5) | golden scenarios (BDD-S23–S29) in suite |
| Generated model claim | Lean kernel acceptance; `#print axioms` ⊆ approved base (`propext`, `Classical.choice`, `Quot.sound`); no `sorry` in `critical` | `lean check` + `axiom-audit` (KPI-19 / KPI-C1) |
| Protected proof status | Proof-regression count vs release baseline = 0; transition evidence committed before fix | proof gate (KPI-C4 / BDD-F10) |
| Spec change (critical tier) | Dual approval + CAPA + spec-diff in verification summary (GXP-AT-09, GXP-FM-10) | approval routing, human |
| Impact assessment | `sourceChange → affectedIrNodes → theoremDependencies` recorded for changed gated sources; PR summary states N/M/K (PRD §112) | `proof-regression` metrics job + review |
| Final verification (phase close) | tasks↔spec↔tests↔architecture walked with evidence; incomplete items recorded | GXP-FI review, human (IMPL-P14) |

### 3.2 Worked example: PRD §44's reordered charge through the machinery

PRD §44's regression (a refactor moves `gateway.charge` before the existence check, "preserving" types, coverage, and tests) is the canonical input this stage must catch. The machinery in order:

1. **Detection (IMPL-P9):** `effect-lean check` emits exit class 2; `report.json` shows `PaymentIdempotency: PROVEN→UNPROVEN` and `gate: "block"`. BDD-S04 and BDD-S34 pin exactly this shape (`@verdict:UNPROVEN`, `gate_blocks`).
2. **Impact (IMPL-P6):** obligation provenance resolves the diff to the affected IR nodes and their theorem closure; PR summary reads `PaymentIdempotency no longer proven / src/payment.ts:<line> / reason: charge may run before the existence check` (PRD §113's failing-PR format) with flags `Generated model changed: NO · Proof changed: NO · Specification changed: NO · Contract changed: NO`.
3. **Containment (IMPL-P9):** merge blocked under mandatory policy; deviation record auto-opened (artifact 06 §7); the failing log is committed under `evidence/` *before* any fix (SPD-C1 #11).
4. **Classification (IMPL-P7):** the spec did not change — so this is an implementation defect, root cause `implementation-defect`, not a spec-approval event. Had review instead proposed weakening the invariant to admit the reordering, the §115 `Specification changed: YES` flag would trigger dual approval + CAPA (GXP-AT-09) and the record would show it.
5. **Recovery:** fix restores the ordering; kernel re-accepts (`PROVEN @ rev <sha>` in the CAPA's `kernelRecheck`); effectiveness check requires N clean CI runs including the guarded invariant before closure (artifact 06 §7).
6. **Measurement (IMPL-P15):** repair hours land in the contemporaneous PSP log (KPI-05), the breakage event lands in `metrics/lean-check.json`, and the regression count feeds KPI-C4.

The fail-open case study (§1.1) is the same event *without* steps 1–3 — no gate existed, so detection waited for a manual read and containment never happened. That contrast is the argument for every row of §3.1.

### 3.3 Enforcement notes

- **Order by cost:** milliseconds-cheap doc gates before slow suites, so drift fails before the mutation gate's 90 seconds start (qadi placement rule, `definitions-of-done.md`).
- **Budgets fail both ways:** house-style exceptions (`SWITCH_BUDGET`-class) fail when exceeded *and* when the count silently drops — a budget that only catches growth lets rules and reality drift apart (CCR-QD-039).
- **What the checks do not verify is documented** (SPD-C3): checkers verify structure, registries, compilability, binding — not semantic truth. Truth comes from the kernel, tests, and inspection. Honesty about gaps is what lets an auditor trust the rest.
- **Impact machinery** leans on extractor provenance (IMPL-P8); until extractor provenance exists, the impact-assessment row degrades to manual enumeration recorded in the PR — declared as a standing gap, never silently skipped (qadi's dated standing-gap pattern, CCR-QD-036 note).

## 4. Artifacts produced

| Artifact | Content | Feeds |
|---|---|---|
| Conformance-repair changes | Behavior doc + invariant + traceability rows in the same PR as the code (IMPL-P1/P2) | RTM, `spec/` |
| PR verification summary | §115 flags + `N proofs unaffected / M regenerated / K failed` (PRD §112–113) | Review, KPI-13/25 |
| Impact assessment records | `sourceChange`/`affectedIrNodes`/`theoremDependencies` fields, CAPA YAML format (artifact 06 §7) | Deviation/CAPA register |
| Deviation records (auto-opened) | PROVEN→UNPROVEN transitions, policy CI failures, inspection defects (artifact 06 §7 triggers) | CAPA workflow |
| Proof-regression metrics | `metrics/proof-regressions.json` count + per-invariant transitions | KPI-C4 gate |
| Axiom audit output | Per-invariant axiom sets, `sorryAx` count (`metrics/axiom-audit.json`) | KPI-19 / KPI-C1 |
| Golden diffs | Printed diff per `fixtures:update` invocation, pasted into PR | Review (SPD-F5) |
| Triage log | Mutation/differential/verifier findings classified: correct-survival / real-gap / reviewer-error (CCR-QD-037 pattern) | KPI-13, CAPA |
| Proof-maintenance log | Contemporaneous PSP-style repair hours per breakage event | KPI-05 |
| `verifications/final-verification.md` | Per-spec report: tasks↔spec↔tests↔architecture, evidence paths, three-valued status (hex-di pattern) | Phase gate, `../10-cross-cutting/evidence-gxp.md` |

## 5. Failure modes

| Failure | Real precedent | Preventing practice |
|---|---|---|
| Fail-open endpoint ships contradicting its own ADR; test asserts the wrong behavior correct | CCR-QD-058/059 (`../qadi/spec/README.md`): no behavior doc between ADR prose and code; unannotated endpoint allowed three revisions; `guard` ran without its resource | IMPL-P1, IMPL-P2; mutation gate over enforcement packages (CCR-QD-108 follow-up) |
| API-surface doc drifts twice in one session | CCR-QD-025 + CCR-QD-034: overview missing ten exports and a whole package six commits after a fix; 94 drifts caught on gate's first run | IMPL-P3 (`check-api-surface`) |
| Doc example wrong for four observations; nothing compiled it | CCR-QD-077: AGENTS.md §2 example carried a signature the library never had; `ts` fence = reference-only, outside the compile gate | IMPL-P4 (fence discipline; prefer compilable fences) |
| Gate described but not executed — documented gate weaker than the real one | CCR-QD-075: devtools mutation step ran untabled since CCR-QD-067; DoD table drifted both directions (unlisted run + eight stale step numbers) | IMPL-P5 (`check-dod-table`; name the script, not the number) |
| Six documents claim CI exists; none does | CCR-QD-035: "type-checked in CI" × 6 with no CI | IMPL-P5 (claim ≡ in `pnpm check`; check the workflow first) |
| Rule enforced by memory alone — declared exceptions undercounted | CCR-QD-039: §5a named two `switch` exceptions; there were four; gate 4 didn't check `switch` at all | §3.3 budgets-fail-both-ways; IMPL-P7 |
| Spec weakened to make proofs pass | PRD §116 dangerous workflow; GXP-FM-10 (S=9) | IMPL-P7 (flags + dual approval + CAPA; closure never by policy edit) |
| Small refactor breaks dozens of proofs | PRD §83 bad outcome; GXP-FM-03 (RPN 144) | IMPL-P15 (KPI-05/15; refactor classes; BDD-S05) |
| Half a determinism claim believed because every suite had the missing half | CCR-QD-069: clock half of "reproducible" never wired; `TestClock` in every suite meant no test could notice | IMPL-P13 (determinism scenarios S26–S27; `it.live`-style negative cases) |
| What-if evaluation wrote fabricated audit rows into the real log | CCR-QD-070: `Effect.provide` adds context and cannot remove, so the simulator found the real sink and cache — eight fabricated rows per sweep, indistinguishable from decisions somebody asked for; INV-QD-042 + `simulationLayer` shadowing closed it | IMPL-P1 (invariant named its enforcement: shadow in every mode), IMPL-P9 (asserted as scenarios) |
| Recorded gaps closed in code; spec never told; next implementer rebuilds | CCR-QD-068: three of five remaining-screen gaps already closed | IMPL-P14 (bidirectional gap detection) |
| Seven doc claims made false by three increments, nothing gated the folder | CCR-QD-074/075 | §3.1 claims-of-absence row; IMPL-P14 |
| 157 mutation survivors waved through | CCR-QD-037: 157 read → 62 correct-survivals, 1 real gap, 2 reviewer errors | IMPL-P15 (classified triage) |
| "Verified" read as "the runtime is correct" | GXP-FM-05 (S=10); GXP-NB-01/02 | IMPL-P10, IMPL-P11 (level-matched claims, copy-text wording) |

## 6. Stage exit criteria

1. **Same-change completeness:** every PR that changed public behavior landed with behavior doc, invariant, and traceability rows — zero exceptions granted at merge (IMPL-P1/P2).
2. **Gate truth:** `pnpm check` green including all §3.1 conformance rows; the gate table equals the executed chain (IMPL-P3/P4/P5).
3. **Proof side clean:** no protected invariant regressed (KPI-C4 = 0); axiom audit = 0 outside approved base (KPI-C1); any PROVEN→UNPROVEN that occurred has a deviation record and a completed recovery path — code fix or spec-approval event, never a policy edit (IMPL-P9/P10/P7).
4. **Impact recorded:** every PR touching gated sources states the N/M/K summary and has its flags set truthfully (IMPL-P6).
5. **Goldens protocol-clean:** every golden diff in the window traces to a `fixtures:update` invocation with the diff in its PR (IMPL-P13).
6. **Differential coverage:** model-vs-runtime agreement holds over the supported subset for the phase's targets; shrunk failures promoted to fixtures, count reported (IMPL-P12).
7. **Review deliverable exists:** final-verification report for the phase's specs, three-valued status, incomplete items recorded with evidence (IMPL-P14).
8. **Measurement flowing:** KPI-05 repair hours logged contemporaneously, KPI-15 churn computed for the window, triage log classified (IMPL-P15) — feeding `../10-cross-cutting/measurement.md`.

## 7. Evidence index

| Claim | Source |
|---|---|
| "spec/ is normative. Code follows the spec, not the reverse… same change" | `../qadi/AGENTS.md` §11 (lines 505–511) |
| "where they disagree, one of them is a defect" | `../qadi/spec/README.md` preamble |
| Fail-open endpoint + `guard` defect, normative vacuum diagnosis | `../qadi/spec/README.md` CCR-QD-058, CCR-QD-059; CCR-QD-108 note in `../qadi/spec/process/definitions-of-done.md` step-21 paragraph |
| Overview drift twice; check-api-surface; 94 first-run catches; ms-vs-90s placement | `../qadi/spec/README.md` CCR-QD-034; `definitions-of-done.md` step-13 note |
| Fence languages; "must import what it uses"; §2 example noticed four times | `../qadi/AGENTS.md` §12; CCR-QD-077 |
| Gates for unchecked documents; dod-table drift both directions; step 17 untabled | `../qadi/AGENTS.md` §15; CCR-QD-075; `definitions-of-done.md` step-17 note |
| Six docs claimed CI with none; CI = `pnpm check` and nothing else | CCR-QD-035, CCR-QD-036; `AGENTS.md` §15 closing rule |
| Switch-budget two-claimed-four-real, both-direction budgets | CCR-QD-039; `AGENTS.md` §5a |
| 24-step merge gate; per-change checklist; "what done excludes" | `../qadi/spec/process/definitions-of-done.md` |
| Gaps closed but spec untold; gaps recorded ≠ gaps fixed | CCR-QD-068; CCR-QD-061 (`../qadi/spec/README.md`) |
| Seven false claims from three increments; claims-of-absence tables | CCR-QD-074; CCR-QD-075 |
| Half a determinism claim; TestClock masking | CCR-QD-069 |
| 157 survivors → 62/52/1/2 classified | CCR-QD-037 |
| Final-verification protocol; `**Spec:** file Section N` tasks | `../hex-di/spec/tooling/playground/verifications/final-verification.md`; `../hex-di/spec/tooling/playground/tasks.md` |
| BDD-G2, UNPROVEN as business question; BDD-D6 runner contract; exit classes; S34/F10 | `.reports/council/04-bdd-strategy.md` §2, §5.1 |
| S05/S27 scenario text (refactor resilience; stable identifiers) | `.reports/council/04-bdd-strategy.md` §4 (lines 186–190, 502–506, 705, 728) |
| Impact pipeline + N/M/K + approval routing; CAPA YAML impact fields | `.reports/council/06-gxp-assurance.md` §8, §7 |
| Kernel-trust conditions; seL4 ladder; SQ-02 untrusted-for-soundness | `.reports/council/06-gxp-assurance.md` §5 |
| GXP-AT-09/FM-10 spec-weakening controls; proof-regression closure rule | `.reports/council/06-gxp-assurance.md` §6, §7 |
| GXP-NB-01/02 not-claims; TP-03 tripwire | `.reports/council/06-gxp-assurance.md` §12 |
| Checker inventory (SPD-C1), golden protocol (SPD-F5), CODEOWNERS routing (SPD-G3), promotion rule (SPD-F4), SharedWorld agreement scenario (SPD-B3) | `.reports/council/07-specs-docs-authoring.md` §6, §8, §9, §7 |
| PRD §46 differential validation; §47 goldens; §82 proof regression; §83 resilience; §84 semantic stability; §112 change management; §115 flags; §116 spec integrity; §117 contract versioning | `PRD.md` (body numbering; §46 at line 2351, §82–84 at 3582–3653, §112–117 at 4493–4648) |
| KPI-05 (contemporaneous PSP log), KPI-15 (r2 > 1.0 → architecture review), KPI-19 (approved axiom base), KPI-C1/C4 gates, KPI-21/C5 translator SPC | `.reports/council/05-kpis-metrics.md` KPI table + gate tables |
| Floyd per-edge obligations | `@.agents/055-robert-w-floyd.md` |
| Leroy per-pass simulation, validated-vs-verified dial | `@.agents/036-xavier-leroy.md` |
| Klein seL4 three-level refinement, l4v practice | `@.agents/040-gerwin-klein.md` |
| Jung Miri oracle, model-derivation-by-testing | `@.agents/042-ralf-jung.md` |
| Roșu one-semantics-many-tools | `@.agents/071-grigore-rosu.md` |
| Park KJS 2,782-test validation | `@.agents/072-daejun-park.md` |
| Verlaguet triage culture | `@.agents/086-julien-verlaguet.md` |
| Humphrey PSP measurement, measurement precedes improvement | `@.agents/100-watts-s-humphrey.md` |
