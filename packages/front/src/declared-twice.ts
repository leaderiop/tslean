import type { CheckerAdapter, Node, SourceFile } from "./tsapi.ts"
import { commentsOf } from "./comments.ts"
import { bindingKind, certain, SyntaxKind } from "./tsapi.ts"
import { exactLiteralText } from "./literal-text.ts"
import { hasModifier, isAssignmentTarget, isFunctionLike } from "./lower/syntax-shape.ts"

/**
 * The names that one scope declares twice (T-P6-679, EL-COMP-008).
 *
 * TypeScript reports them, and a comment can silence it (`@ts-ignore`). Then the checker takes one of the declarations and the program that runs has
 * the other one, or Node does not load the file. So the declarations are read here and not the errors: two of one name are too many, unless
 * TypeScript makes one thing of them (`#isOneThing`, `#isOneMember`). An import declares its name too.
 */

/** Two declarations of `name` in one scope; `second` is the later one. */
export interface DeclaredTwice {
  readonly file: SourceFile
  readonly name: string
  readonly first: Place
  readonly second: Place
}
export interface Place {
  readonly node: Node
  /** What it is, with its article. */
  readonly what: string
}

type Role =
  | "constant" | "variable" | "var" | "parameter" | "caught error" | "function" | "class" | "enum" | "const enum" | "namespace" | "interface" | "type" | "type parameter" | "import"
  | "property" | "method" | "getter" | "setter" | "constructor" | "enum member" | "export" | "label"
/** What a name can mean, each beside the others. */
type Meaning = "value" | "type" | "namespace"
interface Entry extends Place {
  readonly role: Role
  /** `undefined`: an import, whose target says it. */
  readonly means: readonly Meaning[] | undefined
  readonly hasBody: boolean
  /** How the declaration is exported. What is one thing is exported in one way. */
  readonly exported: "no" | "yes" | "default"
  readonly isAmbient: boolean
  /** Of a member: the body it is written in. A class and an interface can have several. */
  readonly within: Node | undefined
}

interface View {
  readonly name?: Node
  readonly text?: string
  readonly body?: Node
  readonly block?: Node
  readonly label?: Node
  readonly statement?: Node
  readonly expression?: Node
  readonly variableDeclaration?: Node
  readonly declarationList?: Node
  readonly moduleSpecifier?: Node
  readonly exportClause?: Node
  readonly postfixToken?: Node
  readonly type?: Node
  readonly declarations?: readonly Node[]
  readonly parameters?: readonly Node[]
  readonly typeParameters?: readonly Node[]
  readonly elements?: readonly Node[]
  readonly members?: readonly Node[]
  readonly properties?: readonly Node[]
  readonly modifiers?: readonly Node[]
}
const viewOf = (node: Node): View => node as unknown as View
/** The API drops a U+FEFF at the start of a string. */
const textOf = (name: Node): string =>
  name.kind === SyntaxKind.StringLiteral || name.kind === SyntaxKind.NoSubstitutionTemplateLiteral ? exactLiteralText(name.getSourceFile(), name) : viewOf(name).text!
const eachChild = (node: Node, visit: (child: Node) => void): void => void node.forEachChild(visit)

class Scope {
  readonly names = new Map<string, Entry[]>()
  /** The members of the classes, interfaces and enums, and the exports of the namespaces, which are one thing by their name. */
  readonly inside = new Map<string, Scope>()
  readonly parent: Scope | undefined
  /** @param parent the scope around a block, which a `var` in the block passes; `undefined`: a `var` stays here. */
  constructor(parent?: Scope) {
    this.parent = parent
  }
  add(name: string, entry: Entry): void {
    const known = this.names.get(name)
    if (known === undefined) this.names.set(name, [entry])
    else known.push(entry)
  }
  /** Two bodies of one thing: what stands in both is together. */
  take(other: Scope, isTaken: (entry: Entry) => boolean): void {
    for (const [name, entries] of other.names) for (const entry of entries) if (isTaken(entry)) this.add(name, entry)
    for (const [thing, inside] of other.inside) {
      const name = thing.slice(thing.indexOf(" ") + 1)
      if (other.names.get(name)?.some(isTaken) === true) this.of(thing).take(inside, () => true)
    }
  }
  of(thing: string): Scope {
    const scope = this.inside.get(thing) ?? new Scope()
    this.inside.set(thing, scope)
    return scope
  }
}

