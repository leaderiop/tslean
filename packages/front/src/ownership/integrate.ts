import { metAgain, walkExpr, walkStmts, type TsirVisitor, type DeclId, type TsirExpr, type TsirProgram, type TsirType } from "@ts-lean/tsir"
import { builtinCallOf } from "@ts-lean/tsir/builtins"
import type { LibraryRegistry } from "../registry/index.ts"
import { analyzeExactness, argumentNarrowingRefusals, type ExactnessAssumption, type ExactnessViolation, type RealmReliance } from "./exact.ts"
import { externalHandOffs, type CallersOf, type HandOffReliance } from "./external.ts"
import { checkIdentityKey, isPrimitiveIdentityType, type IdentityOptions } from "./identity.ts"
import { analyzeLocalMutation } from "./local.ts"
import { analyzeParamOwnership } from "./params.ts"

/** The ownership passes on the lowered program (T-P3-08, spec 007, ADR-EL-012).
 *
 * Before this task the passes ran only in unit tests (review B12). Extraction
 * now runs them after the effect summaries and the thrown types are final,
 * and a finding REFUSES its declaration (`extract.ts`, through the same
 * post-lowering refusal as the thrown-type rules, with the `TSL-E217` closure
 * over its users):
 *
 *  - R-Escape and R-LiveIteration (`local.ts`: `TSL-E300`, `TSL-E306`);
 *  - R-UniqueParam and R-ThrowPath (`params.ts`: `TSL-E301`, `TSL-E307`);
 *  - the collection half of R-Identity (`TSL-E304`, here): an `includes` /
 *    `indexOf` / `lastIndexOf` whose searched value is not primitive, and every
 *    `Map` key / `Set` element type that is not primitive, wherever it occurs
 *    (a parameter, a result, a local, any expression): a `Set` of records
 *    dedupes by reference in JavaScript and structurally in the model, before
 *    any membership test runs. The `===` half (`TSL-E303`) and R-Capture
 *    (`TSL-E302`, both halves) are enforced by the lowering itself (T-P0-30,
 *    T-P0-34) and are not repeated here.
 *
 *  - R-External (`external.ts`, `TSL-E309`, T-P3-10): a value that can hold a
 *    writable slot, and is not uniquely owned, handed to an uncontracted
 *    external (a package export, a host global outside ECMA-262) or to a
 *    function value whose body is not in the program; and a function value
 *    of unknown body handed to a built-in that calls it over a writable
 *    operand. A function the caller of an export supplies is admitted and
 *    returned as a reliance (`handOffs`, D-30);
 *
 *  - R-Exact (`exact.ts`, `TSL-E305`), enforced since T-P3-11 (H-12 option b):
 *    a first-position spread over a non-exact value of a declared record is
 *    admitted under realm assumption 6 and returned as a reliance, not a
 *    finding; everything else R-Exact finds refuses its declaration.
 *
 *  - a wider record value at a record class argument (`exact.ts`, `TSL-E214`,
 *    T-P6-70): the lowering defers T-P6-67's refusal of an argument of a
 *    program function's call to here, where the callee's TSIR shows whether
 *    the narrowed value can leave it (result, other parameters, throws, uses).
 *
 * Today the lowering already refuses every in-place write (`TSL-E313`,
 * `TSL-E314`, T-P0-47), so on programs it extracts the mutation rules find
 * nothing; they are the net for the shapes those refusals will stop covering
 * (T-P2-31, T-P0-48) and for TSIR produced by other front-ends. */

export type OwnershipRefusalCode = "TSL-E214" | "TSL-E300" | "TSL-E301" | "TSL-E304" | "TSL-E305" | "TSL-E306" | "TSL-E307" | "TSL-E309"

export interface OwnershipRefusal {
  readonly decl: DeclId
  readonly code: OwnershipRefusalCode
  readonly message: string
}

export interface OwnershipOptions {
  /** The library registry: the `throws` of a library model for R-ThrowPath. */
  readonly registry?: LibraryRegistry
  /** The declared `//@ exact <param>` boundaries per function (T-P3-11). */
  readonly exactParamNames?: ReadonlyMap<DeclId, readonly string[]>
  /** Who can call a function, for R-External (D-30). Without it, one that is not exported may have callers the program does not hold. */
  readonly callers?: CallersOf
}

export interface OwnershipFindings {
  /** The findings that refuse their declaration, one per (declaration, code,
   * message), in a deterministic order. */
  readonly refusals: readonly OwnershipRefusal[]
  /** Every `TSL-E305` finding (each is also a refusal). */
  readonly exactness: readonly ExactnessViolation[]
  /** The declarations that rely on realm assumption 6 (spec 007 §6). */
  readonly reliances: readonly RealmReliance[]
  /** The reflective reads accepted through a declared `//@ exact` boundary. */
  readonly exactAssumptions: readonly ExactnessAssumption[]
  /** The calls that hand a writable value to a function the caller of an export supplies (D-30, spec 007 §9). */
  readonly handOffs: readonly HandOffReliance[]
}

