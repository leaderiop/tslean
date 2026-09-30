# BDD-F12 — `ts-lean extract` CLI contract (PRD §48; T-P0-16; REQ-EL-011)
@phase:p0 @oracle:cli @REQ-EL-011
Feature: Extract contract of the `ts-lean extract` CLI
  The first user-visible entry point of the new pipeline: located
  diagnostics (`file:line:col: TSL-E### …`), TSIR output, and exit codes
  that BDD scenarios and CI assert on — 0 (all extracted), 1 (some
  refused), 2 (project refused).

  # GAP-EXTRACT-PROJECT-ERRORS (recorded 2026-09-28, T-P0-16) is closed by
  # T-P2-43 (2026-09-30): the CLI extracts through `extractTypeValid`, which
  # refuses the project on the front loader's project errors (`loaded.errors`:
  # TSL-E001 ill-typed file, TSL-E002 missing strict) before anything is
  # lowered, so S38/S39 assert the contract itself.

  Rule: a clean project extracts with exit 0 and a stable summary line
    @BDD-S37 @UC-TOOL @cmd:extract @verdict:VERIFIED @EV:cli-extract @criticality:high @oracle:cli
    Scenario: Clean project extracts with exit 0
      Given a temp project whose only module exports one supported function
      When extraction runs with "--project <tsconfig> --out <dir>"
      Then the exit status is 0
      And the summary line reads "extract: 1 declarations, 1 extracted, 0 refused, 0 error diagnostics"
      And the output directory contains "program.tsir.json"

  Rule: an ill-typed project is refused with a located TSL-E001
    @BDD-S38 @UC-TOOL @cmd:extract @verdict:VERIFIED @EV:cli-extract @criticality:high @oracle:cli
    Scenario: Ill-typed project is refused
      Given a temp project whose module declares a variable with a type error
      When extraction runs with "--project <tsconfig> --out <dir>"
      Then the exit status is 2
      And the diagnostics list contains "TSL-E001" at file "index.ts" line "1"
      And the output directory was not written

  Rule: a missing strict option refuses the whole project
    @BDD-S39 @UC-TOOL @cmd:extract @verdict:VERIFIED @EV:cli-extract @criticality:high @oracle:cli
    Scenario: Project without strict is refused
      Given a temp project whose tsconfig omits the "strict" compiler option
      When extraction runs with "--project <tsconfig>"
      Then the exit status is 2
      And the diagnostics list contains "TSL-E002" at file "tsconfig.json" line "1"

  Rule: a renamed Effect import is recognized by origin
    @BDD-S40 @UC-TOOL @cmd:extract @verdict:PARTIALLY-VERIFIABLE @EV:cli-extract @criticality:medium @oracle:cli
    Scenario: Renamed Effect import resolves through origin
      Given a temp project importing "Effect as E" from "effect" with an E.gen block
      When extraction runs with "--project <tsconfig>"
      Then the exit status is 1
      And no diagnostic cites "TSL-E251" or "TSL-E213"
      And the summary reports the declaration refused
      # Origin recognition is observable by negation: an unrecognized callee
      # refuses with TSL-E251 (generator outside a registered block owner) or
      # TSL-E213 (callee does not resolve). Reaching the registered block
      # owner THROUGH THE RENAME fails later in the gen lowering (TSL-E101,
      # the known gen-lowering gap) — the rename did not break resolution.
