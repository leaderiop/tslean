/** Calls whose result the program does not fix (T-P6-89, T-P6-293; EL-COMP-013 §3).
 *
 * An `extCall` is emitted as one `opaque` Lean constant applied to its operands (`packages/translate/src/externals.ts`), so
 * two calls with equal operands are equal by `rfl`: `Math.random() - Math.random() = 0` had a proof, and so had
 * `performance.now() - performance.now() = 0`. That is only true of an external that is a function of its operands. The
 * built-in catalogue says which are (`externalFixity`), and a registry entry can say it of a package function
 * (`LibraryModelEntry.deterministic`; none does today); a declaration that calls any other is refused, wherever the call
 * sits: one call is enough, because two calls of the declaration are then equal too. A clock read has a model and is no
 * external (`clock.ts`); randomness and the rest have none.
 *
 * It must be a function of its ENCODED operands too (T-P6-293): `JSON.stringify(p) === JSON.stringify(q)` had a proof for two
 * records that differ in the order of their keys, which no Lean record has. `externalOperands` (the built-in catalogue) judges
 * each operand; one that lost a detail the member reads, which the program does not fix and a run does not see, is refused
 * here. A fraction stops the run instead: the translator emits that check. -0 has a term of its own and is handed on as it is.
 *
 * A function the program is GIVEN is no external (T-P6-91): it is an input of the theorem, a Lean function, so
 * `f() - f()` is 0 or NaN for every `f`, and `viaFn(Math.random)` is not. One call of it is modelled well, so it is not
 * refused: each such call relies on the function answering equal calls equally, a located `external` assumption
 * ({@link functionInputAssumptions}). Equal is equal in the model there too, so the assumption also says that the function
 * tells apart no two values the model holds as one (T-P6-293): `f({}) - f({ a: undefined })` is 0 or NaN for every Lean `f`. `MERGED_VALUES` lists them. */
import { FUNCTION_INPUT_CLAUSES, idName, initialisersIn, mergedValuesInWords, programTypeTable, walkExpr, walkStmts, type Assumption, type Initialiser, type LibModelId, type SourceSpan, type TsirConst, type TsirExpr, type TsirFunction, type TsirProgram, type TsirVisitor, type TypeTable } from "@ts-lean/tsir"
import { externalFixity, externalOperands, type OperandLoss } from "@ts-lean/tsir/builtins"
import { callbackArguments, declsOf, furtherByLibrary } from "./callback-arguments.ts"
import type { LateRefusal } from "./diagnostics.ts"
import { listExactConstantReflection } from "./ownership/exact.ts"
import { spanKey, type HandOffReliance } from "./ownership/external.ts"
import type { LibraryRegistry } from "./registry/index.ts"
import type { LibraryApplications, Scope, Source } from "./function-sources.ts"
import { answersOf, calledOperands, functionSources } from "./function-sources.ts"

type ExternalCall = Extract<TsirExpr, { readonly k: "extCall" }>

/** What each loss is, in a message. */
const LOSSES: Readonly<Record<OperandLoss, string>> = {
  keys: "holds an object with declared keys, and the model does not know which keys it has at run time nor their order",
  object: "holds an object whose identity or state (frozen, sealed) the model does not have",
  code: "holds a function, and the model does not have its text nor tell apart two functions it cannot run",
  uninterpreted: "holds a value the model does not look into",
  void: "holds a value of type `void`, which may be any value",
}

/** Why the call has no value in the model, or `null` when its operands, as the model holds them, fix its result. */
function problem(call: ExternalCall, registry: LibraryRegistry, types: TypeTable, initialiser: Initialiser): string | null {
  const fixity = externalFixity(call.ext)
  const name = call.ext.replace(/^x:/, "")
  if (fixity !== "fixed" && registry.get(`pkg:${name}` as LibModelId)?.deterministic !== true) {
    const why = fixity === "varies" ? "gives a result its arguments do not determine" : "is an external the model knows nothing about: its result may differ between two calls with the same arguments"
    return `\`${name}\` ${why}, and the model would hold it as one fixed function of them, so two calls would be provably equal`
  }
  const operands = externalOperands(call, types, initialiser)
  const judged = [...(operands.receiver === undefined ? [] : [{ what: "its receiver", operand: operands.receiver }]), ...operands.args.map((operand, i) => ({ what: `argument ${i + 1}`, operand })), ...(operands.result === undefined ? [] : [{ what: "its result", operand: operands.result }])]
  for (const { what, operand } of judged) {
    // Which `void` is known to be `undefined` is seen by the translator, which refuses the read of any other (`void-values.ts`).
    if ("lost" in operand && operand.lost !== "void") return `\`${name}\` may read what the model drops from its operands: ${what} ${LOSSES[operand.lost]}, so two calls with different results would be provably equal`
  }
  return null
}

