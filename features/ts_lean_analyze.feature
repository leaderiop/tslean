# BDD-F14 — claim levels of `ts-lean analyze` and `ts-lean report` (T-PS-24; REQ-EL-013; BEH-EL-010, BEH-EL-011)
#
# Every scenario runs the real CLI on `fixtures/analyze-claims/` (one function
# per solver outcome; outside `fixtures/apps`, so not part of the corpus), with
# the real Z3 and the real TypeScript replay. `--lean-replay off` keeps the Lean
# oracle out of these scenarios: BEH-EL-011 says the oracle's answer never
# changes a solver query's level, and the oracle build would add a Lake build to
# every analyze run (its table is tested in packages/smt/test/replay-rules.test.ts
# and packages/cli/test/analyze-lean-replay.test.ts).
#
# The timeout scenario (BDD-S49) uses `--timeout 1`, a documented CLI knob, on a
# query that needs far more than 1 ms: the driver races every check against a
# wall clock of 4 x the timeout (4 ms) and the first check alone waits for the
# solver's WebAssembly start-up (tens of ms), so every check of that run is
# unknown, on an idle machine and more surely under load. The same function is
# BOUNDED(3) at the default timeout, in the same scenario. The model-escape
# scenario (BDD-S50) is an `unknown` answer that does not depend on time at all.
@phase:ps @oracle:cli @REQ-EL-013 @timeout-900000
Feature: Claim levels of the `ts-lean analyze` and `ts-lean report` CLIs
  Z3 is an untrusted analyzer. A counterexample it finds is a bug only when
  its inputs, replayed on the real TypeScript, make the function violate its
  ensures; otherwise it is `unconfirmed`, with its reason, and never counted
  as a claim. An `unsat` answer is at most BOUNDED(N), and only when every
  query planned for the function is bounded. A timeout or an answer the
  solver cannot trust stays `unknown`. The levels are judged in one place,
  and `ts-lean report` does not take a level from an evidence document that
  the judges do not re-derive from the evidence the document records.

  Rule: a counterexample is REFUTED only when the replay on the real TypeScript confirms it
    @BDD-S46 @UC-TOOL @cmd:analyze @verdict:VERIFIED @EV:cli-analyze @criticality:high @oracle:cli
    Scenario: A replay-confirmed counterexample is REFUTED, with its witness
      Given the analyze-claims fixture project
      When analyze runs on the project
      Then the analyze exit status is 0
      And the "spec" query of "grantIgnoringRevocation" is REFUTED
      And the witness of "grantIgnoringRevocation" is the input "{allowed: true, revoked: true}" on which the real TypeScript returned "false", expected "true"

  Rule: a counterexample the replay does not confirm is unconfirmed, never REFUTED and never BOUNDED
    @BDD-S47 @UC-TOOL @cmd:analyze @verdict:VERIFIED @EV:cli-analyze @criticality:high @oracle:cli
    Scenario: A havoc counterexample the real TypeScript does not reproduce is unconfirmed, with its reason
      Given the analyze-claims fixture project
      When analyze runs on the project
      Then the analyze exit status is 0
      And the "spec" query of "squareIsNonNegative" is unconfirmed, with a reason starting "not confirmed (havoc over-approximation): the real result satisfies every ensures"
      And the replay of "squareIsNonNegative" ran on the real TypeScript and returned "true"
      And stdout labels "squareIsNonNegative" an unconfirmed model, not a confirmed bug
      And the analyze summary counts 1 REFUTED, 2 BOUNDED, 1 unconfirmed and 1 unknown function
      And the TSL-S8 count is 1 unconfirmed counterexample of 6 answered queries

  Rule: an unsat answer is at most BOUNDED(N), and only when every planned query is bounded
    # The rows carry each query's solver depth; the judged level of the function,
    # BOUNDED(N) at the smallest depth, is user-visible in `ts-lean report` and is
    # asserted there (BDD-S51, the combined spec headline of every fixture function).
    @BDD-S48 @UC-TOOL @cmd:analyze @verdict:VERIFIED @EV:cli-analyze @criticality:high @oracle:cli
    Scenario: A function whose every planned query is unsat is BOUNDED at the analysis depth
      Given the analyze-claims fixture project
      When analyze runs on the project
      Then the analyze exit status is 0
      And the planned queries of "flagAsBit" are "spec" and "no-fail"
      And the "spec" query of "flagAsBit" is BOUNDED at depth 3
      And the "no-fail" query of "flagAsBit" is BOUNDED at depth 3
      And the analyze summary counts 1 REFUTED, 2 BOUNDED, 1 unconfirmed and 1 unknown function

  Rule: a solver timeout or an unknown answer stays unknown, with its reason
    @BDD-S49 @UC-TOOL @cmd:analyze @verdict:VERIFIED @EV:cli-analyze @criticality:high @oracle:cli
    Scenario: A query the solver cannot answer within the timeout is unknown, never BOUNDED
      Given the analyze-claims fixture project
      When analyze runs on the project
      Then the "spec" query of "countIsNonNegative" is BOUNDED at depth 3
      When analyze runs on the project with a solver timeout of 1 ms
      Then the analyze exit status is 0
      And the "spec" query of "countIsNonNegative" is unknown because the solver timed out after 1 ms
      And the analyze summary counts 0 REFUTED, 0 BOUNDED, 0 unconfirmed and 5 unknown functions

    @BDD-S50 @UC-TOOL @cmd:analyze @verdict:VERIFIED @EV:cli-analyze @criticality:high @oracle:cli
    Scenario: A reachable model escape is unknown, never BOUNDED
      Given the analyze-claims fixture project
      When analyze runs on the project
      Then the analyze exit status is 0
      And the "spec" query of "firstIsBoolean" is unknown, with the reason "a model escape is reachable (the bounded model cannot represent what follows): array read out of bounds (undefined)"

  Rule: a level the judges do not re-derive from its evidence is not taken from an evidence document
    @BDD-S51 @UC-TOOL @cmd:report @verdict:VERIFIED @EV:cli-report @criticality:high @oracle:cli
    Scenario: ts-lean report fails an analyze document whose summary claims a REFUTED its replay records do not support
      Given the analyze-claims fixture project
      When verify runs on the project
      And analyze runs on the project
      And report combines the verify report, the analyze report and a DRT report that ran nothing
      Then no report failure names the smt input
      And the combined spec level of "grantIgnoringRevocation" is REFUTED
      And the combined spec level of "squareIsNonNegative" is unconfirmed
      And the combined spec level of "flagAsBit" is BOUNDED at depth 3
      And the combined spec level of "countIsNonNegative" is BOUNDED at depth 3
      And the combined spec level of "firstIsBoolean" is unknown
      When the analyze summary is forged to count the unconfirmed function as REFUTED
      And report combines the verify report, the analyze report and a DRT report that ran nothing
      Then the report exit status is 1
      And the report fails with "smt input: summary.refuted: recorded 2, re-judged 1"
      And the report fails with "smt input: summary.unconfirmed: recorded 0, re-judged 1"
      And the combined spec level of "squareIsNonNegative" is unconfirmed
      And the combined report counts 1 REFUTED spec
