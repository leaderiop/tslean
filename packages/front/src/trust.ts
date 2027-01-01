import type { Assumption, AssumptionId, SourceSpan, TsirType } from "@ts-lean/tsir"
import type { CheckerAdapter, Node, SourceFile, TypeRef, VariableDeclaration, VariableDeclarationList } from "./tsapi.ts"
import { certain, CheckerPanicError, InfiniteLiteralTypeError, SyntaxKind } from "./tsapi.ts"
import { commentsOf } from "./comments.ts"
import { spanOf } from "./span.ts"

/** Trust annotator (T-P0-10, TSL-S4): every silent trust point becomes an
 * explicit assumption — `@ts-ignore`/`@ts-expect-error` comments, `any`-typed
 * values, and function parameters typed `number` (whose inputs range over
 * all JS numbers). Casts (`as`) and non-null assertions (`!`) already record
 * `assumeCast` expressions during lowering; this module scans what the
 * lowering cannot see. */

let assumptionCounter = 0

/** Restart the trust assumption ids (`a:trust-1`, …) for one extraction: the
 * counter is module state, so a second extraction in the same process used to
 * continue where the first stopped and produce a different program (T-P3-08,
 * found by the in-process determinism test). */
export function resetTrustAssumptionIds(): void {
  assumptionCounter = 0
}

function nextAssumptionId(): AssumptionId {
  assumptionCounter += 1
  return `a:trust-${assumptionCounter}`
}

/** The lines with a comment that suppresses an error (`@ts-ignore`, `@ts-expect-error`), which may sit before any
 * statement or deep inside a function body. A text that mentions one suppresses nothing (T-P6-357). `@ts-expect-error`
 * on an error-free line is a compile error the loader refuses already, so nothing is double reported here. */
export function scanTsIgnoreComments(sourceFile: SourceFile, adapter: CheckerAdapter, repoRoot: string): Assumption[] {
  void adapter
  const file = relPathOf(repoRoot, sourceFile.fileName)
  const assumptions: Assumption[] = []
  const { suppressions } = commentsOf(sourceFile)
  const lines = sourceFile.text.split("\n")
  let offset = 0
  // The ends rise from one to the next, as the lines do: each is passed once, however many there are.
  let next = 0
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (line === undefined) continue
    while (next < suppressions.length && suppressions[next]! <= offset) next++
    if (next === suppressions.length || suppressions[next]! > offset + line.length) {
      offset += line.length + 1
      continue
    }
    assumptions.push({
      id: nextAssumptionId(),
      k: "tsIgnore",
      span: { file, start: offset, end: offset + line.length, line: index + 1, column: 1 },
      note: "no assumption, a note: the `@ts-ignore` or `@ts-expect-error` here silences an error of TypeScript, and what an error of the types touches is refused (TSL-E254)",
    })
    offset += line.length + 1
  }
  return assumptions
}

/** What one walk of a module's nodes found: the `any`-typed values, and the
 * nodes whose type the checker could not answer (a contained native panic). An
 * unknown is NOT "no `any` here": the declaration holding it is refused by the
 * caller (T-CHK-20), never trusted as clean. */
export interface AnyScan {
  readonly anyValues: readonly SourceSpan[]
  readonly unknowns: readonly UnknownNode[]
}

/** A node the checker could not type. `declarator` is set when the node sits inside one declarator of a top-level
 * variable statement (`export const a = 1, b = [], c = 3`): every constant of that statement carries the statement's
 * span, so only the declarator says which of them holds the node (T-CHK-37). Its `name` is undefined for a binding
 * pattern, which holds no extracted declaration. A node of the statement outside every declarator (the statement, a
 * modifier, the declaration list) has no `declarator` and is held by each declaration of the statement. */
export interface UnknownNode extends SourceSpan {
  readonly declarator?: Declarator
}

/** A declarator of a top-level variable statement: its own `name` (undefined for a binding pattern) and the `names` of
 * every identifier declarator of the same statement, itself included, so a holder test can tell the declarator's own
 * instances (`name__<key>`) from a sibling whose name merely extends it (`g` and `g__x`, T-CHK-37). */
export interface Declarator {
  readonly name: string | undefined
  readonly names: readonly string[]
}

/** Where the walk is, relative to the top-level variable statements: the declarator is what holds an unknown. */
type Owner =
  | { readonly at: "other" }
  | { readonly at: "statement" }
  | { readonly at: "list"; readonly names: readonly string[] }
  | ({ readonly at: "declarator" } & Declarator)

interface Waiting {
  readonly node: Node
  readonly here: Owner
}
/** The type of a node, and whether the checker answered. */
type Answer = readonly [type: TypeRef | undefined, answered: boolean]

/** Of how many nodes the scan asks the type in one request. A panic costs one request more for each of them, so they are not all the nodes of a module. */
const ASKED_TOGETHER = 64

/** `any`-typed values are trust points: the checker's type carries no
 * information, so every consuming statement inherits unverified behavior.
 * The adapter's `typeFacts` separate `any` from the error type (whose flag
 * bits overlap `any`'s) by the intrinsic name, not the flag bits.
 *
 * The walk asks the checker about every node, and the checker panics on some
 * (the `[]` expression: T-CHK-20). A panicked query is contained here (the node
 * is recorded in `unknowns`, its children are still walked), so the scan never
 * throws and the program is not lost; it is not silently read as clean either. */
