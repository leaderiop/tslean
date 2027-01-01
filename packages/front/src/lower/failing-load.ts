import { isErased } from "../node-syntax.ts"
import { bindingKind, certain, SyntaxKind } from "../tsapi.ts"
import type { CheckerAdapter, Node, SourceFile } from "../tsapi.ts"
import { children, hasModifier, placeOf, same, startsAbove, strip, textOf } from "./syntax-shape.ts"

/**
 * Where the loading of a file surely ends with an error (T-P6-847, EL-COMP-007 §9): at a `throw`, or at a read of a `const`, a `let` or a class that has
 * no value yet, which is a ReferenceError. Only code counts that runs whenever the file is loaded: what stands at module level, and the functions that it
 * calls by their names. What a condition, a loop or a `try` holds may not run, and nothing behind a `return` that may come first.
 */
export interface SureEnd {
  readonly at: Node
  /** What is read there; without it a `throw`. */
  readonly name?: string
}

type Step = { readonly reads: Node; readonly at: Node } | { readonly calls: Node } | { readonly throws: Node }

interface View {
  readonly left: Node
  readonly right: Node
  readonly operatorToken: Node
  readonly expression?: Node
  readonly arguments?: readonly Node[]
  readonly argumentExpression: Node
  readonly asteriskToken?: Node
  readonly body?: Node
  readonly condition: Node
  readonly declarationList: Node
  readonly heritageClauses?: readonly (Node & { readonly token: SyntaxKind; readonly types: readonly Node[] })[]
  readonly initializer?: Node
  readonly members: readonly Node[]
  readonly name?: Node
  readonly operand: Node
  readonly properties: readonly Node[]
  readonly questionDotToken?: Node
  readonly tag: Node
  readonly template: Node
  readonly templateSpans: readonly Node[]
  readonly elements: readonly Node[]
}
const view = (node: Node): View => node as unknown as View

/** A statement of a file, or one variable of it: what stands above it has its value when it runs. */
export function unitsAt(file: SourceFile): readonly Node[] {
  return children(file).flatMap((statement) => (statement.kind === SyntaxKind.VariableStatement ? children(view(statement).declarationList) : [statement]))
}

/** Whether `declaration` stands in the file of `unit` and has no value yet while that one runs. A class has one before its static members run, by some targets. */
export const comesAfter = (declaration: Node, unit: Node): boolean => startsAbove(unit, declaration) || (same(unit, declaration) && declaration.kind !== SyntaxKind.ClassDeclaration)

export class SureEnds {
  private readonly adapter: CheckerAdapter
  private readonly files: ReadonlyMap<string, SourceFile>
  private readonly isEs: (file: SourceFile) => boolean
  private readonly steps = new Map<string, readonly Step[]>()
  private readonly names = new Map<SourceFile, ReadonlySet<string>>()
  private readonly usings = new Map<SourceFile, number>()

  constructor(adapter: CheckerAdapter, files: ReadonlyMap<string, SourceFile>, isEs: (file: SourceFile) => boolean) {
    this.adapter = adapter
    this.files = files
    this.isEs = isEs
  }

  /** The first place where `unit` surely ends with an error, `isUnset` telling which declarations have no value yet. */
  endOf(unit: Node, isUnset: (declaration: Node) => boolean): SureEnd | undefined {
    const seen = new Set<string>()
    const open = [...this.stepsOf(unit)].reverse()
    for (let step = open.pop(); step !== undefined; step = open.pop()) {
      if ("throws" in step) return { at: step.throws }
      if ("reads" in step) {
        if (isUnset(step.reads)) return { at: step.at, name: textOf(step.at)! }
      } else if (!seen.has(placeOf(step.calls))) {
        seen.add(placeOf(step.calls))
        for (const next of [...this.stepsOf(view(step.calls).body!)].reverse()) open.push(next)
      }
    }
    return undefined
  }

