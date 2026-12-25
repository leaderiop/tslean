import { idName } from "@ts-lean/tsir"
import type { DeclId, SourceSpan, TsirProgram } from "@ts-lean/tsir"
import { CheckerPanicError, certain, SyntaxKind, bindingKind } from "../tsapi.ts"
import type { CheckerAdapter, Node, Program, SourceFile, SymbolRef, TypeFact, TypeRef, VariableStatement } from "../tsapi.ts"
import { isEsDeclaration, isEsLibraryPath, resolveOrigin } from "../origin.ts"
import { spanOf } from "../span.ts"
import { catalogueRows } from "@ts-lean/tsir/builtins"
import type { DiagnosticCode } from "../diagnostics.ts"
import { regexSourceAt } from "./expr.ts"

/**
 * Module state that code the model does not run can change (T-P2-56, EL-COMP-005 §2.1).
 *
 * The model of a module is its extracted declarations: a constant is the value
 * its initializer computes, a function reads constants as those values. That
 * holds only if no OTHER code of the program writes the objects those
 * constants hold. Every piece of program code the model does not carry is such
 * code: a top-level statement that is not a declaration (`W.A = 5`,
 * `Object.defineProperty(G, …)`, `init()`, a loop), the initializer of a
 * declaration that is not extracted (`const z = bump(P)` with `bump` refused,
 * a `let`, a Layer), a class's static parts, a namespace body, `export default
 * <expr>`, the body of every refused function or class (anyone may call it), and
 * the field initializers of a class that has no `Class.constructor` (T-P6-150:
 * a derived class, or one with a field nothing gives a value; a client may
 * still construct it).
 *
 * The rule. For each such UNIT of unmodelled code, its reach is the set of
 * module-level declarations its code names, followed transitively through the
 * code of every declaration it names (a function it calls, a constant whose
 * value it uses, a class it constructs, a module it imports as a namespace or
 * dynamically). If the code of the reach writes anything (a property or element
 * assignment, `++`/`--`, `delete`, a built-in member that writes an operand (the catalogue's `writes`
 * fact), also through a computed key, a write to a
 * module-level binding) other than one level into an object it just allocated
 * in a local `const` (or `this` in a constructor whose base allocates) — never
 * a `new` that can return an existing object (`Proxy`, `Object`, a
 * constructor with `return`), nor an element of a container built from values
 * it did not allocate — every module-level declaration in the reach that holds state
 * (a non-primitive variable, a class, a non-`const` enum, a namespace, a
 * default-exported value) is TAINTED: refused `TSL-E244`, located at the
 * declaration, and every declaration of the program whose source names a
 * tainted one (a reader — through its code, or at compile time, as a
 * computed key does) is refused `TSL-E217`, transitively. `eval`, `with`,
 * the Function constructor by any route (`Function`, a `constructor` member,
 * the global object under a computed key) and a dynamic `import()`/`require`
 * of a computed specifier reach everything.
 *
 * What is trusted, as in extracted code: a package function neither writes
 * nor retains a user value handed to it (the external-contract model, spec 007
 * §9, `TSL-E309`), and the realm's built-ins are unmodified (spec 007 §10).
 * Code outside the program (a client of its exports) is not program code.
 */

export interface ModuleInitRefusal {
  readonly decl: DeclId
  readonly code: DiagnosticCode
  readonly message: string
  readonly span?: SourceSpan
}

interface OutcomeView {
  readonly decl: string
  readonly status: "extracted" | "refused" | "reexport" | "typeOnly"
  readonly span?: SourceSpan
}

/** A module-level declaration: one variable declaration of a variable
 * statement, or any other top-level statement. */
interface Unit {
  readonly key: string
  readonly file: SourceFile
  readonly rel: string
  /** The top-level statement. */
  readonly statement: Node
  /** The node whose code the unit is: the variable declaration, or the statement. */
  readonly node: Node
  readonly name: string
}

interface Summary {
  writes: boolean
  universal: boolean
  /** The scan of the unit met a contained checker panic: what it names is unknown, so it is a reader of every tainted unit (T-CHK-13). */
  unreadable: boolean
  readonly refs: Set<string>
  /** Modules whose every declaration the code can reach (a namespace object
   * used as a value, a dynamic import, `export *`). */
  readonly modules: Set<string>
  /** The refs the code may hand to a write as an object: every use but a read
   * of a primitive out of it (T-P0-69, `inertUse`). */
  readonly escapes: Set<string>
}

/** The member NAMES of the catalogue's rows (`@ts-lean/tsir/builtins`): this analysis runs on the
 * syntax, before a call has an origin, so a member is judged by name alone, for every owner. */
const CATALOGUE_ROWS = catalogueRows()

/** Members that write an operand (the `writes` fact). Iterator and generator members advance or close
 * their receiver; their protocol names are listed (every other member of those owners returns a new
 * iterator, which is not a write the program can observe by name). */
export const MUTATING_NAMES: ReadonlySet<string> = new Set([
  ...CATALOGUE_ROWS.filter((row) => row.facts.writes !== null && row.ref.family !== "Iterator").map((row) => row.ref.member),
  "next",
  "return",
  "throw",
])

/** Built-in members whose result is a container nothing else references
 * (the catalogue's `result: fresh`, by name). */
export const FRESH_NAMES: ReadonlySet<string> = new Set(CATALOGUE_ROWS.filter((row) => row.facts.result.k === "fresh" && row.ref.placement !== "constructor").map((row) => row.ref.member))

/** Built-in members that read an element of their receiver (`result: part` of the receiver) and write nothing. */
export const ELEMENT_READS: ReadonlySet<string> = new Set(
  CATALOGUE_ROWS.filter((row) => row.facts.writes === null && row.facts.result.k === "part" && row.facts.result.operand === "receiver").map((row) => row.ref.member),
)

/** The built-in containers: the owners with a member that returns a live iterator over the receiver (`result: view`). */
const CONTAINER_OWNERS: ReadonlySet<string> = new Set(CATALOGUE_ROWS.filter((row) => row.facts.result.k === "view").map((row) => row.ref.owner))

/** Members of a built-in container that only read their receiver (a fresh container stays fresh under them; a callback they
 * call sees elements, whose own writes are counted where they are, and so does an element's `toString`). `writes: null` is
 * not enough: a member that returns the receiver itself (`valueOf`) gives the container a second name. An iterator over it
 * (`values`) or a new container (`flat`, `union`) gives out elements, and no write through one of those is taken as fresh
 * (`freshOwned`). A program class inherits some of these members (`toString`; the `Set` operations when it extends `Set`):
 * its objects are no fresh containers in the first place (`freshContainer`). */
export const CONTAINER_READS: ReadonlySet<string> = new Set(
  CATALOGUE_ROWS.filter((row) => CONTAINER_OWNERS.has(row.ref.owner) && row.ref.placement === "instance" && row.facts.writes === null && row.facts.result.k !== "operand").map((row) => row.ref.member),
)

/** The receivers whose static members write their first argument. */
export const STATIC_OWNERS: ReadonlySet<string> = new Set(CATALOGUE_ROWS.filter((row) => row.ref.placement === "static" && row.facts.writes?.operand === "arg0").map((row) => row.ref.owner))

const PRIMITIVE: readonly TypeFact[] = ["stringLike", "numberLike", "bigintLike", "booleanLike", "enumLike", "esSymbolLike", "undefined", "null", "void", "never"]

/** Whether an assignment, a destructuring pattern or the head of a `for` loop stores into `node` (T-P6-174): the left side of
 * an assignment operator, an element of a pattern (with or without a default, at any depth), a `for-of` or `for-in` head,
 * each also in parentheses or under a type assertion. A literal is a pattern when it is itself such a target. */
function isAssignmentTarget(node: Node): boolean {
  const parent = node.parent
  if (parent === undefined) return false
  switch (parent.kind) {
    case SyntaxKind.ParenthesizedExpression:
    case SyntaxKind.AsExpression:
    case SyntaxKind.SatisfiesExpression:
    case SyntaxKind.TypeAssertionExpression:
    case SyntaxKind.NonNullExpression:
    case SyntaxKind.ArrayLiteralExpression:
    case SyntaxKind.ObjectLiteralExpression:
    case SyntaxKind.SpreadElement:
    case SyntaxKind.SpreadAssignment:
    case SyntaxKind.PropertyAssignment: // its value: a computed name is a node of its own
      return isAssignmentTarget(parent)
    case SyntaxKind.BinaryExpression: {
      const view = parent as unknown as { readonly left: Node; readonly operatorToken: Node }
      const op = view.operatorToken.kind
      return op >= SyntaxKind.FirstAssignment && op <= SyntaxKind.LastAssignment && same(view.left, node)
    }
    case SyntaxKind.ForOfStatement:
    case SyntaxKind.ForInStatement:
      return same((parent as unknown as { readonly initializer: Node }).initializer, node)
    default:
      return false
  }
}

function children(node: Node): Node[] {
  const out: Node[] = []
  node.forEachChild((child) => {
    if (child != null) out.push(child)
  })
  return out
}