export function scanAnyTypedValues(sourceFile: SourceFile, adapter: CheckerAdapter, repoRoot: string): AnyScan {
  const anyValues: SourceSpan[] = []
  const unknowns: UnknownNode[] = []
  const seenSpans = new Set<string>()
  /** The type of `node`, and whether the checker answered. */
  const typeOf = (node: Node): Answer => {
    try {
      return [certain(() => adapter.typeAt(node)), true]
    } catch (error) {
      // Only a contained checker panic is set aside (T-CHK-13, T-CHK-41): any other error is a defect of the scan and is thrown,
      // never recorded as an unknown node and read as the checker panicking.
      if (!(error instanceof CheckerPanicError)) throw error
      // The type the checker cannot write is a numeric literal past the double range (T-CHK-35): a number, never `any`, so it is
      // answered. The declaration that spells or depends on it is refused `TSL-E218` by the lowering; a sibling declarator of
      // the same statement is not made "unanswered" by it.
      return [undefined, error instanceof InfiniteLiteralTypeError]
    }
  }
  const note = ({ node, here }: Waiting, [type, answered]: Answer): void => {
    if (!answered) {
      const at = spanOf(node, sourceFile, repoRoot)
      unknowns.push(here.at === "declarator" ? { ...at, declarator: { name: here.name, names: here.names } } : at)
    } else if (type !== undefined && adapter.typeFacts(type).has("any")) {
      const key = `${node.getStart(sourceFile)}:${node.getEnd()}`
      if (!seenSpans.has(key)) {
        seenSpans.add(key)
        anyValues.push(spanOf(node, sourceFile, repoRoot))
      }
    }
  }
  /** The types of many nodes in one request (T-P6-829: one for each node was half of all requests of a module of literals), or undefined after a
   * panic, which does not say which node it is about. */
  const typesOf = (nodes: readonly Node[]): readonly (TypeRef | undefined)[] | undefined => {
    try {
      return certain(() => adapter.typesAt(nodes))
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      return undefined
    }
  }
  let waiting: Waiting[] = []
  const ask = (): void => {
    const asked = waiting
    waiting = []
    const types = typesOf(asked.map(({ node }) => node))
    asked.forEach((each, i) => note(each, types === undefined ? typeOf(each.node) : [types[i], true]))
  }
  const walk = (node: Node, owner: Owner): void => {
    // Import declarations are never `any`-typed values, and querying the
    // type of a type-only import clause panics the TS 7 checker (its symbol
    // carries no value declared type — nil deref in
    // tryGetDeclaredTypeOfSymbol). Skip the subtree wholesale (T-P1-14).
    if (node.kind === SyntaxKind.ImportDeclaration || node.kind === SyntaxKind.ImportSpecifier || node.kind === SyntaxKind.ImportClause) {
      return
    }
    const here = ownerOf(node, owner)
    waiting.push({ node, here })
    if (waiting.length === ASKED_TOGETHER) ask()
    node.forEachChild((child) => walk(child, here))
  }
  sourceFile.forEachChild((statement) => walk(statement, statement.kind === SyntaxKind.VariableStatement ? { at: "statement" } : { at: "other" }))
  ask()
  return { anyValues, unknowns }
}

/** The owner of `node`, a child of a node owned by `parent`: a top-level variable statement's declaration list, then
 * each of its declarators (named by its identifier, undefined for a pattern); everything below a declarator is its. */
function ownerOf(node: Node, parent: Owner): Owner {
  if (parent.at === "statement" && node.kind === SyntaxKind.VariableDeclarationList) {
    return { at: "list", names: (node as VariableDeclarationList).declarations.flatMap((declaration) => declaratorName(declaration) ?? []) }
  }
  if (parent.at === "list" && node.kind === SyntaxKind.VariableDeclaration) return { at: "declarator", name: declaratorName(node), names: parent.names }
  return parent
}

/** The identifier a variable declarator binds; undefined for a binding pattern. */
function declaratorName(declaration: Node): string | undefined {
  const name = (declaration as VariableDeclaration).name
  return name.kind === SyntaxKind.Identifier ? name.text : undefined
}

/** The trust assumptions for a scan's `any`-typed values, ids assigned now (the
 * ids are a running counter, so the scan itself assigns none). */
export function anyAssumptions(scan: AnyScan): Assumption[] {
  return scan.anyValues.map((span): Assumption => ({
    id: nextAssumptionId(),
    k: "any",
    span,
    note: "no assumption, a note: this value has the type `any`, which is taken as `unknown`: a use that needs more of it is refused",
  }))
}

/** The number-input policy (JsNum inputs): a function whose parameters are
 * typed `number` is assumed to receive arbitrary JS numbers. Recorded ONCE
 * per function when at least one `number` parameter exists. */
export function numberInputAssumption(
  fnName: string,
  paramTypes: readonly TsirType[],
  span: { start: number; end: number; file: string; line: number; column: number },
  policy: { mode: "perFunction" | "off" },
): Assumption | null {
  if (policy.mode === "off") return null
  const hasNumberParam = paramTypes.some((t) => t.k === "num")
  if (!hasNumberParam) return null
  return {
    id: nextAssumptionId(),
    k: "numberInput",
    span,
    note: `${fnName}: numeric inputs range over all JS numbers`,
  }
}

function relPathOf(repoRoot: string, fileName: string): string {
  const root = repoRoot.endsWith("/") ? repoRoot : `${repoRoot}/`
  return fileName.startsWith(root) ? fileName.slice(root.length) : fileName
}