  /** What surely happens when `code` runs, in its order. */
  private stepsOf(code: Node): readonly Step[] {
    const known = this.steps.get(placeOf(code))
    if (known !== undefined) return known
    const steps: Step[] = []
    const open: (Node | Step)[] = [code]
    const pushEach = (next: readonly (Node | Step | undefined)[]): void => {
      for (const item of [...next].reverse()) if (item !== undefined) open.push(item)
    }
    const push = (first: Node | undefined, then?: Node | Step): void => pushEach([first, then])
    for (let at = open.pop(); at !== undefined; at = open.pop()) {
      if (!("kind" in at)) {
        steps.push(at)
        continue
      }
      const node = at
      if (isErased(node)) continue
      const { expression, initializer, left, right } = view(node)
      switch (node.kind) {
        case SyntaxKind.Block:
        case SyntaxKind.VariableDeclarationList:
        case SyntaxKind.ArrayLiteralExpression:
        case SyntaxKind.ClassStaticBlockDeclaration:
          pushEach(children(node))
          break
        case SyntaxKind.VariableStatement:
          push(view(node).declarationList)
          break
        case SyntaxKind.VariableDeclaration:
        case SyntaxKind.PropertyAssignment:
          push(initializer)
          break
        case SyntaxKind.ThrowStatement:
          open.length = 0
          push(expression, { throws: node })
          break
        case SyntaxKind.ReturnStatement:
          open.length = 0
          push(expression)
          break
        case SyntaxKind.IfStatement:
        case SyntaxKind.SwitchStatement:
        case SyntaxKind.WhileStatement:
        case SyntaxKind.ForInStatement:
        case SyntaxKind.ForOfStatement:
          if (canReturn(node)) open.length = 0
          push(expression)
          break
        case SyntaxKind.ForStatement:
          if (canReturn(node)) open.length = 0
          push(initializer)
          break
        case SyntaxKind.DoStatement:
        case SyntaxKind.LabeledStatement:
        case SyntaxKind.TryStatement:
          if (canReturn(node)) open.length = 0
          break
        case SyntaxKind.ClassDeclaration:
        case SyntaxKind.ClassExpression:
          pushEach([...(view(node).heritageClauses ?? []).filter(({ token }) => token === SyntaxKind.ExtendsKeyword).flatMap(({ types }) => types.map((type) => view(type).expression)), ...view(node).members.map((member) => (member.kind === SyntaxKind.ClassStaticBlockDeclaration ? member : member.kind === SyntaxKind.PropertyDeclaration && hasModifier(member, SyntaxKind.StaticKeyword) ? view(member).initializer : undefined))])
          break
        case SyntaxKind.ExpressionStatement:
        case SyntaxKind.ExportAssignment:
        case SyntaxKind.ParenthesizedExpression:
        case SyntaxKind.AsExpression:
        case SyntaxKind.SatisfiesExpression:
        case SyntaxKind.TypeAssertionExpression:
        case SyntaxKind.NonNullExpression:
        case SyntaxKind.SpreadElement:
        case SyntaxKind.SpreadAssignment:
        case SyntaxKind.TypeOfExpression:
        case SyntaxKind.VoidExpression:
        case SyntaxKind.DeleteExpression:
        case SyntaxKind.AwaitExpression:
        case SyntaxKind.TemplateSpan:
          push(expression)
          break
        case SyntaxKind.PrefixUnaryExpression:
        case SyntaxKind.PostfixUnaryExpression:
          push(view(node).operand)
          break
        case SyntaxKind.ConditionalExpression:
          push(view(node).condition)
          break
        case SyntaxKind.BinaryExpression:
          if (SKIPPING.has(view(node).operatorToken.kind)) push(left)
          // A pattern on the left has defaults that may not run.
          else push(left.kind === SyntaxKind.ObjectLiteralExpression || left.kind === SyntaxKind.ArrayLiteralExpression ? undefined : left, right)
          break
        case SyntaxKind.ObjectLiteralExpression:
          pushEach(view(node).properties)
          break
        case SyntaxKind.TemplateExpression:
          pushEach(view(node).templateSpans)
          break
        case SyntaxKind.TaggedTemplateExpression:
          push(view(node).tag, view(node).template)
          break
        case SyntaxKind.ElementAccessExpression:
          push(expression, isOptional(node) ? undefined : view(node).argumentExpression)
          break
        case SyntaxKind.NewExpression:
          pushEach([expression, ...(view(node).arguments ?? [])])
          break
        case SyntaxKind.CallExpression: {
          if (isOptional(node)) push(expression)
          else {
            const called = this.functionOf(strip(expression!))
            pushEach([expression, ...view(node).arguments!, called === undefined ? undefined : { calls: called }])
          }
          break
        }
        case SyntaxKind.PropertyAccessExpression: {
          const value = this.isNamespace(expression!) ? this.declarationAt(view(node).name!) : undefined
          if (value === undefined) push(expression)
          else this.read(value, view(node).name!, steps)
          break
        }
        case SyntaxKind.ShorthandPropertyAssignment: {
          const value = this.declarationAt(view(node).name!)
          if (value !== undefined) this.read(value, view(node).name!, steps)
          break
        }
        case SyntaxKind.Identifier: {
          const value = this.declarationAt(node)
          if (value !== undefined) this.read(value, node, steps)
          break
        }
        // Of every other form nobody says here what it surely runs.
        default:
      }
    }
    this.steps.set(placeOf(code), steps)
    return steps
  }

