# BDD-F07 — Toolchain: extraction subset (PRD §43 step 3; fixtures §47; classification §80)
@phase:pilot @oracle:golden @REQ-EL-007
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
