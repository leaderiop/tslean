# BDD-F12 — `ts-lean extract` CLI contract (PRD §48; T-P0-16; REQ-EL-011)
@phase:p0 @oracle:cli @REQ-EL-011
Feature: Extract contract of the `ts-lean extract` CLI
  The first user-visible entry point of the new pipeline: located
  diagnostics (`file:line:col: TSL-E### …`), TSIR output, and exit codes
  that BDD scenarios and CI assert on — 0 (all extracted), 1 (some
  refused), 2 (project refused).

  # Recorded gaps (dated, per VAL-P7 — a standing gap is recorded, not
  # discovered). Two project-refusal legs of this contract are not reachable
  # through the CLI yet, because `extractProgram` does not propagate the
  # front loader's project errors (`loaded.errors`: TSL-E001 ill-typed file,
  # TSL-E002 missing strict) into the program or an exit-2 refusal. The
  # scenarios below pin today's behavior so the moment project errors start
  # propagating, these scenarios fail loudly and flip to the contract.
  # GAP-EXTRACT-PROJECT-ERRORS (2026-09-28, T-P0-16).

  Rule: a clean project extracts with exit 0 and a stable summary line
    @BDD-S37 @UC-TOOL @cmd:extract @verdict:VERIFIED @EV:cli-extract @criticality:high @oracle:cli
    Scenario: Clean project extracts with exit 0
      Given a temp project whose only module exports one supported function
      When extraction runs with "--project <tsconfig> --out <dir>"
      Then the exit status is 0
      And the summary line reads "extract: 1 declarations, 1 extracted, 0 refused, 0 error diagnostics"
      And the output directory contains "program.tsir.json"

  Rule: an ill-typed project is refused with a located TSL-E001
    @BDD-S38 @UC-TOOL @cmd:extract @verdict:PARTIALLY-VERIFIABLE @EV:cli-extract @criticality:high @oracle:cli @gap:extract-project-errors
    Scenario: Ill-typed project is not silently verified
      Given a temp project whose module declares a variable with a type error
      When extraction runs with "--project <tsconfig>"
      Then the exit status is 0
      And the output contains no "TSL-E001" claim of refusal
      # GAP-EXTRACT-PROJECT-ERRORS: the contract — exit 2 with a located
      # "index.ts:3: TSL-E001 …" diagnostic — lands with project-error
      # propagation in the front extraction seam.

  Rule: a missing strict option refuses the whole project
    @BDD-S39 @UC-TOOL @cmd:extract @verdict:PARTIALLY-VERIFIABLE @EV:cli-extract @criticality:high @oracle:cli @gap:extract-project-errors
    Scenario: Project without strict is not silently verified
      Given a temp project whose tsconfig omits the "strict" compiler option
      When extraction runs with "--project <tsconfig>"
      Then the exit status is 0
      And the output contains no "TSL-E002" claim of refusal
      # GAP-EXTRACT-PROJECT-ERRORS: the contract — exit 2 with TSL-E002 on
      # stderr — lands with project-error propagation.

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
