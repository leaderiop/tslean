# BDD-F15 — `ts-lean drt`: the differential random testing gate (T-P4-09; REQ-EL-014; BEH-EL-021..024)
#
# Every scenario runs the real `ts-lean drt` on one declaration of the
# committed corpus, `v:apps/rule-policy-mutual.ts#ruleCount` (a record in, an
# integer out), in Node (the real TypeScript) and in the corpus `tsl-oracle`
# (the generated Lean definitions). A translation defect is simulated by an
# oracle executable in front of the real one that changes its answers for that
# declaration only (the result plus one, a model failure, a line that is not
# a protocol answer): the CLI is never told which answers were changed.
@phase:p4 @oracle:cli @REQ-EL-014 @timeout-900000
Feature: Differential random testing gate of the `ts-lean drt` CLI
  The translation-validation gate of ADR-EL-014: every case of a declaration
  runs the same seeded input in Node and in the Lean oracle and compares the
  two through the canonical `tsl-value/0` encoding. A case agrees, is outside
  the model (counted, never a pass), diverges, or is a harness failure. The
  gate passes only with no divergence, no flaky divergence and no harness
  failure, and the run is reproducible from its seed. The exit code and the
  report are the contract: 0 the gate passes; 1 it fails.

  Rule: a translation that agrees with the TypeScript passes, and the run is reproducible from its seed
    @BDD-S62 @UC-TOOL @cmd:drt @verdict:VERIFIED @EV:cli-drt @criticality:high @oracle:cli
    Scenario: The generated Lean agrees with the TypeScript on every seeded case, and the report is byte-identical when re-run
      Given the corpus declaration "v:apps/rule-policy-mutual.ts#ruleCount"
      When drt runs it with 30 cases against the corpus oracle
      Then the drt exit status is 0
      And the drt report passes with 30 cases, 30 agreeing, 0 outside, 0 divergences and 0 harness failures
      And the drt report states its seed, 30 cases per function, the TSIR modules it tested and its blind spots
      When drt runs it again with 30 cases against the corpus oracle
      Then the two drt reports are byte-identical

  Rule: a translation defect fails the gate with a reproducible witness
    @BDD-S63 @UC-TOOL @cmd:drt @verdict:VERIFIED @EV:cli-drt @criticality:high @oracle:cli
    Scenario: An oracle whose result is one more than the TypeScript's fails the gate with a confirmed, shrunk divergence that its replay command reproduces
      Given the corpus declaration "v:apps/rule-policy-mutual.ts#ruleCount"
      And an oracle that answers the result plus one for it
      When drt runs it with 30 cases against that oracle
      Then the drt exit status is 1
      And the drt report fails with a confirmed "ok/ok" divergence of the declaration, with its minimal input and both answers
      And the divergence's replay command names the run seed, 30 cases and the declaration
      When the divergence's replay command runs against that oracle
      Then the drt exit status is 1
      And the drt report fails with a confirmed "ok/ok" divergence of the declaration, with its minimal input and both answers

  Rule: a model failure is outside the model: counted, never a pass, and held to the outside pin
    @BDD-S64 @UC-TOOL @cmd:drt @verdict:VERIFIED @EV:cli-drt @criticality:high @oracle:cli
    Scenario: An oracle that fails the model on every case agrees on none, and fails the gate once the run is pinned to the agreeing report
      Given the corpus declaration "v:apps/rule-policy-mutual.ts#ruleCount"
      And an oracle that answers a model failure for it
      When drt runs it with 30 cases against the corpus oracle
      Then the drt exit status is 0
      When drt runs it with 30 cases against that oracle
      Then the drt exit status is 3
      And stdout says that nothing was compared
      And the drt report counts 30 cases, 0 agreeing and 30 outside the model as "fail:unsupported"
      And the drt report warns that the declaration has no agreeing case
      And the drt report warns that 100 % of the declaration's cases are outside the model
      When drt runs it with 30 cases against that oracle, pinned to the first report
      Then the drt exit status is 1
      And stdout names the outside drift of the declaration: "fail:unsupported" pinned 0, now 30

  Rule: an oracle that breaks the protocol is a harness failure, never a pass
    @BDD-S65 @UC-TOOL @cmd:drt @verdict:VERIFIED @EV:cli-drt @criticality:high @oracle:cli
    Scenario: An oracle answering a line that is not a protocol answer fails the gate as a harness failure
      Given the corpus declaration "v:apps/rule-policy-mutual.ts#ruleCount"
      And an oracle that answers a line that is not JSON for it
      When drt runs it with 30 cases against that oracle
      Then the drt exit status is 1
      And the drt report fails with 30 harness failures of the declaration, 0 agreeing and 0 divergences
