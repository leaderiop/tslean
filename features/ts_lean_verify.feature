# BDD-F13 — `ts-lean verify` CLI contract (T-P2-12; REQ-EL-012)
@phase:p2 @oracle:cli @REQ-EL-012 @timeout-900000
Feature: Verify contract of the `ts-lean verify` CLI
  The end-to-end entry point: a TypeScript project is extracted, translated
  to Lean, built in a generated Lake workspace, audited, and every theorem of
  its proof library is reported with the claim it supports. The exit code
  and the report are the contract: 0 every step passed; 1 a step failed (the
  failure located at its TypeScript declaration); 2 the project was refused
  before anything was checked. A theorem is PROVEN only when the kernel
  replayed it with axioms within {propext, Classical.choice, Quot.sound};
  nothing else is ever claimed.

  Rule: a proved property is PROVEN about the TypeScript declaration it is about
    @BDD-S41 @UC-TOOL @cmd:verify @verdict:VERIFIED @EV:cli-verify @criticality:high @oracle:cli
    Scenario: A kernel-checked theorem about a translated function is PROVEN
      Given a temp project whose module "index.ts" exports the function "double"
      And a proof library "ProjProofs" whose theorem "double_two" proves "double 2 = 4"
      When verify runs on the project with the proof library
      Then the verify exit status is 0
      And every verify step passes
      And theorem "ProjProofs.double_two" is PROVEN, kernel-checked, about "v:index.ts#double"

  Rule: a broken proof fails the build, reported at the TypeScript line it is about
    @BDD-S42 @UC-TOOL @cmd:verify @verdict:VERIFIED @EV:cli-verify @criticality:high @oracle:cli
    Scenario: A proof that does not check is reported at the TS source line
      Given a temp project whose module "index.ts" exports the function "double"
      And a proof library "ProjProofs" whose theorem "double_two" claims "double 2 = 5"
      When verify runs on the project with the proof library
      Then the verify exit status is 1
      And the "build" step fails at "index.ts:1:1" for "v:index.ts#double"
      And no theorem is reported

  Rule: a proof that relies on sorry is never PROVEN
    @BDD-S43 @UC-TOOL @cmd:verify @verdict:VERIFIED @EV:cli-verify @criticality:high @oracle:cli
    Scenario: A sorry builds but is reported UNPROVEN and fails the audit
      Given a temp project whose module "index.ts" exports the function "double"
      And a proof library "ProjProofs" whose theorem "double_two" states "double 2 = 4" by sorry
      When verify runs on the project with the proof library
      Then the verify exit status is 1
      And the "audit" step fails at "index.ts:1:1" for "v:index.ts#double"
      And theorem "ProjProofs.double_two" is UNPROVEN, depending on "sorryAx"

  Rule: an ill-typed file is refused before anything is translated
    @BDD-S44 @UC-TOOL @cmd:verify @verdict:VERIFIED @EV:cli-verify @criticality:high @oracle:cli
    Scenario: An ill-typed project is refused with a located TSL-E001
      Given a temp project whose module "index.ts" also declares a variable with a type error on line 4
      When verify runs on the project without a proof library
      Then the verify exit status is 2
      And the "extract" step fails at "index.ts:4:14" with "TSL-E001"
      And the "translate", "build", "audit" and "theorems" steps are skipped
      And no TSIR was written to the workspace

  Rule: without a proof library nothing is claimed
    @BDD-S45 @UC-TOOL @cmd:verify @verdict:VERIFIED @EV:cli-verify @criticality:medium @oracle:cli
    Scenario: A well-typed project without proofs passes every step and claims no theorem
      Given a temp project whose module "index.ts" exports the function "double"
      When verify runs on the project without a proof library
      Then the verify exit status is 0
      And every verify step passes
      And no theorem is reported
      And declaration "v:index.ts#double" is extracted, translated and built
