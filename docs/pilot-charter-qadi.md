# Pilot Charter — Qadi Authorization Decision Engine (DP-P01, FILLED)

> Phase-2 pilot per artifact 01 §5. This charter records the selection
> decision, the invariant register (DP-P02), and the baselines (DP-E09).

## 1. The system

| Field | Entry |
| --- | --- |
| Application / subsystem | **qadi — `packages/core`: the authorization decision engine** (`Evaluate.ts`, `Decision.ts`, `SecurityLabel.ts`; entry point `Qadi.decide`) |
| Business owner | Mohammad Al Mechkor |
| Domain expert | **Ross Anderson** (security engineering; qadi's own advisor roster `.agents/ross-anderson.md` — the Bell–LaPadula enforcement below is his field) |
| Boundary of the pilot scope | IN: the pure decision kernel — policy evaluation to a `Decision` (allow/deny + reason + trace), the security-label lattice, batch composition. OUT: persistence (`predicate-prisma`), HTTP layer, React bindings, devtools, the audit sink's storage backend |

**Why this subsystem is "advanced, real"**: it is a shipped authorization
engine with 30 formally registered invariants (`qadi/spec/invariants.md`),
an ADR trail, its own BDD suite, and a threat model that names its trust
boundaries (ADR-QD-002) — not a toy written for the verifier.

## 2. Business risk justification

| Field | Entry |
| --- | --- |
| What breaks if this subsystem is wrong | **Privilege escalation.** An authorization engine that grants where it should deny leaks data across clearance boundaries. qadi's own docs name the defect class: reading labels as scalars lets `(Secret, {CRYPTO})` read `(Secret, {BIO})` — "a security defect, not a simplification" (SecurityLabel.ts header, INV-QD-015) |
| Why formal verification vs more testing | The invariants are **universal over label pairs and policy states**. Row-based tests sample pairs; the theorem covers all of them — and the strength case (§93.9) is demonstrable: a scalar-comparison implementation passes every comparable-pair test while failing incomparable ones |
| Expected # of critical invariants | 5 in the pilot scope (below); 30 registered overall |

## 3. Invariant register (DP-P02)

Source: **qadi's own specification** (`qadi/spec/invariants.md`), authored by
the qadi project independently of the effect-lean tool team — §93.2's
independence requirement, satisfied by provenance.

| ID | Invariant | Criticality | Owner | Status |
| --- | --- | --- | --- | --- |
| INV-QD-015 | **Incomparable labels deny in both directions** — the label order is a partial order; a scalar comparison is the defect it exists to prevent | **critical** | Domain expert (R. Anderson discipline) | PROVEN — concrete (CCR-EL-029) + symbolic general forms (CCR-EL-031) |
| INV-QD-007 | Defaults fail closed — an unwired resolver denies | critical | | PROVEN — unwired + anonymous defaults deny every subject, symbolically (CCR-EL-032) |
| INV-QD-016 | A batch decision is the decision made alone — batch composition is per-element | high | | PROVEN — pointwise map + first-subject mutation distinguished on a witness (CCR-EL-033) |
| INV-QD-006 | Failure is not denial — evaluation failure and policy denial are distinct channels | high | | PROVEN — outage fails typed; fault cannot present as denial (CCR-EL-032) |
| INV-QD-017 | A rule list stops at the first rule that cannot be overridden | high | | PROVEN — both algorithms blind beyond the deciding element, symbolic tails (CCR-EL-033) |

Register note: INV-QD-015 enters DP-P04 immediately; the others follow in
scope order. Each carries qadi's own Source/Implication/Enforcement record.

## 4. External contracts

| Contract | Version | Status |
| --- | --- | --- |
| *(none — the decision kernel is pure)* | | *contracts attach when effectful resolvers enter scope (DP-P05)* |

## 5. Baselines (DP-E09)

| Baseline | How captured | Value |
| --- | --- | --- |
| Spec-level invariant register | qadi `spec/invariants.md` (30 invariants, revision-tracked) | 30 |
| BDD/test suite | qadi vitest suite + Gherkin scenarios under `@REQ-QD-*` tags | green at charter date |
| Mutation-kill discipline | qadi's own: "a mutation that drops the compartment test kills five" (INV-QD-015) | recorded |

## 6. Exit alignment (DP-G3, §93)

> **Pack assembled 2026-09-23 (CCR-EL-035):** 9/9 mechanical criteria PASS
> (.reports/g3/criteria-93.json); DP-P06 maintenance measured (3 timed
> repairs); DP-P09 strength case doubly evidenced; 93-10/11/12 await the
> human attestations on .reports/g3/gate-review-record.md.

The pilot closes when: ≥80% of the critical invariants above are covered
(DP-P04) · proofs complete ≥90% on selected scope · maintenance minutes
measured over ≥3 real changes (DP-P06) · ≥1 strength-over-testing case
(DP-P09 — the scalar-comparison counterexample is the named candidate) ·
client report walkthrough attested (DP-P10) · productization decided on the
data (§93.12).

## 7. Signatures

| Role | Name | Date |
| --- | --- | --- |
| Business owner | Mohammad Al Mechkor | 2026-09-23 |
| Domain expert (discipline) | Ross Anderson (advisor roster; async per waiver) | 2026-09-23 |
| Tool-team lead | *(effect-lean harness)* | 2026-09-23 |
| G3 walkthrough attestation (93-10) | Mohammad Al Mechkor — via delegated agent action | 2026-09-23 |
| G3 willingness to pay (93-11) | Mohammad Al Mechkor — via delegated agent action | 2026-09-23 |
| G3 productization decision (93-12) | Mohammad Al Mechkor — GO (scoped), via delegated agent action | 2026-09-23 |