function modifiersOf(node: Node): readonly Node[] {
  return (node as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []
}

function hasModifier(node: Node, kind: SyntaxKind): boolean {
  return modifiersOf(node).some((m) => m.kind === kind)
}

/** A top-level statement under `declare` (or `declare module "x"` / `declare
 * global`): it has no run-time code and no value in the program. */
export function isAmbientStatement(statement: Node): boolean {
  if (hasModifier(statement, SyntaxKind.DeclareKeyword)) return true
  if (statement.kind === SyntaxKind.ModuleDeclaration) {
    const name = (statement as unknown as { readonly name?: Node }).name
    if (name !== undefined && (name.kind === SyntaxKind.StringLiteral || name.kind === SyntaxKind.GlobalKeyword)) return true
  }
  return false
}

/** Whether a namespace body holds run-time code (TypeScript emits nothing for
 * a namespace of types only). */
export function isInstantiatedNamespace(statement: Node): boolean {
  const body = (statement as unknown as { readonly body?: Node }).body
  if (body === undefined) return false
  if (body.kind === SyntaxKind.ModuleDeclaration) return isInstantiatedNamespace(body)
  for (const inner of children(body)) {
    switch (inner.kind) {
      case SyntaxKind.InterfaceDeclaration:
      case SyntaxKind.TypeAliasDeclaration:
      case SyntaxKind.EmptyStatement:
        continue
      case SyntaxKind.ModuleDeclaration:
        if (isAmbientStatement(inner) || !isInstantiatedNamespace(inner)) continue
        return true
      case SyntaxKind.EnumDeclaration:
        if (hasModifier(inner, SyntaxKind.ConstKeyword) || hasModifier(inner, SyntaxKind.DeclareKeyword)) continue
        return true
      default:
        if (hasModifier(inner, SyntaxKind.DeclareKeyword)) continue
        return true
    }
  }
  return false
}

function strip(node: Node): Node {
  let at = node
  for (;;) {
    const inner = (at as unknown as { readonly expression?: Node }).expression
    if (
      inner !== undefined &&
      (at.kind === SyntaxKind.ParenthesizedExpression ||
        at.kind === SyntaxKind.AsExpression ||
        at.kind === SyntaxKind.SatisfiesExpression ||
        at.kind === SyntaxKind.TypeAssertionExpression ||
        at.kind === SyntaxKind.NonNullExpression)
    ) {
      at = inner
      continue
    }
    return at
  }
}

function isFunctionLike(node: Node): boolean {
  switch (node.kind) {
    case SyntaxKind.FunctionDeclaration:
    case SyntaxKind.FunctionExpression:
    case SyntaxKind.ArrowFunction:
    case SyntaxKind.MethodDeclaration:
    case SyntaxKind.Constructor:
    case SyntaxKind.GetAccessor:
    case SyntaxKind.SetAccessor:
    case SyntaxKind.ClassStaticBlockDeclaration:
      return true
    default:
      return false
  }
}

function same(a: Node | undefined, b: Node | undefined): boolean {
  return a !== undefined && b !== undefined && a.kind === b.kind && a.pos === b.pos && a.end === b.end
}

function textOf(node: Node | undefined): string | undefined {
  return node === undefined ? undefined : (node as unknown as { readonly text?: string }).text
}

function relPath(repoRoot: string, fileName: string): string {
  const root = repoRoot.endsWith("/") ? repoRoot : `${repoRoot}/`
  return fileName.startsWith(root) ? fileName.slice(root.length) : fileName
}

export interface ModuleInitInputs {
  readonly adapter: CheckerAdapter
  readonly program: Program
  readonly sourceFiles: readonly SourceFile[]
  readonly repoRoot: string
  /** The modules the extraction lowered (all of them, or the census's one). */
  readonly lowered: ReadonlySet<string>
  /** The outcomes when the unmodelled code was fixed (after lowering, the
   * thrown-type and ownership refusals). */
  readonly outcomes: readonly OutcomeView[]
}

/** The refusals the rule above makes: the tainted declarations (`TSL-E244`)
 * and their readers (`TSL-E217`), for every declaration the program holds or
 * the outcomes list as extracted. Deterministic (sorted by declaration id). */
export function moduleInitRefusals(inputs: ModuleInitInputs, present: ReadonlySet<string>): readonly ModuleInitRefusal[] {
  return new ModuleInitAnalysis(inputs).refusals(present)
}

class ModuleInitAnalysis {
  private readonly adapter: CheckerAdapter
  private readonly program: Program
  private readonly repoRoot: string
  private readonly files = new Map<string, SourceFile>()
  private readonly unitsByFile = new Map<string, Unit[]>()
  private readonly unitByKey = new Map<string, Unit>()
  private readonly summaries = new Map<string, Summary>()
  private readonly outcomesAt = new Map<string, OutcomeView[]>()
  private readonly lowered: ReadonlySet<string>

  constructor(inputs: ModuleInitInputs) {
    this.adapter = inputs.adapter
    this.program = inputs.program
    this.repoRoot = inputs.repoRoot
    this.lowered = inputs.lowered
    const sorted = inputs.sourceFiles.filter((f) => !f.isDeclarationFile).sort((a, b) => a.fileName.localeCompare(b.fileName))
    for (const file of sorted) {
      this.files.set(file.fileName.toLowerCase(), file)
      const rel = relPath(this.repoRoot, file.fileName)
      const units: Unit[] = []
      for (const statement of children(file)) {
        if (statement.kind === 1 /* EndOfFileToken */) continue
        if (statement.kind === SyntaxKind.VariableStatement) {
          const list = (statement as VariableStatement).declarationList
          for (const declaration of list.declarations) {
            units.push(this.unit(file, rel, statement, declaration, textOf((declaration as unknown as { name: Node }).name) ?? "<binding>"))
          }
          continue
        }
        const name = textOf((statement as unknown as { readonly name?: Node }).name) ?? (statement.kind === SyntaxKind.ExportAssignment ? "default" : `top-level@${spanOf(statement, file, this.repoRoot).line}`)
        units.push(this.unit(file, rel, statement, statement, name))
      }
      this.unitsByFile.set(rel, units)
    }
    for (const outcome of inputs.outcomes) {
      if (outcome.span === undefined) continue
      const key = `${outcome.span.file}:${outcome.span.start}`
      const list = this.outcomesAt.get(key) ?? []
      list.push(outcome)
      this.outcomesAt.set(key, list)
    }
  }

  private unit(file: SourceFile, rel: string, statement: Node, node: Node, name: string): Unit {
    const unit: Unit = { key: `${rel}:${node.pos}:${node.end}`, file, rel, statement, node, name }
    this.unitByKey.set(unit.key, unit)
    return unit
  }

  // --- which code is unmodelled -------------------------------------------

  /** Which code of `unit` the model does not carry: all of it, only what `new`
   * runs of a class (T-P6-150), or `undefined` when the model carries all of
   * it (or the unit has none). */
  private unmodelledCode(unit: Unit): "all" | "construction" | undefined {
    const statement = unit.statement
    switch (statement.kind) {
      case SyntaxKind.ImportDeclaration:
      case SyntaxKind.ImportEqualsDeclaration:
      case SyntaxKind.ExportDeclaration:
      case SyntaxKind.InterfaceDeclaration:
      case SyntaxKind.TypeAliasDeclaration:
      case SyntaxKind.EmptyStatement:
      case SyntaxKind.NamespaceExportDeclaration:
        return undefined
      default:
        break
    }
    if (isAmbientStatement(statement)) return undefined
    if (statement.kind === SyntaxKind.ExpressionStatement && strip((statement as unknown as { expression: Node }).expression).kind === SyntaxKind.StringLiteral) return undefined
    if (statement.kind === SyntaxKind.ModuleDeclaration && !isInstantiatedNamespace(statement)) return undefined
    if (statement.kind === SyntaxKind.EnumDeclaration && hasModifier(statement, SyntaxKind.ConstKeyword)) return undefined
    if (this.lowered.has(unit.rel)) {
      if (statement.kind === SyntaxKind.VariableStatement) {
        // Its own outcome: the declaration's id, at the statement's span.
        const outcomes = this.outcomesOf(unit).filter((o) => o.decl === `v:${unit.rel}#${unit.name}` || o.decl.startsWith(`v:${unit.rel}#${unit.name}__`))
        if (outcomes.length > 0 && outcomes.every((o) => o.status === "extracted")) return undefined
        return "all"
      }
      const outcomes = this.outcomesOf(unit)
      if (outcomes.length === 0 || !outcomes.every((o) => o.status === "extracted" || o.status === "reexport")) return "all"
      // A class whose rows are all extracted and that has no row `Class.constructor`: its members are modelled, and no row
      // carries what `new` runs.
      return statement.kind === SyntaxKind.ClassDeclaration && !outcomes.some((o) => o.decl.endsWith(".constructor")) ? "construction" : undefined
    }
    // A module the extraction did not lower (the census lowers one): all its
    // code is scanned as unmodelled. A full extraction scans a function only
    // when it refuses it, and it refuses every function whose code writes
    // what this pass counts (TSL-E215, TSL-E313/E314): scanning them all
    // finds the same writers, where taking them as modelled missed one that
    // nothing calls (a client may).
    return "all"
  }

  private outcomesOf(unit: Unit): OutcomeView[] {
    const start = unit.statement.getStart(unit.file)
    return this.outcomesAt.get(`${unit.rel}:${start}`) ?? []
  }

  // --- per-unit summaries -------------------------------------------------

  private summary(unit: Unit): Summary {
    return this.summarise(unit, unit.key, (out) => this.scan(unit.node, out, false))
  }

  /** The summary of the code the model carries, of a class without `Class.constructor` (T-P6-150): the class without the
   * code `new` runs. A member is no reader of state that only an initializer names. */
  private memberSummary(unit: Unit): Summary {
    const construction = constructionCode(unit.node)
    return this.summarise(unit, `${unit.key} members`, (out) => {
      for (const child of children(unit.node)) if (!construction.some((code) => same(code, child) || same(code.parent, child))) this.scan(child, out, false)
    })
  }

  private summarise(unit: Unit, key: string, read: (out: Summary) => void): Summary {
    const known = this.summaries.get(key)
    if (known !== undefined) return known
    const summary: Summary = { writes: false, universal: false, unreadable: false, refs: new Set(), modules: new Set(), escapes: new Set() }
    this.summaries.set(key, summary)
    try {
      read(summary)
    } catch (error) {
      // A contained checker panic while reading the unit's code (a symbol it names, a type it uses): what the code reaches and
      // writes is unknown, so the sound reading is the widest one, `writes` and `universal` (the rule above for `eval`), never
      // "nothing there". The analysis goes on: before, the throw ended the extraction of every module (T-CHK-13, C09.37).
      if (!(error instanceof CheckerPanicError)) throw error
      summary.writes = true
      summary.universal = true
      summary.unreadable = true
    }
    summary.refs.delete(unit.key)
    return summary
  }

  private scan(node: Node, out: Summary, inConstructor: boolean): void {
    const kind = node.kind
    if (kind >= SyntaxKind.FirstTypeNode && kind <= SyntaxKind.LastTypeNode) return
    if (kind === SyntaxKind.InterfaceDeclaration || kind === SyntaxKind.TypeAliasDeclaration) return
    if (kind === SyntaxKind.HeritageClause && (node as unknown as { token: SyntaxKind }).token === SyntaxKind.ImplementsKeyword) return
    // `this` of a constructor is the object it is allocating.
    const constructorBody = kind === SyntaxKind.Constructor ? this.thisIsFresh(node) : isFunctionLike(node) && kind !== SyntaxKind.ArrowFunction ? false : inConstructor
    switch (kind) {
      case SyntaxKind.Identifier:
        this.reference(node, out)
        break
      case SyntaxKind.ShorthandPropertyAssignment: {
        const symbol = certain(() => this.adapter.shorthandValueSymbol(node))
        if (symbol !== undefined) this.symbolReference(symbol, out)
        break
      }
      case SyntaxKind.PropertyAccessExpression: {
        const view = node as unknown as { readonly expression: Node; readonly name: Node }
        if (MUTATING_NAMES.has(textOf(view.name) ?? "") && !this.freshCall(node, inConstructor) && !this.lastIndexFreeCall(node)) out.writes = true
        if (buildsCode(textOf(view.name) ?? "", node)) out.universal = true
        const base = strip(view.expression)
        if (base.kind === SyntaxKind.Identifier && this.isNamespace(base)) {
          // `ns.name`: the one export it names.
          const symbol = certain(() => this.adapter.symbolAt(view.name))
          if (symbol !== undefined) this.symbolReference(symbol, out)
          else this.reference(base, out)
          return
        }
        this.scan(view.expression, out, constructorBody)
        return
      }
      case SyntaxKind.ElementAccessExpression: {
        const argument = (node as unknown as { readonly argumentExpression?: Node }).argumentExpression
        const literal = argument === undefined ? undefined : strip(argument)
        if (literal !== undefined && (literal.kind === SyntaxKind.StringLiteral || literal.kind === SyntaxKind.NoSubstitutionTemplateLiteral)) {
          if (MUTATING_NAMES.has(textOf(literal) ?? "")) out.writes = true
          if (buildsCode(textOf(literal) ?? "", node)) out.universal = true
        } else if (literal !== undefined && literal.kind !== SyntaxKind.NumericLiteral) {
          this.computedKey(node, literal, out)
        }
        const base = strip((node as unknown as { readonly expression: Node }).expression)
        if (base.kind === SyntaxKind.Identifier && this.isNamespace(base)) this.moduleReference(base, out)
        break
      }
      case SyntaxKind.BindingElement: {
        // `const { assign } = Object`: a mutating member taken as a value.
        const view = node as unknown as { readonly propertyName?: Node; readonly name: Node }
        if (MUTATING_NAMES.has(textOf(view.propertyName ?? view.name) ?? "")) out.writes = true
        break
      }
      case SyntaxKind.BinaryExpression: {
        const view = node as unknown as { readonly left: Node; readonly operatorToken: Node }
        const op = view.operatorToken.kind
        if (op >= SyntaxKind.FirstAssignment && op <= SyntaxKind.LastAssignment && this.writesTarget(view.left, inConstructor)) out.writes = true
        break
      }
      case SyntaxKind.PrefixUnaryExpression:
      case SyntaxKind.PostfixUnaryExpression: {
        const view = node as unknown as { readonly operator: SyntaxKind; readonly operand: Node }
        if ((view.operator === SyntaxKind.PlusPlusToken || view.operator === SyntaxKind.MinusMinusToken) && this.writesTarget(view.operand, inConstructor)) out.writes = true
        break
      }
      case SyntaxKind.DeleteExpression:
        out.writes = true
        break
      case SyntaxKind.ForInStatement:
      case SyntaxKind.ForOfStatement: {
        const initializer = (node as unknown as { readonly initializer: Node }).initializer
        if (initializer.kind !== SyntaxKind.VariableDeclarationList && this.writesTarget(initializer, inConstructor)) out.writes = true
        break
      }
      case SyntaxKind.WithStatement:
        out.universal = true
        break
      case SyntaxKind.CallExpression: {
        const callee = strip((node as unknown as { readonly expression: Node }).expression)
        const args = (node as unknown as { readonly arguments: readonly Node[] }).arguments
        if (callee.kind === SyntaxKind.ImportKeyword || (callee.kind === SyntaxKind.Identifier && textOf(callee) === "require" && this.isGlobal(callee))) {
          this.dynamicImport(args[0], out)
        }
        break
      }
      default:
        break
    }
    for (const child of children(node)) this.scan(child, out, constructorBody)
  }

  /** Whether an assignment to `target` can write state that outlives the code:
   * anything but a local binding, or one level into a fresh local object. */
  private writesTarget(target: Node, inConstructor: boolean): boolean {
    const bare = strip(target)
    switch (bare.kind) {
      case SyntaxKind.Identifier:
        return !this.isLocal(bare)
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression:
        return !this.isFreshBase(strip((bare as unknown as { readonly expression: Node }).expression), inConstructor)
      case SyntaxKind.ObjectLiteralExpression:
        return children(bare).some((property) => {
          if (property.kind === SyntaxKind.ShorthandPropertyAssignment) return this.writesTarget((property as unknown as { name: Node }).name, inConstructor)
          const value = (property as unknown as { readonly initializer?: Node; readonly expression?: Node }).initializer ?? (property as unknown as { readonly expression?: Node }).expression
          return value === undefined ? true : this.writesTarget(value, inConstructor)
        })
      case SyntaxKind.ArrayLiteralExpression:
        return children(bare).some((element) => this.writesTarget(element, inConstructor))
      case SyntaxKind.SpreadElement:
      case SyntaxKind.SpreadAssignment:
        return this.writesTarget((bare as unknown as { expression: Node }).expression, inConstructor)
      case SyntaxKind.BinaryExpression:
        // A destructuring default: `[a = 1] = xs` writes `a`.
        return this.writesTarget((bare as unknown as { left: Node }).left, inConstructor)
      case SyntaxKind.OmittedExpression:
        return false
      default:
        return true
    }
  }

  /** A `RegExp#test` / `RegExp#exec` call whose receiver's `lastIndex` is neither observably written nor read (T-P6-44):
   * a literal at the call, or a `const` bound to a literal without `g` (no write at all: `y` is refused at the literal).
   * The one reading of the source is the lowering's (`regexSourceAt`, `CallShapeFacts.regexReceiver`): the call the
   * lowering selects as `RegExp.test`/`RegExp.exec` (`LASTINDEX_FREE_FORMS`, writing nothing) is the call this scan counts
   * as writing nothing. Any other receiver (a parameter, a field, a `let`, a `g` constant) keeps the catalogue's write. */
  private lastIndexFreeCall(access: Node): boolean {
    const member = textOf((access as unknown as { readonly name: Node }).name)
    if (member !== "test" && member !== "exec") return false
    const call = access.parent
    if (call === undefined || call.kind !== SyntaxKind.CallExpression || !same(strip((call as unknown as { expression: Node }).expression), access)) return false
    const source = regexSourceAt(this.adapter, (access as unknown as { readonly expression: Node }).expression)
    return source === "fresh" || source === "stateless"
  }

  /** A call of a mutating member whose operand is a fresh local object. */
  private freshCall(access: Node, inConstructor: boolean): boolean {
    const call = access.parent
    if (call === undefined || call.kind !== SyntaxKind.CallExpression || !same(strip((call as unknown as { expression: Node }).expression), access)) {
      // Not called here: the member is taken as a value (`xs.push.call`, `const p = xs.push`).
      return false
    }
    const receiver = strip((access as unknown as { readonly expression: Node }).expression)
    if (receiver.kind === SyntaxKind.Identifier && STATIC_OWNERS.has(textOf(receiver) ?? "") && this.isGlobal(receiver)) {
      const args = (call as unknown as { readonly arguments: readonly Node[] }).arguments
      const first = args[0]
      // `Reflect.set(o, k, v, receiver)` writes the receiver when `o` has no setter for `k`.
      const receiverArg = textOf(receiver) === "Reflect" && textOf((access as unknown as { readonly name: Node }).name) === "set" ? args[3] : undefined
      if (receiverArg !== undefined && !this.isFreshBase(strip(receiverArg), inConstructor)) return false
      return first !== undefined && this.isFreshBase(strip(first), inConstructor)
    }
    return this.isFreshBase(receiver, inConstructor)
  }

  /** The object `base` is was allocated by this code (so one level of writes
   * into it changes no module state), or is `this` in a constructor. */
  private isFreshBase(base: Node, inConstructor: boolean): boolean {
    if (base.kind === SyntaxKind.ThisKeyword) return inConstructor
    return this.freshOwned(base, new Set())
  }

  /** An expression whose value is an object this code allocates: a literal, a
   * `new`, a built-in member that returns a new container (`[...xs].sort()`,
   * `xs.map(f).sort()`), a local `const` bound to one, or an element read
   * (`c.get(k)`, `c[i]`, `c.find(p)`) of a local container that holds only
   * such objects and never escapes (`freshContents`). Anything a write could
   * have PUBLISHED into module state before writing it is published by another
   * write, which is counted where it is. */
  private freshOwned(expression: Node, visiting: Set<string>): boolean {
    const bare = strip(expression)
    switch (bare.kind) {
      case SyntaxKind.ObjectLiteralExpression:
      case SyntaxKind.ArrayLiteralExpression:
        return true
      case SyntaxKind.NewExpression:
        return this.newAllocates(bare)
      case SyntaxKind.ConditionalExpression: {
        const view = bare as unknown as { readonly whenTrue: Node; readonly whenFalse: Node }
        return this.freshOwned(view.whenTrue, visiting) && this.freshOwned(view.whenFalse, visiting)
      }
      case SyntaxKind.BinaryExpression: {
        const view = bare as unknown as { readonly left: Node; readonly right: Node; readonly operatorToken: Node }
        const op = view.operatorToken.kind
        if (op !== SyntaxKind.QuestionQuestionToken && op !== SyntaxKind.BarBarToken) return false
        return this.freshOwned(view.left, visiting) && this.freshOwned(view.right, visiting)
      }
      case SyntaxKind.CallExpression: {
        const callee = strip((bare as unknown as { readonly expression: Node }).expression)
        if (callee.kind !== SyntaxKind.PropertyAccessExpression) return false
        const member = textOf((callee as unknown as { readonly name: Node }).name) ?? ""
        if (FRESH_NAMES.has(member) && this.isBuiltin(callee)) return true
        if (ELEMENT_READS.has(member) && this.isBuiltin(callee)) return this.freshContents(strip((callee as unknown as { readonly expression: Node }).expression), visiting)
        return false
      }
      case SyntaxKind.ElementAccessExpression:
        return this.freshContents(strip((bare as unknown as { readonly expression: Node }).expression), visiting)
      case SyntaxKind.Identifier: {
        const declaration = this.constLocal(bare)
        if (declaration === undefined) return false
        const key = `${declaration.pos}:${declaration.end}`
        if (visiting.has(key)) return false
        visiting.add(key)
        const init = (declaration as unknown as { readonly initializer?: Node }).initializer
        return init !== undefined && this.freshOwned(init, visiting)
      }
      default:
        return false
    }
  }

  /** A local `const` container this code allocates, that never escapes (it is
   * only read, iterated, spread, or stored into), and into which only objects
   * this code allocates are stored: its elements are this code's too. */
  private freshContents(container: Node, visiting: Set<string>): boolean {
    if (container.kind !== SyntaxKind.Identifier) return false
    const declaration = this.constLocal(container)
    if (declaration === undefined) return false
    const key = `contents:${declaration.pos}:${declaration.end}`
    if (visiting.has(key)) return true // assumed while its own stores are checked
    visiting.add(key)
    const init = (declaration as unknown as { readonly initializer?: Node }).initializer
    if (init === undefined || !this.freshContainer(init, visiting)) return false
    const name = textOf(container)
    // The binding's scope: the function (or block) that declares it.
    let scope: Node | undefined = declaration.parent
    while (scope !== undefined && !isFunctionLike(scope) && scope.kind !== SyntaxKind.SourceFile) scope = scope.parent
    if (scope === undefined) return false
    const symbol = certain(() => this.adapter.symbolAt(container))
    let ok = true
    const visit = (node: Node): void => {
      if (!ok) return
      if (node.kind === SyntaxKind.Identifier && textOf(node) === name && !same(node, (declaration as unknown as { readonly name: Node }).name)) {
        const at = certain(() => this.adapter.symbolAt(node))
        if (at !== undefined && symbol !== undefined && this.adapter.symbolId(at) === this.adapter.symbolId(symbol) && !this.containerUse(node, visiting)) ok = false
        return
      }
      for (const child of children(node)) visit(child)
    }
    visit(scope)
    return ok
  }

  /** A use of a fresh container that keeps it fresh: a read, an iteration, a
   * spread, or a store of an object this code allocates (`c[k] = v`, `c.set`,
   * `c.push`; what any other form stores is not looked at). */
  private containerUse(reference: Node, visiting: Set<string>): boolean {
    const parent = reference.parent
    if (parent === undefined) return false
    switch (parent.kind) {
      case SyntaxKind.SpreadElement:
      case SyntaxKind.SpreadAssignment:
        return true
      case SyntaxKind.ForOfStatement:
        return same((parent as unknown as { readonly expression: Node }).expression, reference)
      case SyntaxKind.ElementAccessExpression: {
        const access = parent
        const outer = access.parent
        // `c[i] = v`: v must be this code's; `c[i]` read: fine. As a destructuring element, `c[i] = v` stores another value.
        if (outer !== undefined && outer.kind === SyntaxKind.BinaryExpression && same((outer as unknown as { readonly left: Node }).left, access)) {
          const op = (outer as unknown as { readonly operatorToken: Node }).operatorToken.kind
          return op === SyntaxKind.EqualsToken && !isAssignmentTarget(outer) && this.freshOwned((outer as unknown as { readonly right: Node }).right, visiting)
        }
        return same((access as unknown as { readonly expression: Node }).expression, reference) && !isAssignmentTarget(access)
      }
      case SyntaxKind.PropertyAccessExpression: {
        if (!same((parent as unknown as { readonly expression: Node }).expression, reference)) return false
        const member = textOf((parent as unknown as { readonly name: Node }).name) ?? ""
        if (member === "length" || member === "size") {
          const outer = parent.parent
          // An object literal may have a property of that name, which holds an element like any other.
          return !(outer !== undefined && outer.kind === SyntaxKind.BinaryExpression && same((outer as unknown as { readonly left: Node }).left, parent)) && !isAssignmentTarget(parent)
        }
        const call = parent.parent
        if (call === undefined || call.kind !== SyntaxKind.CallExpression || !same(strip((call as unknown as { readonly expression: Node }).expression), parent)) return false
        const args = (call as unknown as { readonly arguments: readonly Node[] }).arguments
        // A program class's own `get()` or `union()` is none of the catalogue's members, whatever its name.
        if (CONTAINER_READS.has(member) && this.isBuiltin(parent)) return true
        if (member === "set") return args[1] !== undefined && this.freshOwned(args[1], visiting)
        if (member === "push" || member === "unshift") return args.every((a) => this.freshOwned(a, visiting))
        return false
      }
      default:
        return false
    }
  }

  /** A container this code allocates whose initial elements are objects this
   * code allocates too: a literal of such objects, or an empty built-in
   * collection (`new Map()`). A built-in member's new container (`concat`,
   * `slice`, `Array.from`) or a collection built from arguments holds the
   * elements it was given, which may be module state. */
  private freshContainer(expression: Node, visiting: Set<string>): boolean {
    const bare = strip(expression)
    switch (bare.kind) {
      case SyntaxKind.ArrayLiteralExpression:
        return children(bare).every((element) => element.kind === SyntaxKind.OmittedExpression || (element.kind !== SyntaxKind.SpreadElement && this.freshOwned(element, visiting)))
      case SyntaxKind.ObjectLiteralExpression:
        return children(bare).every((property) => {
          if (property.kind === SyntaxKind.PropertyAssignment) return this.freshOwned((property as unknown as { readonly initializer: Node }).initializer, visiting)
          // A method is a function this code allocates; an accessor computes its
          // element, a spread copies another object's, a shorthand names a binding.
          return property.kind === SyntaxKind.MethodDeclaration
        })
      case SyntaxKind.NewExpression: {
        const args = (bare as unknown as { readonly arguments?: readonly Node[] }).arguments ?? []
        const callee = strip((bare as unknown as { readonly expression: Node }).expression)
        // A program class fills its objects itself (a field initializer, its constructor), here perhaps with module state (T-P6-170).
        return args.length === 0 && callee.kind === SyntaxKind.Identifier && this.builtinAllocator(callee)
      }
      case SyntaxKind.ConditionalExpression: {
        const view = bare as unknown as { readonly whenTrue: Node; readonly whenFalse: Node }
        return this.freshContainer(view.whenTrue, visiting) && this.freshContainer(view.whenFalse, visiting)
      }
      default:
        return false
    }
  }

  /** `new C(…)` evaluates to the object it allocates: `C` is a built-in
   * constructor other than `Proxy` and `Object` (which return the object they
   * are given), or a program class no constructor of whose chain returns a
   * value. Anything else (a package class, a computed constructor) may return
   * an object that already exists. */
  private newAllocates(expression: Node): boolean {
    const callee = strip((expression as unknown as { readonly expression: Node }).expression)
    if (callee.kind === SyntaxKind.ClassExpression) return this.classAllocates(callee, new Set())
    if (callee.kind !== SyntaxKind.Identifier) return false
    const declaration = this.classDeclarationOf(callee)
    if (declaration !== undefined) return this.classAllocates(declaration, new Set())
    return this.builtinAllocator(callee)
  }

  /** A built-in constructor whose `new` (or `super()`) allocates. A lib declaration of the name is not enough: in a script a
   * program's class or variable merges with a lib interface of its name (`WeakKeyTypes`, `ArrayLike`), and `new` runs the
   * program's value. A program interface that merges (an augmented `Map`) adds no value. */
  private builtinAllocator(identifier: Node): boolean {
    const name = textOf(identifier) ?? ""
    if (name === "Proxy" || name === "Object" || name === "Function") return false
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol === undefined) return false
    const target = certain(() => this.adapter.canonicalSymbol(symbol))
    return this.programDeclarations(target).every((declaration) => declaration.kind === SyntaxKind.InterfaceDeclaration) && isEsDeclaration(this.adapter, target)
  }

  /** The declarations of a symbol in the program's own files (no lib, no declaration file). */
  private programDeclarations(target: SymbolRef): readonly Node[] {
    return certain(() => this.adapter.declarationsOf(target, (path) => this.files.has(path.toLowerCase())))
  }

  /** The program class declaration an identifier names, if any. */
  private classDeclarationOf(identifier: Node): Node | undefined {
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol === undefined) return undefined
    const target = certain(() => this.adapter.canonicalSymbol(symbol))
    for (const declaration of this.programDeclarations(target)) {
      if ((declaration.kind === SyntaxKind.ClassDeclaration || declaration.kind === SyntaxKind.ClassExpression)) return declaration
    }
    return undefined
  }

  /** `new` of this class evaluates to the object it allocates: its
   * constructor returns no value and its base (if any) allocates too. */
  private classAllocates(declaration: Node, seen: Set<Node>): boolean {
    if (seen.has(declaration)) return false
    seen.add(declaration)
    const members = (declaration as unknown as { readonly members?: readonly Node[] }).members ?? []
    for (const member of members) if (member.kind === SyntaxKind.Constructor && returnsValue(member)) return false
    return this.baseAllocates(declaration, seen)
  }

  /** `this` in a constructor of this class is the object `new` allocated: the
   * class has no base, or its base allocates (a base constructor that returns
   * an object makes that object the derived constructor's `this`). */
  private baseAllocates(declaration: Node, seen: Set<Node>): boolean {
    const clauses = (declaration as unknown as { readonly heritageClauses?: readonly Node[] }).heritageClauses ?? []
    const extendsClause = clauses.find((c) => (c as unknown as { readonly token: SyntaxKind }).token === SyntaxKind.ExtendsKeyword)
    if (extendsClause === undefined) return true
    const base = (extendsClause as unknown as { readonly types: readonly Node[] }).types[0]
    const expression = base === undefined ? undefined : strip((base as unknown as { readonly expression: Node }).expression)
    if (expression === undefined) return false
    if (expression.kind === SyntaxKind.ClassExpression) return this.classAllocates(expression, seen)
    if (expression.kind !== SyntaxKind.Identifier) return false
    const parent = this.classDeclarationOf(expression)
    if (parent !== undefined) return this.classAllocates(parent, seen)
    return this.builtinAllocator(expression)
  }

  /** Whether `this` is the fresh object in a constructor. */
  private thisIsFresh(constructor: Node): boolean {
    const declaration = constructor.parent
    return declaration !== undefined && this.baseAllocates(declaration, new Set())
  }

  /** `o[k]` with a key that is not a literal: a string key can name any member,
   * a mutating one (`XS[PUSH](4)`), or `constructor` of a function (the
   * Function constructor). Numeric and symbol keys name elements. */
  private computedKey(access: Node, key: Node, out: Summary): void {
    const keyType = certain(() => this.adapter.typesAt([key]))[0]
    const parts = keyType === undefined ? [] : certain(() => this.adapter.unionParts(keyType))
    if (keyType !== undefined && parts.every((p) => this.hasFact(p, "numberLike") || this.hasFact(p, "esSymbolLike"))) return
    // A string literal whose exact value is unknown (U+FFFD) is no literal here: it takes the conservative any-string path.
    const values = parts.map((p) => certain(() => this.adapter.literalValue(p)))
    const literals = parts.length > 0 && values.every((v) => typeof v === "string")
      ? values as string[]
      : undefined
    if (literals !== undefined) {
      if (literals.some((name) => MUTATING_NAMES.has(name))) out.writes = true
      if (literals.some((name) => buildsCode(name, access))) out.universal = true
      return
    }
    // Any string: the base's own members, or its prototype's.
    const base = strip((access as unknown as { readonly expression: Node }).expression)
    const baseType = certain(() => this.adapter.typesAt([base]))[0]
    const callable = baseType === undefined || this.hasFact(baseType, "any") || this.hasFact(baseType, "error") || this.hasFact(baseType, "unknown") || certain(() => this.adapter.callSignatures(baseType)).length > 0 || certain(() => this.adapter.constructSignatures(baseType)).length > 0
    if (callable) out.universal = true
    else if (invokedThrough(access)) out.writes = true
  }

  /** A local `const` (not `let`, `var`, `using`) declaration a reference names. */
  private constLocal(identifier: Node): Node | undefined {
    const declaration = this.localDeclaration(identifier)
    if (declaration === undefined || declaration.kind !== SyntaxKind.VariableDeclaration) return undefined
    const list = declaration.parent
    if (list === undefined || list.kind !== SyntaxKind.VariableDeclarationList) return undefined
    return bindingKind(list) === "const" ? declaration : undefined
  }

  private hasFact(type: TypeRef, fact: TypeFact): boolean {
    return this.adapter.typeFacts(type).has(fact)
  }

  /** Whether a type (every member of a union) is a primitive the model copies by value. */
  private isPrimitive(type: TypeRef): boolean {
    if (this.hasFact(type, "union")) return certain(() => this.adapter.unionParts(type)).every((part) => this.isPrimitive(part))
    const facts = this.adapter.typeFacts(type)
    return PRIMITIVE.some((fact) => facts.has(fact))
  }

  /** A member of a built-in (declared by the TypeScript lib, not the program or a package). */
  private isBuiltin(access: Node): boolean {
    return resolveOrigin(this.adapter, this.program, access)?.k === "lib"
  }

  private isLocal(identifier: Node): boolean {
    return this.localDeclaration(identifier) !== undefined
  }

  /** The declaration of a binding declared inside a function or a block
   * (never a module-level one), or `undefined`. */
  private localDeclaration(identifier: Node): Node | undefined {
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol === undefined || this.adapter.symbolFacts(symbol).has("alias")) return undefined
    const declaration = certain(() => this.adapter.primaryDeclaration(symbol))
    if (declaration === undefined) return undefined
    for (let at = declaration.parent; at !== undefined; at = at.parent) {
      if (at.kind === SyntaxKind.SourceFile) return undefined
      if (isFunctionLike(at) || at.kind === SyntaxKind.Block || at.kind === SyntaxKind.ForStatement || at.kind === SyntaxKind.ForOfStatement || at.kind === SyntaxKind.ForInStatement || at.kind === SyntaxKind.CatchClause || at.kind === SyntaxKind.CaseBlock) return declaration
      if (at.kind === SyntaxKind.ModuleBlock) return undefined
    }
    return undefined
  }

  private isGlobal(identifier: Node): boolean {
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol === undefined) return true
    const paths = this.adapter.declarationPaths(certain(() => this.adapter.canonicalSymbol(symbol)))
    return paths.length === 0 || paths.every((path) => path.endsWith(".d.ts"))
  }

  private isNamespace(identifier: Node): boolean {
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol === undefined || !this.adapter.symbolFacts(symbol).has("alias")) return false
    const target = certain(() => this.adapter.canonicalSymbol(symbol))
    return this.adapter.symbolFacts(target).has("valueModule") && certain(() => this.adapter.declarationsOf(target)).some((d) => d.kind === SyntaxKind.SourceFile)
  }

  private reference(identifier: Node, out: Summary): void {
    const parent = identifier.parent
    // A member name, a declared name: not a reference to a declaration.
    if (parent !== undefined && parent.kind === SyntaxKind.PropertyAccessExpression && same((parent as unknown as { name: Node }).name, identifier)) return
    if (parent !== undefined && parent.kind === SyntaxKind.QualifiedName) return
    if (parent !== undefined && parent.kind === SyntaxKind.PropertyAssignment && same((parent as unknown as { name: Node }).name, identifier)) return
    const name = textOf(identifier)
    if (name !== undefined && GLOBAL_OBJECTS.has(name) && this.isGlobal(identifier) && !staticMember(identifier)) {
      // The global object used as a value: a computed key can read `eval`.
      out.universal = true
      return
    }
    if ((name === "eval" || (name === "Function" && !instanceOfOperand(identifier))) && this.isGlobal(identifier)) {
      // Code built at run time can name, import and write anything — unless it
      // is a direct `eval` of a string literal that can neither assign nor call.
      if (!(name === "eval" && inertEvalCall(identifier))) out.universal = true
      return
    }
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol !== undefined) this.symbolReference(symbol, out, !this.inertOrPanic(identifier))
  }

  /** `inertUse`, where a contained checker panic while judging the use makes it an escape: the reading
   * before T-P0-69 for that one name, never a reason to widen the whole unit to `universal` (T-CHK-13). */
  private inertOrPanic(identifier: Node): boolean {
    try {
      return this.inertUse(identifier)
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      return false
    }
  }

  /** A use of a name that never hands the object it holds to other code (T-P0-69): its
   * declared name, `typeof`, the right of `in`, the base of a read whose value is a primitive
   * (no write target), or an argument of a lib or package function value (`inertCall`) that
   * returns a primitive or an array of primitives, is no mutator, and whose other arguments are
   * primitives; or a match with it (T-P6-87): the receiver of a called `test` / `exec`
   * (`lastIndexFreeCall`) or the pattern of a string member (`patternOf`). Anything else is an
   * escape: the code can hand the object to a write. */
  private inertUse(identifier: Node): boolean {
    const parent = identifier.parent
    if (parent === undefined) return false
    if (parent.kind === SyntaxKind.VariableDeclaration && same((parent as unknown as { readonly name: Node }).name, identifier)) return true
    let use: Node = identifier
    let at: Node | undefined = parent
    while (at !== undefined && isWrapper(at)) {
      use = at
      at = at.parent
    }
    if (at === undefined) return false
    switch (at.kind) {
      case SyntaxKind.TypeOfExpression:
        return true
      case SyntaxKind.BinaryExpression: {
        const view = at as unknown as { readonly right: Node; readonly operatorToken: Node }
        return view.operatorToken.kind === SyntaxKind.InKeyword && same(view.right, use)
      }
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression:
        return same((at as unknown as { readonly expression: Node }).expression, use) && (this.primitiveRead(at) || this.lastIndexFreeCall(at))
      case SyntaxKind.CallExpression:
        return (at as unknown as { readonly arguments: readonly Node[] }).arguments.some((arg) => same(arg, use)) && (this.inertCall(at, use) || this.patternOf(at, use))
      default:
        return false
    }
  }

  /** A read whose value is a primitive and which is no write target (an assignment,
   * `++`/`--`, `delete`, a `for…in/of` target, or an element of a literal, which may be a
   * destructuring target). */
  private primitiveRead(access: Node): boolean {
    let use: Node = access
    let at = access.parent
    while (at !== undefined && isWrapper(at)) {
      use = at
      at = at.parent
    }
    if (at === undefined) return false
    switch (at.kind) {
      case SyntaxKind.BinaryExpression: {
        const view = at as unknown as { readonly left: Node; readonly operatorToken: Node }
        if (view.operatorToken.kind >= SyntaxKind.FirstAssignment && view.operatorToken.kind <= SyntaxKind.LastAssignment && same(view.left, use)) return false
        break
      }
      case SyntaxKind.PrefixUnaryExpression:
      case SyntaxKind.PostfixUnaryExpression: {
        const op = (at as unknown as { readonly operator: SyntaxKind }).operator
        if (op === SyntaxKind.PlusPlusToken || op === SyntaxKind.MinusMinusToken) return false
        break
      }
      case SyntaxKind.DeleteExpression:
      case SyntaxKind.ArrayLiteralExpression:
      case SyntaxKind.ObjectLiteralExpression:
      case SyntaxKind.PropertyAssignment:
      case SyntaxKind.ShorthandPropertyAssignment:
      case SyntaxKind.SpreadElement:
      case SyntaxKind.SpreadAssignment:
        return false
      case SyntaxKind.ForInStatement:
      case SyntaxKind.ForOfStatement:
        if (same((at as unknown as { readonly initializer: Node }).initializer, use)) return false
        break
      default:
        break
    }
    const type = certain(() => this.adapter.typesAt([access]))[0]
    return type !== undefined && this.isPrimitive(type)
  }

  /** A call of a built-in or package function VALUE that user code cannot substitute (a bare
   * name that resolves to a lib global or a package export, or a lib or package member of a
   * lib global or of a module namespace object, such as `Object.hasOwn`, `Object.keys`,
   * `Record.keys`; never a method looked up on another receiver, a package export object
   * included, whose members user code may assign, implement or override), that is no
   * mutator, whose argument `use` is no function and whose other arguments are primitives
   * (a function, or an object holding a method at any depth, could be called with `use`, as an
   * argument or as `this`, and write it) and that returns a primitive or an array of primitives
   * (so it returns no argument object). A package function neither writes nor retains a user
   * value handed to it (EL-COMP-007 §9). */
  private inertCall(call: Node, use: Node): boolean {
    const view = call as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
    const callee = strip(view.expression)
    let member: string | undefined
    if (callee.kind === SyntaxKind.Identifier) {
      if (!this.trustedValue(callee)) return false
      member = textOf(callee)
    } else if (callee.kind === SyntaxKind.PropertyAccessExpression) {
      const access = callee as unknown as { readonly expression: Node; readonly name: Node }
      const receiver = strip(access.expression)
      if (receiver.kind !== SyntaxKind.Identifier || !(this.libGlobal(receiver) || this.isNamespace(receiver))) return false
      const origin = resolveOrigin(this.adapter, this.program, callee) // its reads are contained in origin.ts, as in `isBuiltin`
      if (origin === undefined || (origin.k !== "lib" && origin.k !== "package")) return false
      member = textOf(access.name)
    }
    if (member === undefined || MUTATING_NAMES.has(member)) return false
    const types = certain(() => this.adapter.typesAt([...view.arguments, call]))
    if (types.length !== view.arguments.length + 1 || types.some((type) => type === undefined)) return false
    const result = types[types.length - 1] as TypeRef
    if (view.arguments.some((arg, i) => (same(arg, use) ? this.callable(types[i] as TypeRef) : !this.isPrimitive(types[i] as TypeRef)))) return false
    if (this.isPrimitive(result)) return true
    if (!this.hasFact(result, "array")) return false
    const elements = certain(() => this.adapter.typeArguments(result))
    return elements !== undefined && elements.length === 1 && this.isPrimitive(elements[0] as TypeRef)
  }

  /** `use` is the FIRST argument of a built-in member of a primitive string (`s.match(R)`, `search`, `replace`, `split`,
   * …, T-P6-87). For a constant regular expression (`regexConstant`) the member calls the realm's own method of it
   * (`RegExp.prototype[@@match]`, ECMA-262 §22.2.6), which keeps no reference to it, hands it to no code (a replacement
   * function gets strings) and returns strings; what it can write is `lastIndex`, which `regexConstant` rules out. A
   * lookup table (`inertTable`), which holds no function, is converted to a string. No other unit's escapes are asked.
   * A later argument is not covered: the first one can be an object whose `[Symbol.replace]` user code wrote, and it gets them. */
  private patternOf(call: Node, use: Node): boolean {
    const view = call as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
    const callee = strip(view.expression)
    if (callee.kind !== SyntaxKind.PropertyAccessExpression || !same(view.arguments[0], use)) return false
    const receiver = certain(() => this.adapter.typesAt([strip((callee as unknown as { readonly expression: Node }).expression)]))[0]
    return receiver !== undefined && this.isPrimitive(receiver) && this.isBuiltin(callee)
  }

  /** A name user code cannot rebind to its own value: a lib global (`libGlobal`), or a name that
   * resolves to a package export (an import binding, which the importer cannot rebind; the
   * package's own value is trusted, EL-COMP-007 §9). A local or a parameter is never one. */
  private trustedValue(identifier: Node): boolean {
    return this.libGlobal(identifier) || resolveOrigin(this.adapter, this.program, identifier)?.k === "package"
  }

  /** A lib global such as `Object`: every declaration of its symbol is in the TypeScript lib
   * (its members are the realm's, unmodified by assumption, EL-COMP-007 §10). */
  private libGlobal(identifier: Node): boolean {
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol === undefined) return false
    const paths = this.adapter.declarationPaths(certain(() => this.adapter.canonicalSymbol(symbol)))
    return paths.length > 0 && paths.every(isEsLibraryPath)
  }

  /** A type with a call signature, or one that may hold a function (`any`, `unknown`, an object type of a union part). */
  private callable(type: TypeRef): boolean {
    if (this.hasFact(type, "any") || this.hasFact(type, "unknown") || this.hasFact(type, "error")) return true
    if (this.hasFact(type, "union")) return certain(() => this.adapter.unionParts(type)).some((part) => this.callable(part))
    return certain(() => this.adapter.callSignatures(type)).length > 0
  }

  private moduleReference(identifier: Node, out: Summary): void {
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol !== undefined) this.symbolReference(symbol, out)
  }

  private symbolReference(initial: SymbolRef, out: Summary, escaping = true): void {
    const symbol = certain(() => this.adapter.canonicalSymbol(initial))
    for (const declaration of certain(() => this.adapter.declarationsOf(symbol, (path) => this.files.has(path.toLowerCase())))) {
      const declarationFile = certain(() => this.adapter.sourceFileOf(declaration))
      const file = declarationFile === undefined ? undefined : this.files.get(declarationFile.fileName.toLowerCase())
      if (file === undefined) continue
      if (declaration.kind === SyntaxKind.SourceFile) {
        out.modules.add(relPath(this.repoRoot, file.fileName))
        continue
      }
      const unit = this.unitOf(file, declaration)
      if (unit === undefined) continue
      out.refs.add(unit.key)
      if (escaping) out.escapes.add(unit.key)
    }
  }

  private dynamicImport(argument: Node | undefined, out: Summary): void {
    const specifier = argument === undefined ? undefined : strip(argument)
    if (specifier === undefined || (specifier.kind !== SyntaxKind.StringLiteral && specifier.kind !== SyntaxKind.NoSubstitutionTemplateLiteral)) {
      out.universal = true
      return
    }
    const symbol = certain(() => this.adapter.symbolAt(specifier))
    if (symbol === undefined) return // a package or a built-in module
    this.symbolReference(symbol, out)
  }

  /** The module-level unit a declaration node belongs to. */
  private unitOf(file: SourceFile, declaration: Node): Unit | undefined {
    const rel = relPath(this.repoRoot, file.fileName)
    let statement: Node | undefined = declaration
    let variable: Node | undefined
    while (statement !== undefined && statement.parent !== undefined && statement.parent.kind !== SyntaxKind.SourceFile) {
      if (statement.kind === SyntaxKind.VariableDeclaration && statement.parent.parent?.parent?.kind === SyntaxKind.SourceFile) variable = statement
      statement = statement.parent
    }
    if (statement === undefined) return undefined
    const node = variable ?? statement
    return this.unitByKey.get(`${rel}:${node.pos}:${node.end}`)
  }

  // --- the rule -------------------------------------------------------------

  private moduleUnits(rel: string, seenModules: Set<string>, out: Set<string>): void {
    if (seenModules.has(rel)) return
    seenModules.add(rel)
    for (const unit of this.unitsByFile.get(rel) ?? []) {
      out.add(unit.key)
      if (unit.statement.kind === SyntaxKind.ExportDeclaration) {
        // `export * from "./m"` / `export { x } from "./m"`: the module it re-exports.
        const specifier = (unit.statement as unknown as { readonly moduleSpecifier?: Node }).moduleSpecifier
        const symbol = specifier === undefined ? undefined : certain(() => this.adapter.symbolAt(specifier))
        const target = symbol === undefined ? undefined : this.adapter.declarationPaths(symbol)[0]
        const file = target === undefined ? undefined : this.files.get(target.toLowerCase())
        if (file !== undefined) this.moduleUnits(relPath(this.repoRoot, file.fileName), seenModules, out)
      }
    }
  }

  /** The reach of a unit and whether its code writes. */
  private reach(root: Unit, code?: Summary): { readonly units: ReadonlySet<string>; readonly escapes: ReadonlySet<string>; readonly writes: boolean; readonly universal: boolean } {
    const units = new Set<string>(code === undefined ? [root.key] : [])
    // The units some code of the reach can hand to a write as an object: an escaping use, or every unit of a module whose namespace object it uses.
    const escapes = new Set<string>()
    const seenModules = new Set<string>()
    const queue = [root.key]
    let writes = false
    let universal = false
    let first = code
    while (queue.length > 0) {
      const key = queue.pop() as string
      const unit = this.unitByKey.get(key)
      if (unit === undefined) continue
      const summary = first ?? this.summary(unit)
      first = undefined
      writes ||= summary.writes
      universal ||= summary.universal
      for (const escaped of summary.escapes) escapes.add(escaped)
      const next = new Set(summary.refs)
      for (const rel of summary.modules) {
        try {
          const before = new Set(next)
          this.moduleUnits(rel, seenModules, next)
          for (const added of next) if (!before.has(added)) escapes.add(added)
        } catch (error) {
          // The re-export chain of a namespace the code uses as a value could not be read: it can reach anything (T-CHK-13).
          if (!(error instanceof CheckerPanicError)) throw error
          universal = true
        }
      }
      for (const ref of next) {
        if (units.has(ref)) continue
        units.add(ref)
        queue.push(ref)
      }
    }
    return { units, escapes, writes, universal }
  }

  /** What the construction of a class without `Class.constructor` reaches (T-P6-150). Every member the
   * class declares is extracted, so none of them writes; but one can hand module state to the code that does
   * (`this.shared().push(1)`): a construction that writes and uses a member reaches what the whole class names. A static
   * method the class inherits has no row in this class and may write (`C.put(K)`): a construction that names its own class
   * reaches the base class. */
  private constructionReach(unit: Unit): ReturnType<ModuleInitAnalysis["reach"]> {
    let members = false
    const code = this.summarise(unit, `${unit.key} construction`, (out) => {
      const own = this.instanceUse(unit.node)
      const bases = this.basesOf(unit.node)
      // The code of the bases is judged at their own statements. It is read here with this class's when the two meet: an
      // initializer uses the instance (`this.f(K)`, `f` given its value by the base), or the base calls a member this class
      // may override.
      const chain = own !== "none" || bases.some((base) => this.instanceUse(base) === "members") ? [unit.node, ...bases] : [unit.node]
      for (const declaration of chain) {
        for (const node of constructionCode(declaration)) this.scan(node, out, false)
        if (this.instanceUse(declaration) === "members") members = true
        // `super.m(K)`: the base's own member, which this class may override.
        if (constructionCode(declaration).some(usesSuper)) for (const clause of heritageOf(declaration)) this.scan(clause, out, false)
      }
      if (out.refs.has(unit.key)) {
        members = true
        for (const clause of heritageOf(unit.node)) this.scan(clause, out, false)
      }
    })
    const reach = this.reach(unit, code)
    return members && reach.writes ? this.reach(unit) : reach
  }

  /** How the construction code of a class uses the instance: not at all, only its fields (`this.a`), or in another way
   * (a method, a get accessor, `super`, `this` as a value). */
  private instanceUse(declaration: Node): "none" | "fields" | "members" {
    let use: "none" | "fields" | "members" = "none"
    const visit = (node: Node): void => {
      if (node.kind === SyntaxKind.SuperKeyword) use = "members"
      if (node.kind === SyntaxKind.ThisKeyword && use !== "members") {
        const access = node.parent as unknown as (Node & { readonly expression?: Node; readonly name?: Node }) | undefined
        const symbol = access?.kind === SyntaxKind.PropertyAccessExpression && access.name !== undefined ? certain(() => this.adapter.symbolAt(access.name as Node)) : undefined
        const declared = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(symbol))
        use = declared.length > 0 && declared.every((d) => d.kind === SyntaxKind.PropertyDeclaration) ? "fields" : "members"
      }
      for (const child of children(node)) visit(child)
    }
    for (const node of constructionCode(declaration)) visit(node)
    return use
  }

  /** The program classes a class extends, nearest first. */
  private basesOf(declaration: Node): Node[] {
    const out: Node[] = []
    for (let at: Node | undefined = declaration; at !== undefined; ) {
      const base: Node | undefined = children(heritageOf(at)[0] ?? at)[0]
      const target: Node | undefined = heritageOf(at).length === 0 || base === undefined ? undefined : strip((base as unknown as { readonly expression: Node }).expression)
      at = target?.kind === SyntaxKind.Identifier ? this.classDeclarationOf(target) : undefined
      if (at !== undefined) out.push(at)
    }
    return out
  }

  /** A `const` whose initializer is an object literal of data properties, none of whose
   * values can be a function: the object is new (no other code holds it) and no read of
   * it runs code with it as `this` (T-P0-69). */
  private inertTable(unit: Unit): boolean {
    try {
      if (unit.statement.kind !== SyntaxKind.VariableStatement || bindingKind((unit.statement as VariableStatement).declarationList) !== "const") return false
      const init = (unit.node as unknown as { readonly initializer?: Node }).initializer
      const literal = init === undefined ? undefined : strip(init)
      if (literal === undefined || literal.kind !== SyntaxKind.ObjectLiteralExpression) return false
      return children(literal).every((property) => {
        if (property.kind !== SyntaxKind.PropertyAssignment && property.kind !== SyntaxKind.ShorthandPropertyAssignment) return false
        const value = property.kind === SyntaxKind.PropertyAssignment ? (property as unknown as { readonly initializer: Node }).initializer : (property as unknown as { readonly name: Node }).name
        const type = certain(() => this.adapter.typesAt([value]))[0]
        return type !== undefined && !this.callable(type)
      })
    } catch (error) {
      // The literal could not be read: the sound answer is "not a table" (T-CHK-13).
      if (!(error instanceof CheckerPanicError)) throw error
      return false
    }
  }

  /** A `const` whose initializer is a regular-expression literal without `g` and `y` (T-P6-87): the object is new, and
   * matching with it writes nothing (RegExpBuiltinExec, ECMA-262 §22.2.7.2, sets `lastIndex` only under those flags).
   * What changes a later match or read of it is a write TO it, which needs the object: an own `exec`, `flags` or
   * `[Symbol.match]`, `compile` (§B.2.4.1), or a `lastIndex` that is no number (its conversion runs even without the
   * flags, and can throw). Code that can do any of these has an escaping use (`inertUse`). */
  private regexConstant(unit: Unit): boolean {
    if (unit.statement.kind !== SyntaxKind.VariableStatement || bindingKind((unit.statement as VariableStatement).declarationList) !== "const") return false
    const init = (unit.node as unknown as { readonly initializer?: Node }).initializer
    const literal = init === undefined ? undefined : strip(init)
    if (literal === undefined || literal.kind !== SyntaxKind.RegularExpressionLiteral) return false
    const text = textOf(literal) ?? "/g"
    return !/[gy]/.test(text.slice(text.lastIndexOf("/") + 1))
  }

  /** Whether a unit holds state an unmodelled write can change. */
  private holdsState(unit: Unit): boolean {
    try {
      return this.readsState(unit)
    } catch (error) {
      // The type of the binding could not be read, so it may hold an object: the sound answer is "holds state" (T-CHK-13).
      if (!(error instanceof CheckerPanicError)) throw error
      return true
    }
  }

  private readsState(unit: Unit): boolean {
    const statement = unit.statement
    if (isAmbientStatement(statement)) return false
    switch (statement.kind) {
      case SyntaxKind.VariableStatement: {
        const init = (unit.node as unknown as { readonly initializer?: Node }).initializer
        if (bindingKind((statement as VariableStatement).declarationList) !== "const") return true // a `let`/`var`/`using` binding can be rebound
        const name = (unit.node as unknown as { readonly name: Node }).name
        if (init !== undefined) {
          const bare = strip(init)
          if (bare.kind === SyntaxKind.ArrowFunction || bare.kind === SyntaxKind.FunctionExpression) return this.hasExpandoProperties(name)
        }
        const type = certain(() => this.adapter.typesAt([name]))[0]
        return type === undefined || !this.isPrimitive(type)
      }
      case SyntaxKind.FunctionDeclaration: {
        const name = (statement as unknown as { readonly name?: Node }).name
        return name !== undefined && this.hasExpandoProperties(name)
      }
      case SyntaxKind.ClassDeclaration:
      case SyntaxKind.ModuleDeclaration:
      case SyntaxKind.ExportAssignment:
        return true
      case SyntaxKind.EnumDeclaration:
        return !hasModifier(statement, SyntaxKind.ConstKeyword)
      default:
        return false
    }
  }

  /** Whether the function a declaration binds has expando properties (T-P0-68): TypeScript gives a function
   * declaration, or a `const` bound to a function, the properties a module-level assignment `f.v = …` adds
   * (TypeScript 3.1 property declarations on functions), and those are state an unmodelled write changes. The type of
   * a function without them has no properties of its own (`length`, `name` are the `Function` interface's, not the
   * type's). A type that cannot be read may have them (a panic of either query is "holds state", in `holdsState`). */
  private hasExpandoProperties(name: Node): boolean {
    const type = certain(() => this.adapter.typesAt([name]))[0]
    return type === undefined || certain(() => this.adapter.properties(type)).length > 0
  }

  /** The modules whose code can reach a lowered module: every lowered one,
   * every module whose static imports (`import`, `export … from`, `import x =
   * require`) lead to one, and every module that builds code or imports
   * dynamically. With every module lowered, all of them. */
  private relevantModules(): ReadonlySet<string> {
    const all = [...this.unitsByFile.keys()]
    if (all.every((rel) => this.lowered.has(rel))) return new Set(all)
    const edges = new Map<string, string[]>()
    const open = new Set<string>()
    for (const [rel, units] of this.unitsByFile) {
      const targets: string[] = []
      for (const unit of units) {
        const statement = unit.statement
        let specifier: Node | undefined
        if (statement.kind === SyntaxKind.ImportDeclaration || statement.kind === SyntaxKind.ExportDeclaration) specifier = (statement as unknown as { readonly moduleSpecifier?: Node }).moduleSpecifier
        else if (statement.kind === SyntaxKind.ImportEqualsDeclaration) specifier = (statement as unknown as { readonly moduleReference?: { readonly expression?: Node } }).moduleReference?.expression
        if (specifier === undefined) continue
        let symbolAt: SymbolRef | undefined
        try {
          symbolAt = certain(() => this.adapter.symbolAt(specifier))
        } catch (error) {
          // An import edge that could not be read: this module may lead to a lowered one, so it is relevant (T-CHK-13).
          if (!(error instanceof CheckerPanicError)) throw error
          open.add(rel)
        }
        const target = symbolAt === undefined ? undefined : this.adapter.declarationPaths(symbolAt)[0]
        const file = target === undefined ? undefined : this.files.get(target.toLowerCase())
        if (file !== undefined) targets.push(relPath(this.repoRoot, file.fileName))
      }
      edges.set(rel, targets)
      const text = (units[0]?.file as unknown as { readonly text?: string } | undefined)?.text ?? ""
      if (/\b(?:import|require|eval|Function)\s*\(|\bnew\s+Function\b/.test(text)) open.add(rel)
    }
    const relevant = new Set<string>([...this.lowered, ...open])
    for (;;) {
      let grew = false
      for (const [rel, targets] of edges) {
        if (!relevant.has(rel) && targets.some((t) => relevant.has(t))) {
          relevant.add(rel)
          grew = true
        }
      }
      if (!grew) return relevant
    }
  }

  refusals(present: ReadonlySet<string>): readonly ModuleInitRefusal[] {
    // 1. Taint: the stateful units every writing unmodelled unit reaches.
    const tainted = new Map<string, Unit>() // key → the unmodelled unit that taints it
    let everything: Unit | undefined
    const relevant = this.relevantModules()
    for (const [rel, units] of this.unitsByFile) {
      if (!relevant.has(rel)) continue
      for (const unit of units) {
        const code = this.unmodelledCode(unit)
        if (code === undefined) continue
        const reach = code === "all" ? this.reach(unit) : this.constructionReach(unit)
        if (!reach.writes && !reach.universal) continue
        if (reach.universal && everything === undefined) everything = unit
        for (const key of reach.units) {
          const target = this.unitByKey.get(key)
          if (target === undefined || tainted.has(key) || !this.holdsState(target)) continue
          // A lookup table (T-P0-69) or a constant regular expression (T-P6-87) no code of the reach can hand to a write
          // keeps its value. A reach that builds code at run time taints every declaration below, this exception aside.
          if (!reach.escapes.has(key) && (this.inertTable(target) || this.regexConstant(target))) continue
          tainted.set(key, unit)
        }
      }
    }
    if (everything !== undefined) {
      for (const units of this.unitsByFile.values()) for (const unit of units) if (!tainted.has(unit.key) && this.holdsState(unit)) tainted.set(unit.key, everything)
    }
    if (tainted.size === 0) return []

    // 2. Readers: every unit of a lowered module whose source names a tainted
    // unit or a reader, transitively (compile-time reads included). Each
    // records what it names and the tainted unit behind it.
    const readers = new Map<string, { readonly via: string; readonly root: string }>()
    for (;;) {
      let grew = false
      for (const [rel, units] of this.unitsByFile) {
        if (!this.lowered.has(rel)) continue
        for (const unit of units) {
          if (tainted.has(unit.key) || readers.has(unit.key)) continue
          const summary = this.unmodelledCode(unit) === "construction" ? this.memberSummary(unit) : this.summary(unit)
          const named = (ref: string): boolean => tainted.has(ref) || readers.has(ref)
          // A namespace object used as a value names every declaration of its module.
          const viaModule = [...summary.modules].sort().flatMap((rel) => (this.unitsByFile.get(rel) ?? []).map((u) => u.key)).find(named)
          // A unit whose names could not be read may name any tainted unit: it is a reader of the first one (the widest reading).
          const viaUnreadable = summary.unreadable ? [...tainted.keys(), ...readers.keys()].sort()[0] : undefined
          const via = [...summary.refs].sort().find(named) ?? viaModule ?? viaUnreadable
          if (via === undefined) continue
          readers.set(unit.key, { via, root: tainted.has(via) ? via : (readers.get(via) as { root: string }).root })
          grew = true
        }
      }
      if (!grew) break
    }

    // 3. The refusals of the declarations the program holds.
    const refusals: ModuleInitRefusal[] = []
    const where = (unit: Unit): string => {
      const span = spanOf(unit.statement, unit.file, this.repoRoot)
      return `${span.file}:${span.line}:${span.column}`
    }
    const idOf = (key: string): string => {
      const unit = this.unitByKey.get(key) as Unit
      return `v:${unit.rel}#${unit.name}`
    }
    const readRoots = new Set<string>()
    for (const [key, { via, root }] of [...readers].sort(([a], [b]) => a.localeCompare(b))) {
      const unit = this.unitByKey.get(key) as Unit
      const decls = this.declsOf(unit, present)
      if (decls.length > 0) readRoots.add(root)
      const reason = via === root ? "it is refused (TSL-E244)" : `it reads ${idOf(root)}, which is refused (TSL-E244)`
      for (const decl of decls) {
        refusals.push({ decl, code: "TSL-E217", message: `${idName(decl)} uses ${idOf(via)}, and ${reason}`, span: spanOf(unit.statement, unit.file, this.repoRoot) })
      }
    }
    for (const [key, cause] of tainted) {
      const unit = this.unitByKey.get(key) as Unit
      const message = `${unit.name} holds module state that ${this.describe(cause)} (${where(cause)}) can write, and the model does not run that code`
      const span = spanOf(unit.statement, unit.file, this.repoRoot)
      const decls = this.declsOf(unit, present)
      for (const decl of decls) refusals.push({ decl, code: "TSL-E244", message, span })
      // Not in the program (already refused, an enum, a class type) but read
      // by a declaration that is: the refusal its readers name, located.
      if (decls.length === 0 && readRoots.has(key)) refusals.push({ decl: idOf(key) as DeclId, code: "TSL-E244", message, span })
    }
    return refusals.sort((a, b) => a.decl.localeCompare(b.decl) || a.code.localeCompare(b.code))
  }

  private describe(unit: Unit): string {
    switch (unit.statement.kind) {
      case SyntaxKind.FunctionDeclaration:
        return `the function ${unit.name}, which is not extracted`
      case SyntaxKind.ClassDeclaration:
        return this.unmodelledCode(unit) === "construction" ? `the construction of the class ${unit.name}, which has no constructor function,` : `the class ${unit.name}, which is not extracted`
      case SyntaxKind.VariableStatement:
        return `the initializer of ${unit.name}, which is not extracted`
      case SyntaxKind.ModuleDeclaration:
        return `the body of the namespace ${unit.name}`
      case SyntaxKind.ExportAssignment:
        return "the exported expression"
      default:
        return "a module-level statement"
    }
  }

  /** The program declarations (functions and constants) a unit stands for. */
  private declsOf(unit: Unit, present: ReadonlySet<string>): DeclId[] {
    const base = `v:${unit.rel}#${unit.name}`
    const out: DeclId[] = []
    for (const id of present) {
      if (id === base || id.startsWith(`${base}__`) || (unit.statement.kind === SyntaxKind.ClassDeclaration && id.startsWith(`${base}.`))) out.push(id as DeclId)
    }
    return out.sort()
  }
}

