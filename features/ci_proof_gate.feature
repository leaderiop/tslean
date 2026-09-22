# BDD-F10 — Toolchain: CI proof gate (PRD §43 step 7; §82; §83)
@phase:pilot @oracle:proof @REQ-EL-010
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