  private read(declaration: Node, at: Node, steps: Step[]): void {
    const file = declaration.getSourceFile() as SourceFile
    if (!hasNoValueAbove(declaration) || this.usingAt(file) < declaration.pos) return
    // Under CommonJS an `export const` is a member of an object: `undefined`, and no error. So is every name of another file, and of those one without its value is
    // asked about only among ES modules (`filesThatNeverLoad`).
    if (!isExported(declaration) || this.isEs(file)) steps.push({ reads: declaration, at })
  }

  /** Where the first `using` at module level stands: the compiler writes each `const` and class below it as a `var`, for some targets. */
  private usingAt(file: SourceFile): number {
    let known = this.usings.get(file)
    if (known === undefined) this.usings.set(file, (known = children(file).find((statement) => statement.kind === SyntaxKind.VariableStatement && /using$/i.test(bindingKind(view(statement).declarationList)))?.pos ?? Infinity))
    return known
  }

  /** The function whose code a call of `callee` surely runs up to its end or its error. Of an `async` one and a generator nobody gets the error. */
  private functionOf(callee: Node): Node | undefined {
    let found: Node | undefined = callee
    if (callee.kind === SyntaxKind.Identifier) found = this.declarationAt(callee)
    else if (callee.kind === SyntaxKind.PropertyAccessExpression) found = this.isNamespace(view(callee).expression!) ? this.declarationAt(view(callee).name!) : undefined
    if (found?.kind === SyntaxKind.VariableDeclaration) found = bindingKind(found.parent) === "const" && view(found).initializer !== undefined ? strip(view(found).initializer!) : undefined
    // TypeScript lets nobody give a `function` another value; in JavaScript everybody can.
    if (found?.kind === SyntaxKind.FunctionDeclaration && /\.[cm]?jsx?$/i.test((found.getSourceFile() as SourceFile).fileName)) return undefined
    if (found === undefined || !CALLED.has(found.kind) || view(found).body === undefined) return undefined
    return hasModifier(found, SyntaxKind.AsyncKeyword) || view(found).asteriskToken !== undefined ? undefined : found
  }

  /** Whether `node` names an imported module. A parameter can have the same name, and the type of the module too. */
  private isNamespace(node: Node): boolean {
    if (node.kind !== SyntaxKind.Identifier || !this.namesOf(node.getSourceFile() as SourceFile).has(`* ${textOf(node)!}`)) return false
    const symbol = certain(() => this.adapter.symbolAt(node))
    return symbol !== undefined && certain(() => this.adapter.declarationsOf(symbol)).some(({ kind }) => kind === SyntaxKind.NamespaceImport)
  }