/** The code `new` runs of a class's own body (T-P6-150): the initializers of its fields and its constructor. An
 * admitted class has no static field, and any other class is unmodelled code whole. */
function constructionCode(declaration: Node): Node[] {
  return (declaration as unknown as { readonly members: readonly Node[] }).members.flatMap((member) => {
    if (member.kind === SyntaxKind.Constructor) return [member]
    const initializer = member.kind === SyntaxKind.PropertyDeclaration ? (member as unknown as { readonly initializer?: Node }).initializer : undefined
    return initializer === undefined ? [] : [initializer]
  })
}

/** The `extends` clause of a class, if any. */
function heritageOf(declaration: Node): Node[] {
  return ((declaration as unknown as { readonly heritageClauses?: readonly Node[] }).heritageClauses ?? []).filter((c) => (c as unknown as { readonly token: SyntaxKind }).token === SyntaxKind.ExtendsKeyword)
}

function usesSuper(node: Node): boolean {
  return node.kind === SyntaxKind.SuperKeyword || children(node).some(usesSuper)
}

/** The global object's names. */
const GLOBAL_OBJECTS: ReadonlySet<string> = new Set(["globalThis", "window", "self", "global"])

/** `x.name` or `x["name"]` for the identifier `x` (the member's own rules apply). */
function staticMember(identifier: Node): boolean {
  const parent = identifier.parent
  if (parent === undefined || !same((parent as unknown as { readonly expression?: Node }).expression, identifier)) return false
  if (parent.kind === SyntaxKind.PropertyAccessExpression) return true
  if (parent.kind !== SyntaxKind.ElementAccessExpression) return false
  const key = (parent as unknown as { readonly argumentExpression?: Node }).argumentExpression
  const literal = key === undefined ? undefined : strip(key)
  return literal !== undefined && (literal.kind === SyntaxKind.StringLiteral || literal.kind === SyntaxKind.NoSubstitutionTemplateLiteral || literal.kind === SyntaxKind.NumericLiteral)
}