const VALUE: readonly Meaning[] = ["value"]
const TYPE: readonly Meaning[] = ["type"]
const BOTH: readonly Meaning[] = ["value", "type"]
const NAMESPACE: readonly Meaning[] = ["namespace"]

/** The name that a member or a key has for sure, after a mark of what it is and a colon: `#a`, `"#a"` and `[a]` are three names. Two keys in brackets
 * that are no literals can differ in an object; in a class each is one value. */
function keyOf(name: Node, isMember: boolean): string | undefined {
  if (name.kind === SyntaxKind.PrivateIdentifier) return `#:${textOf(name)}`
  if (name.kind !== SyntaxKind.ComputedPropertyName) return `:${textOf(name)}`
  const expression = viewOf(name).expression!
  if (expression.kind === SyntaxKind.StringLiteral || expression.kind === SyntaxKind.NumericLiteral || expression.kind === SyntaxKind.NoSubstitutionTemplateLiteral) return keyOf(expression, isMember)
  return isMember ? `[:[${expression.getText()}]` : undefined
}

/** Whether a namespace has a value: one of types alone has none. */
export function hasValue(body: Node | undefined): boolean {
  if (body === undefined) return false
  if (body.kind === SyntaxKind.ModuleDeclaration) return hasValue(viewOf(body).body)
  let found = false
  eachChild(body, (statement) => {
    if (statement.kind === SyntaxKind.ModuleDeclaration ? hasValue(viewOf(statement).body) : statement.kind !== SyntaxKind.InterfaceDeclaration && statement.kind !== SyntaxKind.TypeAliasDeclaration) found = true
  })
  return found
}

const pairOf = (a: Entry, b: Entry): string => [a.role, b.role].sort().join(" ")
/** The pairs that are one thing for TypeScript, each in the order of the alphabet. */
const ONE_THING: ReadonlySet<string> = new Set([
  "function function", "interface interface", "class interface", "namespace namespace", "class namespace", "function namespace", "enum namespace", "enum enum", "const enum const enum",
])
/** A `var` that is written again is the variable that there is. Its types can differ under a silenced error; no `var` is translated (TSL-E231). */
const ONE_VARIABLE: ReadonlySet<string> = new Set(["var var", "parameter var", "caught error var"])

const MEMBERS: ReadonlyMap<SyntaxKind, Role> = new Map<SyntaxKind, Role>([
  [SyntaxKind.PropertyDeclaration, "property"], [SyntaxKind.PropertySignature, "property"], [SyntaxKind.MethodDeclaration, "method"], [SyntaxKind.MethodSignature, "method"],
  [SyntaxKind.GetAccessor, "getter"], [SyntaxKind.SetAccessor, "setter"], [SyntaxKind.Constructor, "constructor"],
])
/** The types that have parameters. */
const SIGNATURES: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.FunctionType, SyntaxKind.ConstructorType, SyntaxKind.MethodSignature, SyntaxKind.CallSignature, SyntaxKind.ConstructSignature,
])

class Search {
  readonly found: DeclaredTwice[] = []
  readonly #file: SourceFile
  readonly #adapter: CheckerAdapter
  constructor(file: SourceFile, adapter: CheckerAdapter) {
    this.#file = file
    this.#adapter = adapter
  }

