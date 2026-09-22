# BDD-F03 — Use Case C (PRD §13)
@UC-C @phase:pilot @REQ-EL-003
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