/** `x instanceof Function`: a test, not a use of the constructor. */
function instanceOfOperand(identifier: Node): boolean {
  const parent = identifier.parent
  return parent !== undefined && parent.kind === SyntaxKind.BinaryExpression && (parent as unknown as { readonly operatorToken: Node }).operatorToken.kind === SyntaxKind.InstanceOfKeyword && same((parent as unknown as { readonly right: Node }).right, identifier)
}

/** A member access that can yield code built at run time: `eval` or `Function`
 * (of the global object), or `constructor` (of a function, the Function
 * constructor) unless only its `name` is read or it is compared. */
function buildsCode(member: string, access: Node): boolean {
  if (member === "eval" || member === "Function") return true
  if (member !== "constructor") return false
  let at = access
  while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
  const parent = at.parent
  if (parent === undefined) return true
  if (parent.kind === SyntaxKind.PropertyAccessExpression && same((parent as unknown as { readonly expression: Node }).expression, at)) return textOf((parent as unknown as { readonly name: Node }).name) !== "name"
  if (parent.kind === SyntaxKind.BinaryExpression) {
    const op = (parent as unknown as { readonly operatorToken: Node }).operatorToken.kind
    return !(op === SyntaxKind.EqualsEqualsEqualsToken || op === SyntaxKind.ExclamationEqualsEqualsToken || op === SyntaxKind.EqualsEqualsToken || op === SyntaxKind.ExclamationEqualsToken)
  }
  return true
}