  run(): readonly DeclaredTwice[] {
    const module = new Scope()
    const exports = new Scope()
    eachChild(this.#file, (statement) => {
      this.#visit(statement, module, false)
      this.#exports(statement, exports)
    })
    this.#close(module)
    // What a file declares under one name is one export of it, and asked about where it is declared.
    this.#judge(exports, (a, b) => {
      if (a.role === "export" && b.role === "export") return false
      const means = this.#meansOf(b)
      if (a.exported === "default" || b.exported === "default") return a.role === "function" && b.role === "function" && !(a.hasBody && b.hasBody)
      // Two `var` of one name are one variable, and yet two exports of it.
      return a.role === b.role ? a.role !== "var" : (a.role !== "export" && b.role !== "export") || !this.#meansOf(a).some((one) => means.includes(one))
    })
    this.#stars(exports)
    return this.found
  }

  /* ---------------- what is too many ---------------- */

  #close(scope: Scope): void {
    this.#judge(scope, (a, b) => (a.within === undefined ? this.#isOneThing(a, b) : this.#isOneMember(a, b)))
    for (const inside of scope.inside.values()) this.#close(inside)
  }
  #judge(scope: Scope, isOne: (a: Entry, b: Entry) => boolean): void {
    for (const [name, entries] of scope.names) for (const [i, second] of entries.entries()) {
      const first = entries.slice(0, i).find((one) => !isOne(one, second))
      if (first === undefined) continue
      // The exported names of a namespace are looked at in its body and with those of its other bodies.
      if (!this.found.some((one) => one.second.node === second.node)) this.found.push({ file: this.#file, name: name.slice(name.indexOf(":") + 1), first, second })
      break
    }
  }

  #isOneThing(a: Entry, b: Entry): boolean {
    const pair = pairOf(a, b)
    // Not the names of a pattern that is caught: JavaScript has an error for them.
    if (ONE_VARIABLE.has(pair)) return ![a, b].some(({ role, node }) => role === "caught error" && node.parent.kind === SyntaxKind.BindingElement)
    if (pair === "import import") return false
    const means = this.#meansOf(b)
    if (!this.#meansOf(a).some((one) => means.includes(one))) return true
    // A class that `declare` says can be a function as well.
    if (pair === "class function") return (a.role === "class" ? a : b).isAmbient
    if (!ONE_THING.has(pair) || a.exported !== b.exported) return false
    // Of the overloads of a function one has a body, and `declare` stands at all or at none.
    if (pair === "function function") return !(a.hasBody && b.hasBody) && a.isAmbient === b.isAmbient
    // The body of a namespace runs where it stands: after what it adds to.
    return !(a.role === "namespace" && !a.isAmbient && this.#meansOf(a).includes("value") && (b.role === "function" || b.role === "class") && !b.isAmbient)
  }

  /** Overloads with one body, a getter with its setter, and a property that two bodies of one type declare alike. */
  #isOneMember(a: Entry, b: Entry): boolean {
    const pair = pairOf(a, b)
    if (pair === "getter setter") return true
    if (pair === "method method" || pair === "constructor constructor") return !(a.hasBody && b.hasBody)
    if (a.within === b.within) return false
    const [first, second] = [a.node.parent, b.node.parent]
    if (pair === "property property") return this.#isOneWay(first, second) && this.#isOneType(first, second)
    return (pair === "getter property" || pair === "property setter") && (this.#isOneWay(first, second) || !this.#hidesErrors) && this.#isOneType(first, second)
  }
  #isOneWay(a: Node, b: Node): boolean {
    const isOptional = (member: Node): boolean => viewOf(member).postfixToken?.kind === SyntaxKind.QuestionToken
    return isOptional(a) === isOptional(b) && hasModifier(a, SyntaxKind.ReadonlyKeyword) === hasModifier(b, SyntaxKind.ReadonlyKeyword)
  }
  /** Whether two declarations of one property write one type. The checker gives both that of the first, so the written ones are compared. Where that
   * does not show it, there is no error of TypeScript, or a comment hides it. */
  #isOneType(a: Node, b: Node): boolean {
    if (!this.#hidesErrors) return true
    // That of a setter is at its parameter.
    const [first, second] = [a, b].map((member) => viewOf(member).type ?? viewOf(viewOf(member).parameters?.[0] ?? member).type)
    if (first === undefined || second === undefined) return false
    const [one, other] = certain(() => this.#adapter.typesAt([first, second]))
    return one !== undefined && other !== undefined && this.#adapter.typeId(one) === this.#adapter.typeId(other)
  }
  get #hidesErrors(): boolean {
    return commentsOf(this.#file).suppressions.length > 0
  }

  /** What an import brings is asked only when its name is declared again. One of which nothing is known (none was found) brings both. */
  #meansOf(entry: Entry): readonly Meaning[] {
    if (entry.means !== undefined) return entry.means
    const symbol = certain(() => this.#adapter.symbolAt(entry.node))
    const facts = symbol === undefined ? undefined : certain(() => this.#adapter.symbolFacts(this.#adapter.canonicalSymbol(symbol)))
    const has = (...names: readonly Parameters<NonNullable<typeof facts>["has"]>[0][]): boolean => names.some((name) => facts?.has(name) === true)
    const isType = has("class", "enum", "enumMember", "interface", "typeAlias")
    const isValue = has("class", "enum", "enumMember", "variable", "function", "property", "valueModule")
    const means = [...(isType ? TYPE : []), ...(isValue ? VALUE : []), ...(has("module", "valueModule") ? NAMESPACE : [])]
    return means.length === 0 ? BOTH : means
  }

  /* ---------------- what declares ---------------- */

  #entry(node: Node, role: Role, declaration: Node, means: readonly Meaning[] | undefined, isAmbient: boolean, within?: Node, isInside = false): Entry {
    // In a namespace or a module that `declare` says, every name is exported.
    const exported = isInside ? "yes" : hasModifier(declaration, SyntaxKind.DefaultKeyword) ? "default" : hasModifier(declaration, SyntaxKind.ExportKeyword) ? "yes" : "no"
    const what = role === "var" ? "a `var`" : `${/^[aeiou]/.test(role) ? "an" : "a"} ${role}`
    return { node, role, what, means, hasBody: viewOf(declaration).body !== undefined, exported, isAmbient, within }
  }
  /** The names of a pattern, or the one name. */
  #bind(name: Node, role: Role, statement: Node, scope: Scope, isAmbient: boolean, isInside = false): void {
    if (name.kind === SyntaxKind.Identifier) {
      const entry = this.#entry(name, role, statement, VALUE, isAmbient, undefined, isInside)
      scope.add(textOf(name), entry)
      // A `var` in a block is one of the function, and it passes the names of each block on its way.
      if (role === "var") for (let at = scope.parent; at !== undefined; at = at.parent) at.add(textOf(name), entry)
      return
    }
    for (const element of viewOf(name).elements ?? []) {
      const inner = viewOf(element).name
      if (inner !== undefined) this.#bind(inner, role, statement, scope, isAmbient, isInside)
    }
  }
  #variables(list: Node, statement: Node, scope: Scope, isAmbient: boolean, isInside: boolean): void {
    const binding = bindingKind(list)
    const role: Role = binding === "var" ? "var" : binding === "let" ? "variable" : "constant"
    for (const declaration of viewOf(list).declarations ?? []) this.#bind(viewOf(declaration).name!, role, statement, scope, isAmbient, isInside)
    this.#visitAll(list, scope, isAmbient)
  }
  #typeParameters(node: Node, scope: Scope): void {
    for (const parameter of viewOf(node).typeParameters ?? []) {
      const name = viewOf(parameter).name!
      scope.add(textOf(name), this.#entry(name, "type parameter", parameter, TYPE, false))
    }
  }

  #visitAll(node: Node, scope: Scope, isAmbient: boolean): void {
    eachChild(node, (child) => this.#visit(child, scope, isAmbient))
  }
  /** What `node` declares goes to `scope`, or to one of its own. */
  #visit(node: Node, scope: Scope, isAround: boolean): void {
    const { name, body, block } = viewOf(node)
    const isAmbient = isAround || hasModifier(node, SyntaxKind.DeclareKeyword)
    const declare = (role: Role, means: readonly Meaning[] | undefined): void => {
      if (name?.kind === SyntaxKind.Identifier) scope.add(textOf(name), this.#entry(name, role, node, means, isAmbient, undefined, isAround))
    }
    const type = (): Scope => (name === undefined ? new Scope() : scope.of(`type ${textOf(name)}`))
    if (node.kind === SyntaxKind.FunctionDeclaration) declare("function", VALUE)
    if (isFunctionLike(node) || SIGNATURES.has(node.kind)) return this.#function(node, isAmbient)
    switch (node.kind) {
      case SyntaxKind.VariableStatement:
        return this.#variables(viewOf(node).declarationList!, node, scope, isAmbient, isAround)
      case SyntaxKind.VariableDeclarationList:
        return this.#variables(node, node, scope, isAmbient, isAround)
      case SyntaxKind.ClassDeclaration:
        declare("class", BOTH)
        return this.#members(node, type(), isAmbient)
      case SyntaxKind.InterfaceDeclaration:
        declare("interface", TYPE)
        return this.#members(node, type(), isAmbient)
      case SyntaxKind.ClassExpression:
      case SyntaxKind.TypeLiteral: {
        const members = new Scope()
        this.#members(node, members, isAmbient)
        return this.#close(members)
      }
      case SyntaxKind.TypeAliasDeclaration:
        declare("type", TYPE)
        return this.#generic(node, isAmbient)
      case SyntaxKind.EnumDeclaration:
        declare(hasModifier(node, SyntaxKind.ConstKeyword) ? "const enum" : "enum", BOTH)
        for (const member of viewOf(node).members ?? []) {
          const key = keyOf(viewOf(member).name!, true)
          if (key !== undefined) scope.of(`enum ${textOf(name!)}`).add(key, this.#entry(viewOf(member).name!, "enum member", member, VALUE, isAmbient, node))
        }
        return this.#visitAll(node, scope, isAmbient)
      case SyntaxKind.ModuleDeclaration:
        declare("namespace", hasValue(body) ? [...VALUE, ...NAMESPACE] : NAMESPACE)
        return this.#namespace(node, scope.of(`namespace ${textOf(name!)}`), isAmbient)
      case SyntaxKind.ImportClause:
      case SyntaxKind.NamespaceImport:
      case SyntaxKind.ImportSpecifier:
      case SyntaxKind.ImportEqualsDeclaration:
        declare("import", undefined)
        return this.#visitAll(node, scope, isAmbient)
      case SyntaxKind.Block:
      case SyntaxKind.CaseBlock:
      case SyntaxKind.ForStatement:
      case SyntaxKind.ForInStatement:
      case SyntaxKind.ForOfStatement: {
        const own = new Scope(scope)
        this.#visitAll(node, own, isAmbient)
        return this.#close(own)
      }
      case SyntaxKind.CatchClause: {
        // The caught error and the statements have one scope.
        const own = new Scope(scope)
        const caught = viewOf(node).variableDeclaration
        if (caught !== undefined) this.#bind(viewOf(caught).name!, "caught error", node, own, isAmbient)
        this.#visitAll(block!, own, isAmbient)
        return this.#close(own)
      }
      case SyntaxKind.ObjectLiteralExpression:
        this.#object(node)
        return this.#visitAll(node, scope, isAmbient)
      case SyntaxKind.LabeledStatement:
        this.#label(node)
        return this.#visitAll(node, scope, isAmbient)
      default:
        return this.#visitAll(node, scope, isAmbient)
    }
  }

  /** The parameters of a function and the statements of its body have one scope. */
  #function(node: Node, isAmbient: boolean): void {
    const { parameters, body } = viewOf(node)
    const scope = new Scope()
    this.#typeParameters(node, scope)
    for (const parameter of parameters ?? []) this.#bind(viewOf(parameter).name!, "parameter", parameter, scope, isAmbient)
    eachChild(node, (child) => (child === body && child.kind === SyntaxKind.Block ? this.#visitAll(child, scope, isAmbient) : this.#visit(child, scope, isAmbient)))
    this.#close(scope)
  }
  #generic(node: Node, isAmbient: boolean): void {
    const scope = new Scope()
    this.#typeParameters(node, scope)
    this.#visitAll(node, scope, isAmbient)
    this.#close(scope)
  }
  /** Of a namespace with several bodies the exported names are together, and the others are of their body. */
  #namespace(node: Node, exported: Scope, isAmbient: boolean): void {
    const { body } = viewOf(node)
    if (body === undefined) return
    if (body.kind === SyntaxKind.ModuleDeclaration) return this.#visit(body, exported, isAmbient)
    const own = new Scope()
    this.#visitAll(body, own, isAmbient)
    exported.take(own, (entry) => entry.exported !== "no")
    this.#close(own)
  }

  /** The members of a class, an interface or a type in braces. Those of a class and of the interfaces with its name are of one type. */
  #members(node: Node, members: Scope, isAmbient: boolean): void {
    const add = (name: Node, role: Role, member: Node): void => {
      const key = role === "constructor" ? "():constructor" : keyOf(name, true)
      if (key === undefined) return
      // A name with `#` is one of the class, static or not.
      const isStatic = hasModifier(member, SyntaxKind.StaticKeyword) && name.kind !== SyntaxKind.PrivateIdentifier
      members.add(isStatic ? `static${key}` : key, this.#entry(name, role, member, VALUE, isAmbient, node))
    }
    for (const member of viewOf(node).members ?? []) {
      const role = MEMBERS.get(member.kind)
      if (role !== undefined) add(viewOf(member).name ?? member, role, member)
      if (role !== "constructor") continue
      // `constructor(readonly x: number)` declares a property.
      for (const parameter of viewOf(member).parameters ?? []) if ((viewOf(parameter).modifiers ?? []).length > 0) add(viewOf(parameter).name!, "property", parameter)
    }
    this.#generic(node, isAmbient)
  }
  #object(node: Node): void {
    // `({ a: x, a: y } = o)` reads the key twice.
    if (isAssignmentTarget(node)) return
    const keys = new Scope()
    for (const property of viewOf(node).properties ?? []) {
      const { name } = viewOf(property)
      const key = name === undefined ? undefined : keyOf(name, false)
      if (key !== undefined) keys.add(key, this.#entry(name!, MEMBERS.get(property.kind) ?? "property", property, VALUE, false))
    }
    this.#judge(keys, (a, b) => pairOf(a, b) === "getter setter")
  }
  #label(node: Node): void {
    const second = viewOf(node).label!
    for (let at: Node | undefined = node.parent; at !== undefined && !isFunctionLike(at); at = at.parent) {
      const first = at.kind === SyntaxKind.LabeledStatement ? viewOf(at).label! : undefined
      if (first !== undefined && textOf(first) === textOf(second)) return void this.found.push({ file: this.#file, name: textOf(second), first: { node: first, what: "a label" }, second: { node: second, what: "a label" } })
    }
  }

  /* ---------------- what the file exports ---------------- */

  #exports(statement: Node, exports: Scope): void {
    const { name, declarationList, exportClause } = viewOf(statement)
    const add = (exported: string, at: Node, role: Role, means?: readonly Meaning[]): void => exports.add(`:${exported}`, this.#entry(at, role, statement, means, false))
    if (statement.kind === SyntaxKind.ExportAssignment) return add("default", statement, "export")
    if (statement.kind === SyntaxKind.ExportDeclaration) {
      if (exportClause?.kind === SyntaxKind.NamespaceExport) return add(textOf(viewOf(exportClause).name!), viewOf(exportClause).name!, "export", [...VALUE, ...NAMESPACE])
      for (const element of exportClause === undefined ? [] : viewOf(exportClause).elements ?? []) add(textOf(viewOf(element).name!), viewOf(element).name!, "export")
      return
    }
    if (!hasModifier(statement, SyntaxKind.ExportKeyword)) return
    if (hasModifier(statement, SyntaxKind.DefaultKeyword)) {
      // An interface has no value and stands beside the default that has one. The overloads of a function are one export with it.
      if (statement.kind === SyntaxKind.FunctionDeclaration) add("default", name ?? statement, "function", VALUE)
      else if (statement.kind !== SyntaxKind.InterfaceDeclaration) add("default", name ?? statement, "export", VALUE)
      return
    }
    const isType = statement.kind === SyntaxKind.InterfaceDeclaration || statement.kind === SyntaxKind.TypeAliasDeclaration
    const role: Role = declarationList !== undefined && bindingKind(declarationList) === "var" ? "var" : "constant"
    for (const one of declarationList === undefined ? [name] : (viewOf(declarationList).declarations ?? []).map((declaration) => viewOf(declaration).name)) {
      if (one?.kind === SyntaxKind.Identifier) add(textOf(one), one, role, isType ? TYPE : BOTH)
    }
  }
  /** Two `export *` that bring one name from two places: an ES module has none of them then, and TypeScript takes the first. */
  #stars(own: Scope): void {
    const stars: Node[] = []
    eachChild(this.#file, (statement) => {
      if (statement.kind === SyntaxKind.ExportDeclaration && viewOf(statement).exportClause === undefined) stars.push(statement)
    })
    if (stars.length < 2) return
    const brought = new Map<string, { readonly id: number; readonly star: Node }>()
    for (const star of stars) {
      const module = certain(() => this.#adapter.symbolAt(viewOf(star).moduleSpecifier!))
      const type = module === undefined ? undefined : certain(() => this.#adapter.typeOfSymbol(module))
      for (const property of type === undefined ? [] : certain(() => this.#adapter.properties(type))) {
        const name = this.#adapter.symbolName(property)
        if (name === "default" || own.names.has(`:${name}`)) continue
        const id = this.#adapter.symbolId(certain(() => this.#adapter.canonicalSymbol(property)))
        const known = brought.get(name)
        if (known === undefined) brought.set(name, { id, star })
        else if (known.id !== id) return void this.found.push({ file: this.#file, name, first: { node: known.star, what: "in an `export *`" }, second: { node: star, what: "in an `export *`" } })
      }
    }
  }
}

/** The names that a scope of `files` declares twice, the first pair of each name. */
export const declaredTwice = (files: ReadonlyArray<SourceFile>, adapter: CheckerAdapter): ReadonlyArray<DeclaredTwice> => files.flatMap((file) => new Search(file, adapter).run())