/** Run every wired pass over the program. Pure: the program is not changed. */
export function ownershipFindings(program: TsirProgram, options: OwnershipOptions = {}): OwnershipFindings {
  const local = analyzeLocalMutation(program)
  const params = analyzeParamOwnership(program, options.registry === undefined ? {} : { registry: options.registry })
  const exact = analyzeExactness(program, options.exactParamNames === undefined ? {} : { exactParamNames: options.exactParamNames })
  const exactness = exact.violations
  const external = externalHandOffs(program, options.callers)
  const findings: OwnershipRefusal[] = [
    ...local.violations,
    ...params.violations,
    ...identityKeyViolations(program),
    ...external.violations,
    ...exactness,
    ...argumentNarrowingRefusals(program),
  ]
  const seen = new Set<string>()
  const refusals = findings
    .filter((f) => {
      const key = `${f.decl}\u0000${f.code}\u0000${f.message}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => (a.decl === b.decl ? a.code.localeCompare(b.code) : a.decl.localeCompare(b.decl)))
  return { refusals, exactness, reliances: exact.reliances, exactAssumptions: exact.assumptions, handOffs: external.reliances }
}

/** Fill every function's `ownership` field (spec 007 §2: `ownedLocals`,
 * `borrowedLocals`, `escapingLocals`, disjoint) from the local analysis of the
 * FINAL program (after the refusals). */
export function attachOwnershipFacts(program: TsirProgram): void {
  const facts = analyzeLocalMutation(program).ownershipByFn
  for (const module of program.modules) {
    for (const fn of module.functions) {
      ;(fn as { ownership: unknown }).ownership = facts.get(fn.id) ?? null
    }
  }
}

/** The collection half of R-Identity (spec 007 §5, `TSL-E304`). */
export function identityKeyViolations(program: TsirProgram): readonly OwnershipRefusal[] {
  const enums = new Set<string>()
  for (const module of program.modules) for (const decl of module.types) if (decl.k === "enum") enums.add(decl.id)
  const opts: IdentityOptions = { isEnumDecl: (decl) => enums.has(decl) }
  const out: OwnershipRefusal[] = []
  /** Every reason inside one declaration: the types it declares and every
   * expression's type, and the searched value of every membership call. */
  const scan = (decl: DeclId, declared: readonly (TsirType | undefined)[], visit: (visitor: TsirVisitor) => void): void => {
    const reasons = new Set<string>()
    const keyed = (type: TsirType | undefined): void => {
      const bad = identityKeyedIn(type, opts)
      if (bad !== undefined) reasons.add(bad)
    }
    for (const type of declared) keyed(type)
    visit({
      stmt: (statement) => {
        if (statement.k === "let") keyed(statement.type)
      },
      expr: (expr) => {
        keyed((expr as { readonly type?: TsirType }).type)
        if (expr.k === "lambda") for (const param of expr.params) keyed(param.type)
        // A membership search (`includes` / `indexOf` / `lastIndexOf`) compares by identity.
        const call = builtinCallOf(expr)
        if (call === undefined || call.row.facts.membership === null) return
        const searched = (expr as { readonly args: readonly TsirExpr[] }).args[0]
        const type = (searched as { readonly type?: TsirType } | undefined)?.type
        if (type === undefined) return
        const verdict = checkIdentityKey(type, opts)
        if (!verdict.ok) reasons.add(`${call.ref.member}: ${verdict.reason}`)
      },
    })
    for (const reason of [...reasons].sort()) out.push({ decl, code: "TSL-E304", message: `${reason} (spec 007 R-Identity)` })
  }
  for (const module of program.modules) {
    for (const fn of module.functions) {
      scan(fn.id, [...fn.params.map((p) => p.type), fn.result], (visitor) => walkStmts(fn.body, visitor))
    }
    for (const constant of module.constants) {
      scan(constant.id, [constant.type], (visitor) => walkExpr(constant.value, visitor))
    }
  }
  return out
}

/** The first `Map` key or `Set` element type inside `type` that is not
 * primitive (through arrays, tuples, options, maps, sets and function types). */
function identityKeyedIn(type: TsirType | undefined, opts: IdentityOptions, met: Set<object> = new Set()): string | undefined {
  if (type === undefined || metAgain(type, met)) return undefined
  switch (type.k) {
    case "map":
      if (!isPrimitiveIdentityType(type.key, opts)) return `a Map keyed by ${type.key.k === "ref" ? type.key.decl : type.key.k} compares keys by reference`
      return identityKeyedIn(type.value, opts, met)
    case "set":
      if (!isPrimitiveIdentityType(type.elem, opts)) return `a Set of ${type.elem.k === "ref" ? type.elem.decl : type.elem.k} compares elements by reference`
      return undefined
    case "array":
      return identityKeyedIn(type.elem, opts, met)
    case "option":
      return identityKeyedIn(type.some, opts, met)
    case "tuple":
      for (const elem of type.elems) {
        const found = identityKeyedIn(elem, opts, met)
        if (found !== undefined) return found
      }
      return undefined
    case "fn":
      for (const param of [...type.params, type.result]) {
        const found = identityKeyedIn(param, opts, met)
        if (found !== undefined) return found
      }
      return undefined
    case "lib":
      for (const arg of type.args) {
        const found = identityKeyedIn(arg, opts, met)
        if (found !== undefined) return found
      }
      return undefined
    default:
      return undefined
  }
}
