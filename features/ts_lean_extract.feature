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
  #
  # S52..S56 (T-P3-09, CCR-EL-263) are the user-visible contract of the Tier-1
  # ownership rules of ADR-EL-012 (EL-BEH-004, BEH-EL-013..016): what the
  # functional model cannot carry is refused with a located TSL-E3xx code,
  # only the offending declaration is refused, and every extracted module
  # states the realm assumptions verbatim.
  #
  # S66..S67 (T-P5-08, CCR-EL-330) are the user-visible contract of the Effect
  # library adapter of ADR-EL-016 (EL-BEH-007, BEH-EL-026..027): an Effect
  # operation is recognised by its declaration origin, never by its name, and
  # an Effect construct outside the admitted surface is refused, located, on
  # its own declaration, never turned into an opaque external.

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
      Then the exit status is 0
      And no diagnostic cites "TSL-E251" or "TSL-E213"
      And the summary line reads "extract: 1 declarations, 1 extracted, 0 refused, 0 error diagnostics"
      And the output directory contains "program.tsir.json"
      # An unrecognized callee refuses with TSL-E251 (generator outside a
      # registered block owner) or TSL-E213 (callee does not resolve). The
      # renamed callee reaches the registered gen block owner through its
      # origin, and since T-P5-03b the gen block lowers, so the declaration
      # extracts.

  Rule: a mutation another name can observe is refused, an unaliased local update extracts
    @BDD-S52 @UC-TOOL @cmd:extract @verdict:VERIFIED @EV:cli-extract @criticality:high @oracle:cli
    Scenario: An interior assignment to a record another local holds is refused with a located TSL-E314
      Given a temp project where one function updates a local record another name holds and one updates a local record nobody else holds
      When extraction runs with "--project <tsconfig>"
      Then the exit status is 1
      And the diagnostics list contains "TSL-E314" at file "index.ts" line "5"
      And the summary line reads "extract: 3 declarations, 1 extracted, 1 refused, 1 error diagnostics"

  Rule: a closure never mutates a captured local
    @BDD-S53 @UC-TOOL @cmd:extract @verdict:VERIFIED @EV:cli-extract @criticality:high @oracle:cli
    Scenario: A callback that increments a captured counter is refused with a located TSL-E302
      Given a temp project where a callback increments a captured counter and a fold returns its accumulator
      When extraction runs with "--project <tsconfig>"
      Then the exit status is 1
      And the diagnostics list contains "TSL-E302" at file "index.ts" line "3"
      And the summary line reads "extract: 2 declarations, 1 extracted, 1 refused, 1 error diagnostics"

  Rule: identity is observed only on primitive operands
    @BDD-S54 @UC-TOOL @cmd:extract @verdict:VERIFIED @EV:cli-extract @criticality:high @oracle:cli
    Scenario: Record identity and record membership are refused, a primitive key comparison extracts
      Given a temp project comparing records by identity, comparing them by a primitive field, and searching an array of records for a record
      When extraction runs with "--project <tsconfig>"
      Then the exit status is 1
      And the diagnostics list contains "TSL-E303" at file "index.ts" line "3"
      And the diagnostics list contains "TSL-E304" at file "index.ts" line "8"
      And the summary line reads "extract: 4 declarations, 1 extracted, 2 refused, 2 error diagnostics"

  Rule: a reflective operation needs an exact value
    @BDD-S55 @UC-TOOL @cmd:extract @verdict:VERIFIED @EV:cli-extract @criticality:high @oracle:cli
    Scenario: Counting the keys of a record parameter that may carry excess keys is refused with a located TSL-E305
      Given a temp project counting the keys of a record parameter and reading one of its fields
      When extraction runs with "--project <tsconfig>"
      Then the exit status is 1
      And the diagnostics list contains "TSL-E305" at file "index.ts" line "2"
      And the summary line reads "extract: 3 declarations, 1 extracted, 1 refused, 1 error diagnostics"

  Rule: the realm is assumed out loud, and a reflected realm operation is refused
    @BDD-S56 @UC-TOOL @cmd:extract @verdict:VERIFIED @EV:cli-extract @criticality:high @oracle:cli
    Scenario: Reflect.get is refused with a located TSL-E310 and the extracted module states the eight realm assumptions
      Given a temp project reading a record field through Reflect.get and directly
      When extraction runs with "--project <tsconfig> --out <dir>"
      Then the exit status is 1
      And the diagnostics list contains "TSL-E310" at file "index.ts" line "3"
      And the summary line reads "extract: 3 declarations, 1 extracted, 1 refused, 1 error diagnostics"
      And the TSIR module "index.ts" states the eight realm assumptions verbatim

  Rule: an Effect operation is recognised by its declaration origin, never by its name
    @BDD-S66 @UC-TOOL @cmd:extract @verdict:VERIFIED @EV:cli-extract @criticality:high @oracle:cli
    Scenario: An aliased Effect.succeed lowers to the adapter row, and a program function named succeed in a module named Effect stays a program call
      Given a temp project calling Effect.succeed under an alias and a program function named succeed from a program module named Effect
      When extraction runs with "--project <tsconfig> --out <dir>"
      Then the exit status is 0
      And the summary line reads "extract: 3 declarations, 3 extracted, 0 refused, 0 error diagnostics"
      And the TSIR declaration "v:index.ts#viaAdapter" calls the library model "pkg:effect/Effect#succeed"
      And the TSIR declaration "v:index.ts#viaProgram" calls the program function "v:Effect.ts#succeed" and no Effect library model

  Rule: an Effect construct outside the admitted surface is refused, located, on its own declaration
    @BDD-S67 @UC-TOOL @cmd:extract @verdict:VERIFIED @EV:cli-extract @criticality:high @oracle:cli
    Scenario: Effect.die is refused with a located TSL-E401 and a throw inside Effect.gen with a located TSL-E404, while an admitted gen block extracts
      Given a temp project with an admitted Effect.gen block, an Effect.die and a throw inside an Effect.gen body
      When extraction runs with "--project <tsconfig> --out <dir>"
      Then the exit status is 1
      And the diagnostics list contains "TSL-E401" at file "index.ts" line "7"
      And the diagnostics list contains "TSL-E404" at file "index.ts" line "10"
      And the summary line reads "extract: 3 declarations, 1 extracted, 2 refused, 2 error diagnostics"
      And the TSIR declaration "v:index.ts#admitted" calls the library model "pkg:effect/Effect#gen"
      And the TSIR module "index.ts" holds no external of the effect package