function isWrapper(node: Node): boolean {
  switch (node.kind) {
    case SyntaxKind.ParenthesizedExpression:
    case SyntaxKind.AsExpression:
    case SyntaxKind.SatisfiesExpression:
    case SyntaxKind.TypeAssertionExpression:
    case SyntaxKind.NonNullExpression:
      return true
    default:
      return false
  }
}

/** The value of `expression` (through parentheses and assertions) is called,
 * constructed or used as a template tag. */
function invokedThrough(expression: Node): boolean {
  let at = expression
  while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
  const parent = at.parent
  if (parent === undefined) return false
  if (parent.kind === SyntaxKind.CallExpression || parent.kind === SyntaxKind.NewExpression) return same((parent as unknown as { readonly expression: Node }).expression, at)
  if (parent.kind === SyntaxKind.TaggedTemplateExpression) return same((parent as unknown as { readonly tag: Node }).tag, at)
  return false
}

/** A constructor body with `return <value>` (not inside a nested function). */
function returnsValue(constructor: Node): boolean {
  const body = (constructor as unknown as { readonly body?: Node }).body
  if (body === undefined) return false
  let found = false
  const visit = (node: Node): void => {
    if (found || isFunctionLike(node) || node.kind === SyntaxKind.ClassDeclaration || node.kind === SyntaxKind.ClassExpression) return
    if (node.kind === SyntaxKind.ReturnStatement && (node as unknown as { readonly expression?: Node }).expression !== undefined) {
      found = true
      return
    }
    for (const child of children(node)) visit(child)
  }
  for (const child of children(body)) visit(child)
  return found
}

/** `eval("…")` whose literal code has no assignment, update, call, `new`,
 * `delete`, `import`, template, block or function: it can only read. */
function inertEvalCall(callee: Node): boolean {
  const call = callee.parent
  if (call === undefined || call.kind !== SyntaxKind.CallExpression || !same((call as unknown as { readonly expression: Node }).expression, callee)) return false
  const args = (call as unknown as { readonly arguments: readonly Node[] }).arguments
  if (args.length !== 1) return false
  const code = args[0] as Node
  if (code.kind !== SyntaxKind.StringLiteral && code.kind !== SyntaxKind.NoSubstitutionTemplateLiteral) return false
  const text = textOf(code) ?? "="
  return /^[^=()[\]`{};]*$/.test(text) && !/\+\+|--|\b(?:delete|import|new|eval|Function)\b/.test(text)
}


/** Program declaration ids the pass may refuse: every function and constant. */
export function presentDeclarations(program: TsirProgram): Set<string> {
  const out = new Set<string>()
  for (const module of program.modules) {
    for (const fn of module.functions) out.add(fn.id)
    for (const constant of module.constants) out.add(constant.id)
  }
  return out
}
