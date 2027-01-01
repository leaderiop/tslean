import { OperationLog } from "../operations.ts"
import { constantFlows, functionFlows, programFlowContext } from "@ts-lean/tsir"
import type { DeclFlows, ProgramFlowContext, TsirConst, TsirFunction, TsirType } from "@ts-lean/tsir"
import { BUILTIN_FLOW_FACTS } from "@ts-lean/tsir/builtins"
import type { ConversionOverride } from "../emission.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../lean-names.ts"
import type { LeanNames } from "../lean-names.ts"
import type { ProgramIndex } from "../program.ts"
import { TranslatorRefusal } from "../refusal.ts"
import type { DeclarationScope, Emitters } from "../scope.ts"
import { typeTextKey } from "../shapes.ts"
import type { Run } from "./run.ts"
import type { Scope } from "./values.ts"

/** The scope the run asks the emission (`expr.ts`) a question in, the flow sites of a declaration, and the Lean type of a type. */

const flowContexts = new WeakMap<ProgramIndex, ProgramFlowContext>()

const declarationFlows = new WeakMap<TsirFunction | TsirConst, DeclFlows>()

/** The flow sites of the declaration `home`. */
export function flowsOf(home: TsirFunction | TsirConst, program: ProgramIndex): DeclFlows {
  let flows = declarationFlows.get(home)
  if (flows === undefined) {
    let context = flowContexts.get(program)
    if (context === undefined) {
      const { signature, ...rest } = programFlowContext(program.modules)
      // A call of a missing function is `TSL-E507`'s (`translation.ts#withMissingCallees`).
      context = { ...rest, signature: (callee) => signature(callee) ?? [] }
      flowContexts.set(program, context)
    }
    flows = "params" in home ? functionFlows(home, context, BUILTIN_FLOW_FACTS) : constantFlows(home, context, BUILTIN_FLOW_FACTS)
    declarationFlows.set(home, flows)
  }
  return flows
}

/** A question is answered without the emission of a part: one that asked for it would be a defect of the translator, never an answer. */
const noTerm = (): never => {
  throw new Error("the reference run of a constant asked the emission for a term")
}
const NO_EMISSION: Emitters = { expr: noTerm, stmts: noTerm, text: noTerm, elements: noTerm }

/** The scope the run asks the emission a question in (`convert.ts#conversion`, `expr/landing.ts#checkedClaims`, `expr/claims.ts#checksResult`): no term is made of the answer,
 * so the names it hands out are never read. `locals`: the type each local is held at. */
export function questionScope(home: TsirFunction | TsirConst, program: ProgramIndex, lean: LeanNames, locals: Map<string, TsirType>): DeclarationScope {
  return {
    program,
    emit: NO_EMISSION,
    lean,
    names: { source: home, local: (id) => id, fresh: (base) => base, invented: new Set() },
    flows: flowsOf(home, program),
    errName: "ε",
    backward: null,
    writtenBack: new Set(),
    rebindings: new Map(),
    thrownType: null,
    resultType: { k: "void" },
    locals,
    matched: new Map(),
    unread: new Set(),
    chosenByStep: new Set(),
    cutsLists: false,
    pieces: new Set(),
    clock: null,
    operations: new OperationLog(),
  }
}

/** The type each local in `scope` is held at, by its id, as a {@link DeclarationScope} gives it: looked up, never copied. */
class HeldTypes extends Map<string, TsirType> {
  readonly scope: Scope
  constructor(scope: Scope) {
    super()
    this.scope = scope
  }
  override get(id: string): TsirType | undefined {
    return this.scope.find(id)?.t
  }
}

/** A question to the emission about a part of a program (an expression, a statement, a place), asked at a scope; `otherwise` is the answer where
 * the emission refuses: the declaration has no emission then. It is asked once for each part, whichever constants run it and how often
 * (T-P6-708): a part is in one declaration and has one consumer, and a local is held at one type wherever it runs. `use` is how that
 * consumer takes the value. */
export function question<N extends object, T>(ask: (part: N, ctx: DeclarationScope, use: ConversionOverride) => T, otherwise: (part: N) => T): (run: Run, scope: Scope, part: N, use?: ConversionOverride) => T {
  const programs = new WeakMap<ProgramIndex, WeakMap<N, { readonly answer: T }>>()
  return (run, scope, part, use = {}) => {
    let known = programs.get(run.program)
    if (known === undefined) programs.set(run.program, (known = new WeakMap()))
    let kept = known.get(part)
    if (kept === undefined) {
      try {
        kept = { answer: ask(part, questionScope(scope.home, run.program, namesOf(run), new HeldTypes(scope)), use) }
      } catch (error) {
        if (!(error instanceof TranslatorRefusal)) throw error
        kept = { answer: otherwise(part) }
      }
      known.set(part, kept)
    }
    return kept.answer
  }
}

const programNames = new WeakMap<ProgramIndex, LeanNames>()

export function namesOf(run: Run): LeanNames {
  let names = programNames.get(run.program)
  if (names === undefined) programNames.set(run.program, (names = leanNames(run.program, DEFAULT_LEAN_ROOT)))
  return names
}

/** A key of the Lean type of `type`, as `emission.ts#sameText` compares it. */
export function leanTypeOf(run: Run, type: TsirType): string {
  return typeTextKey(type, { decls: run.program.facts.types, names: namesOf(run) })
}
