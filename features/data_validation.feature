# BDD-F06 — Use Case F (PRD §16; future phase, not MVP)
@UC-F @phase:future @REQ-EL-006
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