  /** The declaration of a value at module level that `name` stands for, when it is the only one. */
  private declarationAt(name: Node): Node | undefined {
    const parent = name.parent as Node & { readonly name?: Node }
    const isMember = parent.kind === SyntaxKind.PropertyAccessExpression && same(parent.name, name)
    if (!isMember && !this.namesOf(name.getSourceFile() as SourceFile).has(textOf(name)!)) return undefined
    const symbol = certain(() => (parent.kind === SyntaxKind.ShorthandPropertyAssignment && same(parent.name, name) ? this.adapter.shorthandValueSymbol(parent) : this.adapter.symbolAt(name)))
    if (symbol === undefined) return undefined
    const declarations = certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol), (path) => this.files.has(path.toLowerCase()))).filter((declaration) => !isErased(declaration))
    const [only] = declarations
    return declarations.length === 1 && statementOf(only!)?.parent.kind === SyntaxKind.SourceFile ? only : undefined
  }

  /** The names at module level that the checker is asked about, the names of imported modules with a star too: most names are none of them. */
  private namesOf(file: SourceFile): ReadonlySet<string> {
    const known = this.names.get(file)
    if (known !== undefined) return known
    const names = new Set<string>()
    for (const statement of children(file)) {
      if (isErased(statement)) continue
      const open = statement.kind === SyntaxKind.ImportDeclaration ? children(statement) : statement.kind === SyntaxKind.VariableStatement ? [view(statement).declarationList] : [SyntaxKind.FunctionDeclaration, SyntaxKind.ClassDeclaration].includes(statement.kind) ? [statement] : []
      for (let node = open.pop(); node !== undefined; node = open.pop()) {
        const name = view(node).name
        if (name?.kind === SyntaxKind.Identifier) names.add(textOf(name)!)
        if (node.kind === SyntaxKind.NamespaceImport) names.add(`* ${textOf(name)!}`)
        if (HOLDING.has(node.kind)) for (const child of children(node)) open.push(child)
      }
    }
    this.names.set(file, names)
    return names
  }
}

const CALLED: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.FunctionDeclaration, SyntaxKind.FunctionExpression, SyntaxKind.ArrowFunction])
const FUNCTIONS: ReadonlySet<SyntaxKind> = new Set([...CALLED, SyntaxKind.MethodDeclaration, SyntaxKind.Constructor, SyntaxKind.GetAccessor, SyntaxKind.SetAccessor])
/** What holds the names that an import or a variable statement gives. */
const HOLDING: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ImportClause, SyntaxKind.NamedImports, SyntaxKind.VariableDeclarationList, SyntaxKind.VariableDeclaration, SyntaxKind.ObjectBindingPattern, SyntaxKind.ArrayBindingPattern, SyntaxKind.BindingElement])
/** The right side may not run. */
const SKIPPING: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.AmpersandAmpersandToken, SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken, SyntaxKind.AmpersandAmpersandEqualsToken, SyntaxKind.BarBarEqualsToken, SyntaxKind.QuestionQuestionEqualsToken])

/** Whether a `?.` stands in the chain: it ends the whole chain, its arguments with it. */
function isOptional(chain: Node): boolean {
  for (let at: Node | undefined = chain; at !== undefined; at = view(at).expression) if (view(at).questionDotToken !== undefined) return true
  return false
}

/** Whether a `return` in `statement` can end the function around it. */
function canReturn(statement: Node): boolean {
  const open = [statement]
  for (let node = open.pop(); node !== undefined; node = open.pop()) {
    if (node.kind === SyntaxKind.ReturnStatement) return true
    if (!FUNCTIONS.has(node.kind)) for (const child of children(node)) open.push(child)
  }
  return false
}

/** The statement that gives a variable, a class or a function its name. */
function statementOf(declaration: Node): Node | undefined {
  let at = declaration
  while (at.kind === SyntaxKind.BindingElement || at.kind === SyntaxKind.ObjectBindingPattern || at.kind === SyntaxKind.ArrayBindingPattern) at = at.parent
  if (at.kind === SyntaxKind.VariableDeclaration) return at.parent.parent
  return at.kind === SyntaxKind.ClassDeclaration || at.kind === SyntaxKind.FunctionDeclaration ? at : undefined
}

const isExported = (declaration: Node): boolean => declaration.kind !== SyntaxKind.ClassDeclaration && hasModifier(statementOf(declaration)!, SyntaxKind.ExportKeyword)

/** Whether a read above the declaration is an error: a `var` is `undefined` there, and a `function` has its value. */
function hasNoValueAbove(declaration: Node): boolean {
  if (declaration.kind === SyntaxKind.ClassDeclaration) return true
  const statement = statementOf(declaration)!
  return statement.kind === SyntaxKind.VariableStatement && ["const", "let"].includes(bindingKind(view(statement).declarationList))
}
