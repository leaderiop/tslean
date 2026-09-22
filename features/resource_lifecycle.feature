# BDD-F05 — Use Case E (PRD §15)
@UC-E @phase:pilot @REQ-EL-005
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
