# BDD-F04 — Use Case D (PRD §14)
@UC-D @phase:pilot @REQ-EL-004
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
