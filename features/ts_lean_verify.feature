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

  Rule: a for…of over a finite collection becomes a Lean for, and its translation is proved directly (ADR-EL-010)
    @BDD-S57 @UC-TOOL @cmd:verify @verdict:VERIFIED @EV:cli-verify @criticality:high @oracle:cli
    Scenario: A for…of with an early return is a Lean for whose result is PROVEN
      Given a temp project whose module "index.ts" exports the loop functions "firstAbove", "forever" and "cleanup"
      And a proof library "ProjProofs" whose theorem "first_above" proves "firstAbove [1, 5, 9] 4 = 5"
      When verify runs on the project with the proof library
      Then the verify exit status is 0
      And every verify step passes
      And the generated Lean lowers "firstAbove" to a Lean for loop
      And theorem "ProjProofs.first_above" is PROVEN, kernel-checked, about "v:index.ts#firstAbove"

  Rule: any other loop is TsLean.Loop.run, and a loop that never leaves denotes divergence, never a value (ADR-EL-010)
    @BDD-S58 @UC-TOOL @cmd:verify @verdict:VERIFIED @EV:cli-verify @criticality:high @oracle:cli
    Scenario: A while loop that never ends is a Loop.run that provably diverges
      Given a temp project whose module "index.ts" exports the loop functions "firstAbove", "forever" and "cleanup"
      And a proof library "ProjProofs" whose theorem "forever_diverges" proves "forever 1 diverges"
      When verify runs on the project with the proof library
      Then the verify exit status is 0
      And every verify step passes
      And the generated Lean lowers "forever" to TsLean.Loop.run
      And theorem "ProjProofs.forever_diverges" is PROVEN, kernel-checked, about "v:index.ts#forever"

  Rule: control flow the loop lowering cannot preserve is refused, located, and the rest of the module is still built (ADR-EL-010)
    @BDD-S59 @UC-TOOL @cmd:verify @verdict:VERIFIED @EV:cli-verify @criticality:high @oracle:cli
    Scenario: A return out of a finally block is refused TSL-E504 and the loops beside it are built
      Given a temp project whose module "index.ts" exports the loop functions "firstAbove", "forever" and "cleanup"
      When verify runs on the project without a proof library
      Then the verify exit status is 0
      And every verify step passes
      And declaration "v:index.ts#cleanup" is refused by the translator with "TSL-E504"
      And the generated Lean states "TSL-E504: function cleanup" in place of "cleanup"
      And declaration "v:index.ts#firstAbove" is extracted, translated and built
      And declaration "v:index.ts#forever" is extracted, translated and built

  Rule: regeneration never overwrites or deletes a hand-written file (ADR-EL-013)
    @BDD-S60 @UC-TOOL @cmd:verify @verdict:VERIFIED @EV:cli-verify @criticality:high @oracle:cli
    Scenario: A hand-written file on the generated tree is kept and the translation is refused
      Given a temp project whose module "index.ts" exports the function "double"
      And the workspace already holds a hand-written file "TsLeanProject/Notes.lean"
      When verify runs on the project without a proof library
      Then the verify exit status is 1
      And the "translate" step fails because "TsLeanProject/Notes.lean" is not a file it generates
      And the "build", "audit" and "theorems" steps are skipped
      And the hand-written file "TsLeanProject/Notes.lean" is unchanged

  Rule: a proof that rests on a declared axiom is never PROVEN (ADR-EL-013)
    @BDD-S61 @UC-TOOL @cmd:verify @verdict:VERIFIED @EV:cli-verify @criticality:high @oracle:cli
    Scenario: An axiom builds but is reported UNPROVEN and fails the audit
      Given a temp project whose module "index.ts" exports the function "double"
      And a proof library "ProjProofs" whose theorem "double_two" states "double 2 = 4" by an axiom
      When verify runs on the project with the proof library
      Then the verify exit status is 1
      And the "audit" step fails at "index.ts:1:1" for "v:index.ts#double"
      And theorem "ProjProofs.double_two" is UNPROVEN, depending on "ProjProofs.double_two_ax"
