# Pilot Charter — template (DP-P01 instrument)

> Fill this charter to select the Phase-2 pilot. One real critical subsystem;
> every field is a decision the DP-G3 evidence pack will trace back to.
> Guidance per field cites the governing criterion. Unfilled fields block
> the pilot — this template is the entry instrument, not paperwork.

## 1. The system

| Field | Entry |
| --- | --- |
| Application / subsystem | *(name, repository, team)* |
| Business owner | *(name, role — DP-E08 requires a named owner)* |
| Domain expert for invariants | *(name — §93.2: identified independently of the tool team)* |
| Boundary of the pilot scope | *(modules/services in; modules explicitly out)* |

## 2. Business risk justification

| Field | Entry |
| --- | --- |
| What breaks if this subsystem is wrong | *(the concrete failure and who pays)* |
| Why formal verification (vs more testing) | *(what testing cannot cover — universal properties, regulatory evidence)* |
| Expected # of critical invariants | *(order of magnitude — drives effort estimate, §60.5)* |

## 3. Invariant register (DP-P02)

| ID | Invariant (business language) | Criticality | Owner | Traces to requirement |
| --- | --- | --- | --- | --- |
| INV-001 | *(e.g. a refund never exceeds the original charge)* | high/medium | *(domain expert)* | *(REQ id)* |

Rules: identified or confirmed by the domain expert; each traces to a business
requirement; coverage target ≥80% of critical invariants (§94).

## 4. External contracts

| Contract | Version | Status |
| --- | --- | --- |
| *(e.g. payment-gateway)* | | *(draft / reviewed by X on date)* |

See `Contracts/README.md`. Every boundary the model delegates is a contract;
every contract is reviewed before its proof enters the gate.

## 5. Baselines (DP-E09 — captured BEFORE verification begins)

| Baseline | How captured | Value |
| --- | --- | --- |
| Defect rate on the subsystem (last 2 quarters) | issue tracker | |
| Change lead time | CI/Deploy data | |
| Current test coverage + escape rate | coverage tool + production | |
| Effort per change (median) | issue tracker cycle time | |

## 6. Exit alignment (DP-G3, §93)

The pilot closes when: critical invariants ≥80% covered (DP-P04) · proof
coverage ≥90% on selected scope · maintenance minutes measured over ≥3 real
changes (DP-P06) · at least one strength-over-testing case (DP-P09) · client
report walkthrough attested (DP-P10) · willingness-to-pay assessed (DP-P11).
Productization is decided on this data only (§93.12).

## 7. Signatures

| Role | Name | Date |
| --- | --- | --- |
| Business owner | | |
| Domain expert | | |
| Tool-team lead | | |
