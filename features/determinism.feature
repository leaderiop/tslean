# BDD-F08 — Toolchain: determinism and stable naming (PRD §49; §83, §84 stability)
@phase:pilot @oracle:golden @REQ-EL-008
Feature: Deterministic extraction and stable naming
  The same input repository, toolchain version, and configuration must produce
  byte-identical IR and Lean artifacts, so proofs function as CI regression
  guards rather than churn sources (PRD §49, §82, §83, §84).

  Rule: repeated extraction is byte-identical
    @BDD-S26 @UC-TOOL @cmd:extract @verdict:VERIFIABLE @EV:golden-diff @criticality:high @oracle:golden
    Scenario: Two consecutive extractions of an unchanged repository match exactly
      KPI [KPI-xx]; evidence [GXP-xx]
      Given a pinned repository state and toolchain version
      When extraction runs twice in a clean workspace
      Then both IR and Lean artifacts are byte-identical between the runs

  Rule: generated names do not drift
    @BDD-S27 @UC-TOOL @cmd:extract @verdict:VERIFIABLE @EV:golden-diff @criticality:high @oracle:golden
    Scenario: Generated identifiers are unchanged after an unrelated edit
      PRD §49; KPI [KPI-xx]; evidence [GXP-xx]
      Given a repository with no functional changes
      When extraction is re-run after an unrelated file is touched
      Then every generated identifier in the affected modules is unchanged

  Rule: equivalent programs lower to equivalent models
    @BDD-S28 @UC-TOOL @cmd:extract @verdict:VERIFIABLE @EV:golden-diff @criticality:medium @oracle:golden
    Scenario Outline: Equivalent TypeScript lowers to equivalent IR
      PRD §49 metamorphic property; KPI [KPI-xx]; evidence [GXP-xx]
      Given a TypeScript expression and an equivalent variant <variant>
      When both variants are extracted
      Then the two IR results are equivalent
      Examples:
        | variant                             |
        | alpha-renamed local bindings        |
        | Effect.map written as flatMap+sync  |
        | gen block with reordered pure lets  |

  Rule: serialization round-trips
    @BDD-S29 @UC-TOOL @cmd:extract @verdict:VERIFIABLE @EV:golden-diff @criticality:medium @oracle:golden
    Scenario: IR survives a serialize-parse round trip without meaning change
      PRD §49; KPI [KPI-xx]; evidence [GXP-xx]
      Given an arbitrary supported IR module
      When it is serialized and parsed again
      Then the parsed module is semantically equal to the original