/** The declarations that call an external whose result its operands, as the model holds them, do not fix, each refused
 * `TSL-E214` at its first such call. */
export function externalReadRefusals(program: TsirProgram, registry: LibraryRegistry): readonly LateRefusal[] {
  // `Object.keys` and the like of an exact module constant become the list they return at the end of the extraction
  // (T-P6-24), so they are judged as that list. The rewrite replaces the modules of the program it is given: a copy here.
  const listed: TsirProgram = { ...program }
  listExactConstantReflection(listed)
  const types = programTypeTable(listed.modules)
  const out: LateRefusal[] = []
  const constants = new Map(listed.modules.flatMap((module) => module.constants).map((constant) => [String(constant.id), constant.value]))
  const judge = (decl: TsirFunction | TsirConst, walk: (visitor: TsirVisitor) => void): void => {
    const initialiser = initialisersIn(decl, (id) => constants.get(id))
    let first: { readonly why: string; readonly span: SourceSpan } | undefined
    walk({
      expr: (e) => {
        if (first !== undefined || e.k !== "extCall") return
        const why = problem(e, registry, types, initialiser)
        if (why !== null) first = { why, span: e.span }
      },
    })
    if (first !== undefined) out.push({ decl: decl.id, code: "TSL-E214", message: `line ${first.span.line}: ${first.why}`, span: first.span })
  }
  for (const module of listed.modules) {
    for (const constant of module.constants) judge(constant, (visitor) => walkExpr(constant.value, visitor))
    for (const fn of module.functions) judge(fn, (visitor) => walkStmts(fn.body, visitor))
  }
  return out
}

/** The id prefix of a reliance on a function input (T-P6-91): `a:function-input.<declaration>.<n>`, `n` from 1 in the
 * order of the declaration's body. The id names the declaration, so `ts-lean verify` attributes the entry by it: the
 * instances of one generic share their span. */
export const FUNCTION_INPUT_PREFIX = "a:function-input."

/** What the entry of a call adds when the call hands the function a value it could write (D-30). */
const HAND_OFF_CLAUSE = `; it is also assumed ${FUNCTION_INPUT_CLAUSES.writes} (EL-COMP-007 §9 R-External, ASSUMED): one that writes it, during the call or later, breaks every claim about this declaration`

/** Every reliance of the program on a function input (T-P6-91; EL-COMP-013 §3), by module path: one located assumption
 * per call of a function value whose body the program does not show, whoever makes the call. The call is
 *
 *  - the program's own (`f()`, `f` a parameter, a field, an element, or the result of a call of one of these);
 *  - a library function's, which calls the operand it is handed (`xs.sort(f)`);
 *  - an adapter's (`library`): a port operation, whose handler is bound outside the program, an operand a row calls, or the
 *    run of a computation the program does not build (`yield* e`): the model holds one as a function of its services, so
 *    two runs of it are equal like two calls of a function.
 *
 * A function value is KNOWN, and has no entry, when every value it can be is a lambda or a function of the program: the
 * calls in that body are judged where they are, and a theorem about a caller lists them (`deps`).
 *
 * `handOffs`: the calls R-External admits because the function comes from the caller of an export (D-30, EL-COMP-007 §9).
 * The entry of such a call also states that the function neither writes nor keeps what it is handed. */
