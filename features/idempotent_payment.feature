# BDD-F01 — Use Case A (PRD §11.1; workflow §43; regression §44; resilience §83)
@UC-A @phase:pilot @REQ-EL-001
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
    @BDD-S03 @cmd:check @verdict:PROVEN @oracle:proof @EV:invariant-report @criticality:high @skip
    Scenario: Idempotency invariant is discharged over all model executions
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the extracted Lean model of the payment workflow
      When the invariant "successful charges per payment ID <= 1" is checked
      Then the proof obligation is discharged for every execution path
      And the verification report records PaymentIdempotency as PROVEN

  Rule: refactors that break idempotency are caught by verification
    @BDD-S04 @cmd:check @verdict:UNPROVEN @oracle:proof @EV:gate-log @criticality:high @skip
    Scenario: Moving the charge before the lookup makes the invariant unprovable
      PRD §44 pilot demonstration; KPI [KPI-xx]; evidence [GXP-xx]
      Given the payment workflow with "gateway.charge" issued before "db.findPayment"
      When the verifier checks the idempotency invariant
      Then the verdict is UNPROVEN with a counterexample showing two successful charges
      And the proof status of PaymentIdempotency changes from PROVEN to UNPROVEN

  Rule: harmless refactors keep the theorem provable
    @BDD-S05 @cmd:check @verdict:PROVEN @oracle:proof @EV:gate-log @criticality:medium @skip
    Scenario: Renaming a local variable does not break the proof
      PRD §83; KPI [KPI-xx]; evidence [GXP-xx]
      Given a proven payment workflow
      When a developer renames a local variable and re-extracts
      Then the regenerated model verifies without proof edits
      And PaymentIdempotency remains PROVEN
