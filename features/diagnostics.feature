# BDD-F09 — Toolchain: negative tests and diagnostics (PRD §48, §80)
@phase:pilot @oracle:golden @REQ-EL-009
Feature: Diagnostics for unsupported and invalid programs
  Failure behavior is tested as carefully as success: every refusal carries a
  diagnostic, a precise location, and a clear reason, never a silently
  incorrect model (PRD §48).

  Rule: every refusal has a location and a reason
    @BDD-S30 @UC-TOOL @cmd:extract @verdict:UNSUPPORTED @EV:diagnostic-log @criticality:high @oracle:golden
    Scenario Outline: Refusing <fixture> reports file, position, and reason
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the negative fixture "<fixture>"
      When extraction runs on it
      Then the diagnostic cites file "<file>" and line <line>
      And the reason mentions <reason>
      And the exit status is non-zero
      Examples:
        | fixture              | file            | line | reason                  |
        | invalid/promise-race | promise-race.ts | 12   | unsupported concurrency |
        | invalid/dyn-lookup   | dyn-lookup.ts   | 7    | dynamic property access |
        | invalid/mutation     | mutation.ts     | 19   | unsupported mutation    |
        | invalid/ext-service  | ext-service.ts  | 4    | service lacks a contract |

  Rule: partial extraction still reports precisely
    @BDD-S31 @UC-TOOL @cmd:check @verdict:PARTIALLY-VERIFIABLE @EV:diagnostic-log @criticality:medium @oracle:golden
    Scenario: Mixed modules enumerate supported and unsupported parts with locations
      KPI [KPI-xx]; evidence [GXP-xx]
      Given a module mixing supported logic with one unsupported call
      When the toolchain processes the module
      Then the report names the supported parts with their proofs
      And the unsupported call is listed with file, position, and reason

  Rule: diagnostics are cataloged and stable
    @BDD-S32 @UC-TOOL @cmd:extract @verdict:UNSUPPORTED @EV:diagnostic-log @criticality:low @oracle:golden
    Scenario: Every emitted diagnostic code has a stable catalog entry
      KPI [KPI-xx]; evidence [GXP-xx]
      Given the diagnostic catalog
      When a negative fixture triggers a diagnostic
      Then the emitted code exists in the catalog with stable text and a remediation hint