export function functionInputAssumptions(program: TsirProgram, library: LibraryApplications, handOffs: readonly HandOffReliance[] = []): ReadonlyMap<string, readonly Assumption[]> {
  const origins = functionSources(program, library)
  const { stated: further } = callbackArguments(program, origins)
  const decls = declsOf(program)

  const ANSWERS = `answers equal calls equally (any ${library.noun} it returns has the same outcome on each run)`
  const RUNS = "has the same outcome on each run with the same services"
  /** What the entry of a computation adds that the program does not build (T-P6-804): the model has no other end. */
  const endsOnce = (subject: string): string => `; it is also assumed that ${subject} ${FUNCTION_INPUT_CLAUSES.ends}`
  const UNBUILT_ENDS = endsOnce(`an ${library.noun} that the program does not build`)
  /** Whether a function of `sources` answers a computation the program does not build. */
  const answersUnbuilt = (sources: readonly Source[]): boolean =>
    sources.some((source) => source !== "unknown" && answersOf(source.body).some((value) => origins.appliedAs(value.type) === "computation" && origins.of(value, source.scope).includes("unknown")))
  const callKey = (decl: string, span: SourceSpan): string => `${decl} ${spanKey(span)}`
  const relied = new Set(handOffs.map(({ decl, span }) => callKey(decl, span)))
  const stated = new Set<string>()
  const out = new Map<string, readonly Assumption[]>()
  for (const module of program.modules) {
    const found: Assumption[] = []
    const judge = (name: string, scope: Scope, walk: (visitor: TsirVisitor) => void): void => {
      let n = 0
      const assume = (span: SourceSpan, what: string, more = ""): void => {
        n += 1
        const key = callKey(scope.owner, span)
        stated.add(key)
        found.push({ id: `${FUNCTION_INPUT_PREFIX}${name}.${n}`, k: "external", span, note: `function input (EL-COMP-013 §3, ASSUMED): ${what}, as the Lean function the model applies does; one that reads a clock, randomness or state it keeps, or ${FUNCTION_INPUT_CLAUSES.answers} (${mergedValuesInWords()}), breaks every claim about this call${more}${relied.has(key) ? HAND_OFF_CLAUSE : ""}` })
      }
      const label = (e: TsirExpr): string => (e.k === "var" ? ` \`${idName(e.ref)}\`` : e.k === "field" ? ` \`${e.name}\`` : "")
      /** The operands `by` calls or runs, judged one by one; with `runs`, `by` also runs the computation a function operand
       * answers (`Effect.flatMap(a, () => e)`). */
      const applied = (operands: readonly TsirExpr[], by: string, span: SourceSpan, runs: boolean, call?: ExternalCall | Extract<TsirExpr, { readonly k: "libCall" }>): void => {
        for (const operand of operands) {
          const as = origins.appliedAs(operand.type)
          if (as === null) continue
          const sources = origins.of(operand, scope)
          const unknown = sources.includes("unknown")
          if (as === "function" && unknown) assume(span, `the function value${label(operand)}, which ${by} calls and whose body the program does not show, ${ANSWERS}`, `${call === undefined ? "" : furtherByLibrary(call, operand, decls, (part) => origins.of(part, scope).includes("unknown"))}${origins.answersComputation(operand.type) ? UNBUILT_ENDS : ""}`)
          else if (unknown) assume(span, `the ${library.noun} value${label(operand)}, which ${by} runs and the program does not build, ${RUNS}`, UNBUILT_ENDS)
          else if (runs && as === "function" && answersUnbuilt(sources)) assume(span, `an ${library.noun} value the program does not build, answered by the function ${by} calls and run by it, ${RUNS}`, UNBUILT_ENDS)
        }
      }
      walk({
        expr: (e) => {
          if (e.k === "call") {
            if (!origins.ofName(e.callee, scope).includes("unknown")) return
            assume(e.span, `the function value \`${idName(e.callee)}\`, whose body the program does not show, ${ANSWERS}`, origins.appliedAs(e.type) === "computation" ? UNBUILT_ENDS : "")
          } else if (e.k === "yieldStar") {
            applied([e.arg], "this `yield*`", e.span, false)
          } else if (e.k === "libCall" || e.k === "extCall") {
            const adapted = e.k === "libCall" ? library.applied(e) : undefined
            if (adapted !== undefined) {
              if ("handler" in adapted) assume(e.span, `the handler bound to the port operation \`${adapted.handler}\` ${ANSWERS}`, origins.appliedAs(e.type) === "computation" ? endsOnce("a port operation") : "")
              else applied(adapted.operands, adapted.by, e.span, true)
              return
            }
            const { by, operands } = calledOperands(e, origins)
            applied(operands, by, e.span, false, e)
          }
        },
      })
      for (const { span, note } of further.get(scope.owner) ?? []) {
        n += 1
        found.push({ id: `${FUNCTION_INPUT_PREFIX}${name}.${n}`, k: "external", span, note: `function input (EL-COMP-013 §3, ASSUMED): ${note}; one that reads one of them breaks every claim about this declaration` })
      }
    }
    for (const fn of module.functions) judge(fn.name, origins.scopeOf(fn), (visitor) => walkStmts(fn.body, visitor))
    for (const constant of module.constants) {
      const walk = (visitor: TsirVisitor): void => walkExpr(constant.value, visitor)
      judge(constant.name, origins.scopeOf(constant), walk)
    }
    if (found.length > 0) out.set(module.path, found)
  }
  // A reliance that reached no entry would be trust the report does not show.
  const silent = [...relied].find((key) => !stated.has(key))
  if (silent !== undefined) throw new Error(`ts-lean/front: internal error: the hand-off reliance at ${silent} has no function-input entry (D-30)`)
  return out
}
