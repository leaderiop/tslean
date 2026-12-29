import { pushAll } from "@ts-lean/tsir"
import { catalogueOwners, catalogueRows } from "@ts-lean/tsir/builtins"
import { CheckerPanicError, SyntaxKind, bindingKind } from "../tsapi.ts"
import type { Node, SourceFile } from "../tsapi.ts"
import { children, isAssignmentTarget, isDeclaredName, isFunctionLike, isWrapper, outermost, same, strip, textOf } from "./syntax-shape.ts"

/**
 * The places of a program that visibly call a value out of data (T-P6-498, EL-COMP-005 §2.1).
 *
 * This is a refusal and NEVER a reason for a claim. A program with reads under a key nobody knows is accepted under a stated condition: "None of
 * the keyed reads listed here gives the built-in Function, or no code calls it with a text." The condition carries the claim. This filter
 * catches the programs that visibly break it, and proves nothing about the others: a value stored under an unknown key and called by a name
 * passes it (`o[k] = d[c]; o.replace(text)`).
 *
 * What is called must be TRACED: the source shows a function there. No type is asked.
 */
export interface CallFacts {
  readonly declarationsAt: (name: Node) => readonly Node[]
  /** The names a key can be; `undefined`: any. A number and a symbol name none. */
  readonly stringKeys: (key: Node) => readonly string[] | undefined
  readonly isSymbolOfTheLibrary: (key: Node) => boolean
  readonly isGlobal: (name: Node) => boolean
  /** The installed package that declares what the name is an import of. */
  readonly packageOf: (name: Node) => string | undefined
  /** The packages that declare, in part too, the value that the name is an import of. */
  readonly packagesOf: (name: Node) => readonly string[]
  /** Every declaration of the member `name` of the value `owner` stands in the code of the project. */
  readonly isMemberOfProject: (owner: Node, name: string) => boolean
  /** Every declaration of the member `name` of the value `owner` stands in the TypeScript library. */
  readonly isMemberOfLibrary: (owner: Node, name: string) => boolean
  /** What a package declares the member `name` of the value `owner` to be (`package-types.ts`). */
  readonly memberOfPackage: (owner: Node, name: string) => "method" | "other" | undefined
  readonly isAny: (at: Node) => boolean
}

/** A place that is run, and what it is given; `undefined`: the source does not show that. */
interface Run {
  readonly called: Node
  readonly args: readonly Node[] | undefined
}

/** Methods of the library that the catalogue has no row for: of `Intl`, of a promise and of an iterator. */
const OTHER_METHODS = ["format", "formatToParts", "formatRange", "formatRangeToParts", "resolvedOptions", "select", "selectRange", "of", "compare", "segment", "supportedLocalesOf", "then", "catch", "finally", "next"]
/** Members that hold a value that the program gave: no methods. */
const DATA = ["cause", "errors", "lastIndex", "message", "name", "prototype", "raw", "stack", "constructor"]
const METHODS: ReadonlySet<string> = new Set([...catalogueOwners().flatMap(({ members }) => members), ...OTHER_METHODS].filter((name) => !DATA.includes(name)))
/** At which places a function of the library is given one that it calls; a package hands these on too (`node:timers`). */
const TAKES_A_CALLBACK: ReadonlyMap<string, readonly number[]> = new Map([["setTimeout", [0]], ["setInterval", [0]], ["setImmediate", [0]], ["queueMicrotask", [0]], ["Promise", [0]], ["FinalizationRegistry", [0]]])
/** The same with the members of the library. A member of a package is none of them (`Effect.map(effect, f)`). */
const CALLBACKS: ReadonlyMap<string, readonly number[]> = (() => {
  const at = new Map<string, readonly number[]>([
    ["then", [0, 1]], ["catch", [0]], ["finally", [0]], ["replace", [1]], ["replaceAll", [1]], ["stringify", [1]], ["parse", [1]], ["from", [1]], ["sort", [0]], ["toSorted", [0]], ["groupBy", [1]],
    ...TAKES_A_CALLBACK,
  ])
  for (const { ref, facts } of catalogueRows()) if (facts.callbacks.length > 0) at.set(ref.member, [...new Set([...(at.get(ref.member) ?? []), ...facts.callbacks.map(({ arg }) => arg)])])
  return at
})()
/** The library calls what stands under these names with a text, and no line shows it. What `yield*` or `toLocaleString` hands a text to is named where that text is given. */
const CALLED_BY_NAME = ["toJSON", "exec", "then", "prepareStackTrace"]
/** `bind` runs it later, with the text that it holds. */
const RUNS_ITS_RECEIVER: ReadonlySet<string> = new Set(["call", "apply", "bind"])
const RUNS_ITS_FIRST: ReadonlySet<string> = new Set(["apply", "construct"])
const DEFINES: ReadonlySet<string> = new Set(["defineProperty", "set", "__defineGetter__", "__defineSetter__"])
/** Objects of the library that are no function, so no key reads Function out of them. */
const PLAIN_LIBRARY: ReadonlySet<string> = new Set(["Math", "JSON"])

/** Members through which a value that no key hides leads to Function. */
const LEADS_ON: ReadonlySet<string> = new Set(["constructor", "__proto__"])
/** A text that names one of them, as a step of a path too: a package that gets it can read Function. */
const ASKS_FOR_FUNCTION = /(?:^|[^\w$])(?:constructor|__proto__)(?:$|[^\w$])/
/** The text of a file that can hold such a name: written out, or with an escape in it. */
const MAY_ASK = /["'`][^\n]*(?:constructor|__proto__)|\\[ux]/
/** Texts of these characters alone are no program that writes: no call, no assignment, no second word. `--` is one. */
const A_NAME = /^(?!.*--)[A-Za-z0-9_./:@-]*$/
/** Names in an object in place that say which text it becomes. */
const SAYS_ITS_TEXT: ReadonlySet<string> = new Set(["toString", "valueOf", "__proto__"])
/** Forms that give a number, a truth value, `undefined`, `null` or the name of a type, whatever they stand on. */
const NO_TEXT: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.NumericLiteral, SyntaxKind.BigIntLiteral, SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword, SyntaxKind.NullKeyword, SyntaxKind.PrefixUnaryExpression, SyntaxKind.PostfixUnaryExpression,
  SyntaxKind.TypeOfExpression, SyntaxKind.VoidExpression, SyntaxKind.DeleteExpression,
])
/** Operators that give a number or a truth value of any two values. `+` can join texts. */
const GIVES_A_NUMBER: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.MinusToken, SyntaxKind.AsteriskToken, SyntaxKind.AsteriskAsteriskToken, SyntaxKind.SlashToken, SyntaxKind.PercentToken, SyntaxKind.AmpersandToken, SyntaxKind.BarToken, SyntaxKind.CaretToken,
  SyntaxKind.LessThanLessThanToken, SyntaxKind.GreaterThanGreaterThanToken, SyntaxKind.GreaterThanGreaterThanGreaterThanToken, SyntaxKind.LessThanToken, SyntaxKind.LessThanEqualsToken, SyntaxKind.GreaterThanToken, SyntaxKind.GreaterThanEqualsToken,
  SyntaxKind.EqualsEqualsToken, SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken, SyntaxKind.InKeyword, SyntaxKind.InstanceOfKeyword,
])
const CHOOSES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.BarBarToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.QuestionQuestionToken])

interface Named { readonly name?: Node; readonly propertyName?: Node; readonly initializer?: Node; readonly dotDotDotToken?: Node }
interface CallView { readonly expression?: Node; readonly tag?: Node; readonly arguments?: readonly Node[] }

export class VisibleCalls {
  private readonly files: readonly SourceFile[]
  private readonly facts: CallFacts
  /** What the program puts under a name; `undefined` is a value that the source does not show there. */
  private readonly put = new Map<string, (Node | undefined)[]>()
  private readonly texts = new Map<string, Node[]>()
  private readonly nodes: Node[] = []
  private readonly verdicts = new Map<Node, boolean>()
  private readonly made = new Map<Node, boolean>()
  private readonly plain = new Map<Node, boolean>()
  /** The packages that the program imports a value from. */
  readonly packages = new Set<string>()

  constructor(files: readonly SourceFile[], facts: CallFacts) {
    this.files = files
    this.facts = facts
  }

  /** The places that call a value which the source does not show to be a function of the program or the library. */
  find(): readonly Node[] {
    const found = new Set<Node>()
    // Where the checker has no answer for a name, the source does not show what is called (T-CHK-13).
    const isShown = (shows: () => boolean): boolean => {
      try {
        return shows()
      } catch (error) {
        if (!(error instanceof CheckerPanicError)) throw error
        return false
      }
    }
    const queue: Node[] = [...this.files]
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      const at = node
      this.nodes.push(at)
      if (!isShown(() => (this.index(at), true))) found.add(at)
      pushAll(queue, [...children(at)].reverse())
    }
    for (const name of CALLED_BY_NAME) {
      for (const value of this.put.get(name) ?? []) if (value === undefined || !isShown(() => this.traced(value))) found.add(value ?? this.texts.get(name)?.[0] ?? this.files[0]!)
    }
    for (const node of this.nodes) if (!isShown(() => this.runs(node).every((run) => this.traced(run.called) || this.takesNoText(run)))) found.add(node)
    return [...found]
  }

  // --- what the program puts under a name ----------------------------------

  private index(node: Node): void {
    const text = textOf(node)
    if (text !== undefined && (node.kind === SyntaxKind.Identifier || node.kind === SyntaxKind.StringLiteral || node.kind === SyntaxKind.NoSubstitutionTemplateLiteral)) this.texts.set(text, [...(this.texts.get(text) ?? []), node])
    const view = node as unknown as Named & CallView
    switch (node.kind) {
      case SyntaxKind.ImportClause:
      case SyntaxKind.NamespaceImport:
      case SyntaxKind.ImportSpecifier:
        if (view.name !== undefined) for (const from of this.facts.packagesOf(view.name)) this.packages.add(from)
        return
      case SyntaxKind.PropertyAssignment:
      case SyntaxKind.PropertyDeclaration:
        // Of a pattern the value is a target.
        if (isAssignmentTarget(node.parent!)) return
        if (view.initializer !== undefined) this.puts(this.namesOf(view.name), view.initializer)
        return
      case SyntaxKind.ShorthandPropertyAssignment:
        if (!isAssignmentTarget(node.parent!)) this.puts(this.namesOf(view.name), view.name)
        return
      case SyntaxKind.GetAccessor:
        this.puts(this.namesOf(view.name), undefined)
        return
      case SyntaxKind.Parameter:
        // `constructor(public run: F)`.
        if (((node as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []).some((m) => m.kind !== SyntaxKind.Decorator)) this.puts(this.namesOf(view.name), view.name)
        return
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression:
        if (isAssignmentTarget(node)) this.puts(this.namesRead(node), storedBy(node))
        return
      case SyntaxKind.CallExpression: {
        const member = memberOf(strip(view.expression!))
        if (member === undefined || !DEFINES.has(member)) return
        for (const key of view.arguments ?? []) this.puts([textIn(key)].flatMap((name) => name ?? []), undefined)
        return
      }
      default:
    }
  }

  private puts(names: readonly string[] | undefined, value: Node | undefined): void {
    // Under a key nobody knows: the known gap, which the condition carries.
    for (const name of names ?? []) this.put.set(name, [...(this.put.get(name) ?? []), value])
  }

  private namesOf(name: Node | undefined): readonly string[] | undefined {
    if (name === undefined) return undefined
    return name.kind === SyntaxKind.ComputedPropertyName ? this.facts.stringKeys((name as unknown as { readonly expression: Node }).expression) : [textOf(name) ?? ""]
  }

  /** The names of the member that `access` reads; none for a number or a symbol. */
  private namesRead(access: Node): readonly string[] | undefined {
    const view = access as unknown as { readonly name?: Node; readonly argumentExpression?: Node }
    return view.argumentExpression === undefined ? [textOf(view.name) ?? ""] : this.facts.stringKeys(view.argumentExpression)
  }

  // --- what a node runs ----------------------------------------------------

  private runs(node: Node): readonly Run[] {
    const unknown = (called: Node): Run => ({ called, args: undefined })
    const view = node as unknown as CallView & Named
    switch (node.kind) {
      case SyntaxKind.Decorator:
        return [unknown(view.expression!)]
      case SyntaxKind.HeritageClause: {
        const clause = node as unknown as { readonly token: SyntaxKind; readonly types: readonly { readonly expression: Node }[] }
        return clause.token === SyntaxKind.ExtendsKeyword && node.parent?.kind !== SyntaxKind.InterfaceDeclaration ? clause.types.map(({ expression }) => ({ called: expression, args: [] })) : []
      }
      case SyntaxKind.PropertyAssignment:
      case SyntaxKind.PropertyDeclaration: {
        const key = view.name?.kind === SyntaxKind.ComputedPropertyName ? (view.name as unknown as { readonly expression: Node }).expression : undefined
        return key !== undefined && view.initializer !== undefined && !isAssignmentTarget(node.parent!) && this.facts.isSymbolOfTheLibrary(strip(key)) ? [unknown(view.initializer)] : []
      }
      case SyntaxKind.ElementAccessExpression: {
        const stored = isAssignmentTarget(node) && this.facts.isSymbolOfTheLibrary(strip((node as unknown as { readonly argumentExpression: Node }).argumentExpression)) ? storedBy(node) ?? node : undefined
        return stored === undefined ? [] : [unknown(stored)]
      }
      case SyntaxKind.TaggedTemplateExpression:
        return [unknown(view.tag!)]
      case SyntaxKind.CallExpression:
      case SyntaxKind.NewExpression: {
        const callee = strip(view.expression!)
        const args = view.arguments ?? []
        if (callee.kind === SyntaxKind.ImportKeyword) return []
        if (callee.kind === SyntaxKind.SuperKeyword) return baseOf(classAround(node)).map((called) => ({ called, args }))
        const member = memberOf(callee)
        const ofPackage = this.nameOfPackage(callee) || this.madeByPackage(callee)
        if (this.asksForFunction(node)) return [unknown(node)]
        // `find(f)` of the program itself is no member of the library.
        const library = member ?? (callee.kind === SyntaxKind.Identifier && this.facts.isGlobal(callee) ? textOf(callee) : undefined)
        // What a package does with a function that it is given is EL-COMP-007 §9's to say. A list or a promise that it made is the library's.
        const byPackage = ofPackage && (member === undefined || this.facts.memberOfPackage(ownerOf(callee), member) !== undefined)
        const given = ((byPackage ? TAKES_A_CALLBACK : CALLBACKS).get(library ?? "") ?? []).flatMap((at) => (args[at] === undefined ? [] : [args[at]]))
        const owner = member === undefined ? undefined : ownerOf(callee)
        // `Reflect.apply(f, …)`, `globalThis.Reflect.apply(f, …)`.
        const ofReflect = owner !== undefined && (textOf(owner) ?? memberOf(owner)) === "Reflect"
        const first = ofReflect && RUNS_ITS_FIRST.has(member!) && args[0] !== undefined ? [args[0]] : []
        // `f.call(…)` runs `f`, and an object can have a `call` of its own.
        const receiver = owner !== undefined && RUNS_ITS_RECEIVER.has(member!) ? [{ called: owner, args }] : []
        return [{ called: callee, args }, ...receiver, ...[...first, ...given].map(unknown)]
      }
      default:
        return []
    }
  }

  // --- a package that is asked for Function --------------------------------

  /** The calls of the program that give a package the name of Function, as it stands in the source: `get(C, "constructor")`, also as a step of a
   * path, in a list or an object, or in a `const` (T-P6-521). What the package gives back there makes code out of a text. */
  askingForFunction(): readonly Node[] {
    const found: Node[] = []
    const queue: Node[] = this.files.filter((file) => MAY_ASK.test((file as unknown as { readonly text?: string }).text ?? ""))
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      if (this.asksForFunction(node)) found.push(node)
      pushAll(queue, [...children(node)].reverse())
    }
    return found
  }

  private asksForFunction(node: Node): boolean {
    if (node.kind !== SyntaxKind.CallExpression && node.kind !== SyntaxKind.NewExpression) return false
    const { expression, arguments: args } = node as unknown as CallView
    return (args ?? []).some((arg) => this.showsTheName(arg)) && this.comesFromPackage(expression!)
  }

  private showsTheName(value: Node): boolean {
    const seen = new Set<Node>()
    const queue = [value]
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      const at = strip(node)
      if (seen.has(at)) continue
      seen.add(at)
      const isPart = at.kind === SyntaxKind.TemplateHead || at.kind === SyntaxKind.TemplateMiddle || at.kind === SyntaxKind.TemplateTail
      if (ASKS_FOR_FUNCTION.test((isPart ? textOf(at) : textIn(at)) ?? "")) return true
      const view = at as unknown as Named & { readonly expression?: Node; readonly whenTrue: Node; readonly whenFalse: Node }
      if (at.kind === SyntaxKind.ArrayLiteralExpression || at.kind === SyntaxKind.ObjectLiteralExpression) queue.push(...children(at))
      else if (at.kind === SyntaxKind.PropertyAssignment) queue.push(view.initializer!)
      else if (at.kind === SyntaxKind.ShorthandPropertyAssignment) queue.push(view.name!)
      else if (at.kind === SyntaxKind.SpreadElement || at.kind === SyntaxKind.SpreadAssignment) queue.push(view.expression!)
      else if (at.kind === SyntaxKind.ConditionalExpression) queue.push(view.whenTrue, view.whenFalse)
      else if (at.kind === SyntaxKind.TemplateExpression || at.kind === SyntaxKind.TemplateSpan || at.kind === SyntaxKind.BinaryExpression) queue.push(...children(at))
      else if (at.kind === SyntaxKind.Identifier) for (const declaration of this.facts.declarationsAt(at)) {
        const { initializer } = declaration as unknown as Named
        if (declaration.kind === SyntaxKind.VariableDeclaration && initializer !== undefined) queue.push(initializer)
      }
    }
    return false
  }

  /** The value is one that a package gives, by any number of steps: a member of it, what a call of it gives, a name for one. */
  private comesFromPackage(value: Node): boolean {
    const seen = new Set<Node>()
    const queue = [value]
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      const at = strip(node)
      if (seen.has(at)) continue
      seen.add(at)
      const view = at as unknown as CallView
      switch (at.kind) {
        case SyntaxKind.PropertyAccessExpression:
        case SyntaxKind.ElementAccessExpression:
        case SyntaxKind.CallExpression:
        case SyntaxKind.NewExpression:
        case SyntaxKind.AwaitExpression:
          // `import("pkg")`: of a file of the project too, where it hands on what a package gave it.
          if (view.expression!.kind === SyntaxKind.ImportKeyword) return true
          queue.push(view.expression!)
          break
        case SyntaxKind.TaggedTemplateExpression:
          queue.push(view.tag!)
          break
        case SyntaxKind.Identifier:
          if (this.facts.packageOf(at) !== undefined) return true
          for (let of of this.facts.declarationsAt(at)) {
            // `const { get } = pkg`.
            while (of.kind === SyntaxKind.BindingElement) of = of.parent!.parent!
            const { initializer } = of as unknown as Named
            if (of.kind === SyntaxKind.VariableDeclaration && initializer !== undefined) queue.push(initializer)
          }
          break
        default:
      }
    }
    return false
  }

  // --- values of a package -------------------------------------------------

  /** `e.pipe(f)`: a method that a package declares, of a value that it made, is code of the package as `Effect.map` is. A property
   * (`r.value(text)`) holds a value, and a method that is taken off its object, or read under a key, is not followed. */
  private callsMethodOfPackage(called: Node): boolean {
    const at = strip(called)
    if (at.kind !== SyntaxKind.PropertyAccessExpression || outermost(called).parent?.kind !== SyntaxKind.CallExpression) return false
    return this.facts.memberOfPackage(ownerOf(at), memberOf(at)!) === "method"
  }

  /** What is called comes out of a package, and nothing that it is given can become the text of a program. A package can hand Function out
   * (`_.get(C, "constructor")`), so such a value is never shown; but what it makes of a number or of an object in place is no code that anybody wrote. */
  private takesNoText({ called, args }: Run): boolean {
    return args !== undefined && this.madeByPackage(called) && (args.every((arg) => this.isNoText(arg, true)) || this.callsMethodOfPackage(called))
  }

  /** A package made the value, or keeps it and gives it back: the result of a call, a member of one, what `yield*` gives, a parameter of a
   * function that it is given, a class that extends such a value. */
  private madeByPackage(value: Node): boolean {
    const at = strip(value)
    const known = this.made.get(at)
    if (known !== undefined) return known
    this.made.set(at, false)
    const verdict = this.isMadeByPackage(at) && !this.facts.isAny(at)
    this.made.set(at, verdict)
    return verdict
  }

  private isMadeByPackage(at: Node): boolean {
    const view = at as unknown as CallView & Named
    switch (at.kind) {
      case SyntaxKind.PropertyAccessExpression: {
        const name = textOf(view.name) ?? ""
        return !LEADS_ON.has(name) && this.madeByPackage(view.expression!) && (this.put.get(name) ?? []).every((stored) => stored !== undefined && this.traced(stored))
      }
      case SyntaxKind.CallExpression:
      case SyntaxKind.NewExpression: {
        const callee = strip(view.expression!)
        return this.madeByPackage(callee) || this.nameOfPackage(callee)
      }
      case SyntaxKind.YieldExpression:
        return isGivenByYield(at)
      case SyntaxKind.Identifier: {
        const declarations = this.facts.declarationsAt(at)
        return declarations.length > 0 && declarations.every((declaration) => this.declaresValueOfPackage(declaration))
      }
      default:
        return false
    }
  }

  /** `Effect.map`: the import itself, or a member of it, not what a call gives. */
  private nameOfPackage(callee: Node): boolean {
    let from = callee
    while (from.kind === SyntaxKind.PropertyAccessExpression) from = ownerOf(from)
    return from.kind === SyntaxKind.Identifier && this.facts.packageOf(from) !== undefined && !this.facts.isAny(callee)
  }

  private declaresValueOfPackage(declaration: Node): boolean {
    const { initializer } = declaration as unknown as Named
    if (declaration.kind === SyntaxKind.VariableDeclaration) return initializer !== undefined && declaration.parent?.kind === SyntaxKind.VariableDeclarationList && bindingKind(declaration.parent) === "const" && this.madeByPackage(initializer)
    if (declaration.kind === SyntaxKind.ClassDeclaration) return baseOf(declaration).some((base) => this.madeByPackage(base))
    if (declaration.kind !== SyntaxKind.Parameter) return false
    // Of a function in place that a call of the package is given.
    const taken = outermost(declaration.parent!)
    const call = taken.parent as unknown as (Node & CallView) | undefined
    return call?.kind === SyntaxKind.CallExpression && (call.arguments ?? []).some((arg) => same(arg, taken)) && (this.nameOfPackage(strip(call.expression!)) || this.madeByPackage(call.expression!))
  }

  /** The source shows that it is no text that can be a program, and that it makes none of itself. No type is asked: one can say `number` of a
   * text. In place an object is "[object Object]" and a function its source; by a name, either can have been given another text since. */
  private isNoText(arg: Node, inPlace: boolean): boolean {
    const at = strip(arg)
    const text = textIn(at)
    if (text !== undefined) return A_NAME.test(text)
    const view = at as unknown as { readonly whenTrue: Node; readonly whenFalse: Node; readonly left: Node; readonly right: Node; readonly operatorToken: Node; readonly properties: readonly (Node & Named)[] }
    switch (at.kind) {
      case SyntaxKind.ArrowFunction:
      case SyntaxKind.FunctionExpression:
        return inPlace
      case SyntaxKind.ObjectLiteralExpression:
        return inPlace && view.properties.every(({ kind, name }) => kind !== SyntaxKind.SpreadAssignment && name !== undefined && name.kind !== SyntaxKind.ComputedPropertyName && !SAYS_ITS_TEXT.has(textOf(name) ?? ""))
      case SyntaxKind.ConditionalExpression:
        return this.isNoText(view.whenTrue, inPlace) && this.isNoText(view.whenFalse, inPlace)
      case SyntaxKind.BinaryExpression:
        return CHOOSES.has(view.operatorToken.kind) ? this.isNoText(view.left, inPlace) && this.isNoText(view.right, inPlace) : GIVES_A_NUMBER.has(view.operatorToken.kind)
      case SyntaxKind.Identifier:
        if (this.facts.isGlobal(at)) return textOf(at) === "undefined"
        return this.isConstOfNoText(at)
      default:
        return NO_TEXT.has(at.kind)
    }
  }

  /** A `const` of the program that holds a number, a name or the like. */
  private isConstOfNoText(name: Node): boolean {
    const known = this.plain.get(name)
    if (known !== undefined) return known
    // `const n: number = n || 1`.
    this.plain.set(name, false)
    const declarations = this.facts.declarationsAt(name)
    const verdict = declarations.length > 0 && declarations.every((declaration) => {
      const { initializer } = declaration as unknown as Named
      return declaration.kind === SyntaxKind.VariableDeclaration && initializer !== undefined && declaration.parent?.kind === SyntaxKind.VariableDeclarationList && bindingKind(declaration.parent) === "const" && this.isNoText(initializer, false)
    })
    this.plain.set(name, verdict)
    return verdict
  }

  // --- traced --------------------------------------------------------------

  /** The source shows each value that `expression` can give, and none of them comes out of data. */
  private traced(expression: Node): boolean {
    const at = strip(expression)
    const known = this.verdicts.get(at)
    if (known !== undefined) return known
    // A value that is given to itself (`f(g)` in `f`) adds nothing.
    this.verdicts.set(at, true)
    const verdict = this.trace(at)
    this.verdicts.set(at, verdict)
    return verdict
  }

  private trace(at: Node): boolean {
    if (isFunctionLike(at)) return true
    const view = at as unknown as { readonly whenTrue: Node; readonly whenFalse: Node; readonly left: Node; readonly right: Node; readonly operatorToken: Node; readonly expression: Node }
    switch (at.kind) {
      case SyntaxKind.ClassExpression:
        return baseOf(at).every((base) => this.traced(base))
      // A call of one of these throws.
      case SyntaxKind.StringLiteral:
      case SyntaxKind.NoSubstitutionTemplateLiteral:
      case SyntaxKind.TemplateExpression:
      case SyntaxKind.NumericLiteral:
      case SyntaxKind.RegularExpressionLiteral:
      case SyntaxKind.ObjectLiteralExpression:
      case SyntaxKind.ArrayLiteralExpression:
      case SyntaxKind.NullKeyword:
      case SyntaxKind.TrueKeyword:
      case SyntaxKind.FalseKeyword:
      case SyntaxKind.PrefixUnaryExpression:
        return true
      case SyntaxKind.ConditionalExpression:
        return this.traced(view.whenTrue) && this.traced(view.whenFalse)
      case SyntaxKind.BinaryExpression: {
        const op = view.operatorToken.kind
        if (op === SyntaxKind.CommaToken || op === SyntaxKind.EqualsToken) return this.traced(view.right)
        return (op === SyntaxKind.BarBarToken || op === SyntaxKind.AmpersandAmpersandToken || op === SyntaxKind.QuestionQuestionToken) && this.traced(view.left) && this.traced(view.right)
      }
      case SyntaxKind.CallExpression: {
        const callee = strip(view.expression)
        return memberOf(callee) === "bind" && this.isLibraryBind(ownerOf(callee)) && this.traced(ownerOf(callee))
      }
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression: {
        const names = this.namesRead(at)
        if (names === undefined) return this.isPlainLibrary(strip(view.expression))
        return names.length > 0 && names.every((name) => this.memberTraced(name, view.expression))
      }
      case SyntaxKind.Identifier:
        return this.nameTraced(at)
      default:
        return false
    }
  }

  /** The `bind` of `owner` is the one of every function: an object, a file or a package can have one of its own, which gives what it likes. */
  private isLibraryBind(owner: Node): boolean {
    return !this.put.has("bind") && !this.isMethodName("bind") && this.facts.isMemberOfLibrary(owner, "bind")
  }

  /** `Math[k]`, where the program only reads members of `Math`. */
  private isPlainLibrary(owner: Node): boolean {
    const name = textOf(owner) ?? ""
    if (owner.kind !== SyntaxKind.Identifier || !PLAIN_LIBRARY.has(name) || !this.facts.isGlobal(owner)) return false
    return (this.texts.get(name) ?? []).every((use) => {
      const access = outermost(use).parent
      return (access?.kind === SyntaxKind.PropertyAccessExpression || access?.kind === SyntaxKind.ElementAccessExpression) && !isAssignmentTarget(access)
    })
  }

  /** The member `name` of `owner`: all that the program puts under that name is traced, and the name is that of a method, of the library or
   * of the program, or `owner` is the library or a package, or it is what a caller or `yield*` gives and the project declares the member. */
  private memberTraced(name: string, owner: Node | undefined): boolean {
    const values = this.put.get(name) ?? []
    if (!values.every((value) => value !== undefined && this.traced(value))) return false
    return METHODS.has(name) || values.some((value) => this.isFunction(value!)) || this.isMethodName(name)
      || (owner !== undefined && (this.isNoData(strip(owner)) || (this.isGiven(strip(owner)) && this.isDeclared(owner, name))))
  }

  /** A function in place, or one by its name. */
  private isFunction(value: Node): boolean {
    const at = strip(value)
    return isFunctionLike(at) || at.kind === SyntaxKind.ClassExpression || (at.kind === SyntaxKind.Identifier && this.facts.declarationsAt(at).some(({ kind }) => kind === SyntaxKind.FunctionDeclaration || kind === SyntaxKind.ClassDeclaration))
  }

  /** The program declares a method of this name. */
  private isMethodName(name: string): boolean {
    return (this.texts.get(name) ?? []).some((at) => at.parent?.kind === SyntaxKind.MethodDeclaration && same((at.parent as unknown as Named).name, at))
  }

  private isDeclared(owner: Node, name: string): boolean {
    return !LEADS_ON.has(name) && this.facts.isMemberOfProject(owner, name)
  }

  /** What a caller gives, a parameter, or what `yield*` does, or a member of one. A package can be who gives it, so it can hold a function of its own. */
  private isGiven(owner: Node): boolean {
    if (owner.kind === SyntaxKind.PropertyAccessExpression) return this.isGiven(strip((owner as unknown as { readonly expression: Node }).expression))
    return owner.kind === SyntaxKind.Identifier && this.facts.declarationsAt(owner).every((declaration) => declaration.kind === SyntaxKind.Parameter
      || (declaration.kind === SyntaxKind.VariableDeclaration && bindingKind(declaration.parent!) === "const" && isGivenByYield((declaration as unknown as Named).initializer)))
  }

  /** The library, a file or a namespace. */
  private isNoData(owner: Node): boolean {
    if (owner.kind === SyntaxKind.PropertyAccessExpression) return this.isNoData(strip((owner as unknown as { readonly expression: Node }).expression))
    if (owner.kind !== SyntaxKind.Identifier) return false
    if (this.facts.isGlobal(owner)) return true
    return this.facts.declarationsAt(owner).every((declaration) => declaration.kind === SyntaxKind.SourceFile || declaration.kind === SyntaxKind.ModuleDeclaration)
  }

  private nameTraced(name: Node): boolean {
    if (this.facts.isGlobal(name)) return true
    const declarations = this.facts.declarationsAt(name)
    return declarations.length > 0 && declarations.every((declaration) => this.declarationTraced(declaration))
  }

  private declarationTraced(declaration: Node): boolean {
    const { name, initializer, dotDotDotToken } = declaration as unknown as Named
    switch (declaration.kind) {
      // Of a package too: what its function does with a text is EL-COMP-007 §9's to say.
      case SyntaxKind.FunctionDeclaration:
      case SyntaxKind.FunctionExpression:
        return true
      case SyntaxKind.ClassDeclaration:
      case SyntaxKind.ClassExpression:
        // `new E(text)` runs what `E` extends.
        return baseOf(declaration).every((base) => this.traced(base))
      case SyntaxKind.VariableDeclaration: {
        const list = declaration.parent!
        if (list.kind !== SyntaxKind.VariableDeclarationList || list.parent?.kind !== SyntaxKind.VariableStatement && list.parent?.kind !== SyntaxKind.ForStatement) return false
        return (initializer === undefined || this.traced(initializer)) && (bindingKind(list) === "const" || this.givenLaterTraced(name!, declaration))
      }
      case SyntaxKind.BindingElement: {
        const pattern = declaration.parent!
        if (pattern.kind !== SyntaxKind.ObjectBindingPattern || dotDotDotToken !== undefined || name?.kind !== SyntaxKind.Identifier) return false
        const names = this.namesOf((declaration as unknown as Named).propertyName ?? name)
        const holder = pattern.parent!
        const from = holder.kind === SyntaxKind.Parameter ? (holder as unknown as Named).name : (holder as unknown as Named).initializer
        const given = holder.kind === SyntaxKind.Parameter
        return names !== undefined && names.length > 0 && names.every((member) => given ? this.isDeclared(pattern, member) && (this.put.get(member) ?? []).every((value) => value !== undefined && this.traced(value)) : this.memberTraced(member, from))
          && (initializer === undefined || this.traced(initializer)) && this.givenLaterTraced(name, declaration)
      }
      case SyntaxKind.Parameter:
        return dotDotDotToken === undefined && name?.kind === SyntaxKind.Identifier && (initializer === undefined || this.traced(initializer)) && this.givenLaterTraced(name, declaration) && this.argumentsTraced(declaration)
      default:
        return false
    }
  }

  /** What assignments give the variable, a pattern too. */
  private givenLaterTraced(name: Node, declaration: Node): boolean {
    return (this.texts.get(textOf(name) ?? "") ?? []).every((use) => {
      const shorthand = use.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? use.parent : undefined
      if (!isAssignmentTarget(shorthand?.parent ?? use) || !this.facts.declarationsAt(use).some((d) => same(d, declaration))) return true
      if (shorthand === undefined) {
        const value = storedBy(use)
        return value !== undefined && this.traced(value)
      }
      const fallback = (shorthand as unknown as { readonly objectAssignmentInitializer?: Node }).objectAssignmentInitializer
      return this.memberTraced(textOf(use) ?? "", storedBy(shorthand.parent!)) && (fallback === undefined || this.traced(fallback))
    })
  }

  /** What the program gives the parameter in each call of its function. A caller outside is `a:function-input`'s to name. */
  private argumentsTraced(parameter: Node): boolean {
    const owner = parameter.parent!
    const at = (owner as unknown as { readonly parameters: readonly Node[] }).parameters.findIndex((p) => same(p, parameter))
    const holder = outermost(owner).parent
    const isMethod = owner.kind === SyntaxKind.MethodDeclaration || holder?.kind === SyntaxKind.PropertyAssignment || holder?.kind === SyntaxKind.PropertyDeclaration
    if (owner.kind === SyntaxKind.Constructor) return this.constructionsTraced(owner.parent!, at)
    const declaration = owner.kind === SyntaxKind.FunctionDeclaration || owner.kind === SyntaxKind.MethodDeclaration ? owner : isMethod || holder?.kind === SyntaxKind.VariableDeclaration ? holder : undefined
    // A function in place: whoever gets it gives it what it holds. The one called in place shows its arguments.
    if (declaration === undefined) return holder !== undefined && this.argumentTraced(owner, at)
    return this.usesTraced(declaration, (use) => this.argumentTraced(use, at), isMethod)
  }

  private constructionsTraced(owner: Node, at: number): boolean {
    return this.usesTraced(owner, (use) => {
      const parent = outermost(use).parent
      // Nobody writes the arguments of a class that extends it but `super(…)`, which is no use of the name.
      return parent?.kind === SyntaxKind.NewExpression && this.argumentTraced(use, at)
    }, false)
  }

  private usesTraced(declaration: Node, traces: (use: Node) => boolean, byName: boolean): boolean {
    const name = (declaration as unknown as Named).name
    if (name === undefined) return false
    const uses = this.texts.get(textOf(name) ?? "") ?? []
    return uses.every((use) => {
      if (same(use, name)) return true
      const parent = use.parent
      if (parent?.kind === SyntaxKind.ImportSpecifier || parent?.kind === SyntaxKind.ExportSpecifier) return (parent as unknown as Named).propertyName === undefined
      const access = parent?.kind === SyntaxKind.PropertyAccessExpression && same((parent as unknown as Named).name, use) ? parent : undefined
      // A method by its name, whatever object it is called on.
      if (byName) return access === undefined ? isDeclaredName(use) || parent?.kind !== SyntaxKind.ElementAccessExpression : traces(access)
      if (access === undefined && isDeclaredName(use)) return true
      return !this.facts.declarationsAt(use).some((d) => same(d, declaration)) || traces(access ?? use)
    })
  }

  /** `use` is called at once, and its argument at `index` is traced. */
  private argumentTraced(use: Node, index: number): boolean {
    const callee = outermost(use)
    const call = callee.parent as unknown as (Node & CallView) | undefined
    if (call === undefined || (call.kind !== SyntaxKind.CallExpression && call.kind !== SyntaxKind.NewExpression) || !same(call.expression, callee)) return false
    const args = call.arguments ?? []
    if (args.slice(0, index + 1).some((arg) => arg.kind === SyntaxKind.SpreadElement)) return false
    return args[index] === undefined || this.traced(args[index])
  }
}

/** The value that a plain assignment stores into `target`; `undefined`: a pattern or a loop does, whose `=` gives only the default. */
function storedBy(target: Node): Node | undefined {
  let at = target
  while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
  const store = at.parent as unknown as Node & { readonly left?: Node; readonly right?: Node }
  return store.kind === SyntaxKind.BinaryExpression && same(store.left, at) && !isAssignmentTarget(store) ? store.right : undefined
}

/** `yield* e`: a value of whoever runs the generator. */
const isGivenByYield = (value: Node | undefined): boolean => value !== undefined && strip(value).kind === SyntaxKind.YieldExpression && (strip(value) as unknown as { readonly asteriskToken?: Node }).asteriskToken !== undefined
/** The value of a text written in place. */
const textIn = (at: Node): string | undefined => {
  const text = strip(at)
  return text.kind === SyntaxKind.StringLiteral || text.kind === SyntaxKind.NoSubstitutionTemplateLiteral ? textOf(text) : undefined
}
const classAround = (at: Node): Node | undefined => {
  let around = at.parent
  while (around !== undefined && around.kind !== SyntaxKind.ClassDeclaration && around.kind !== SyntaxKind.ClassExpression) around = around.parent
  return around
}
/** What the class extends. */
const baseOf = (of: Node | undefined): readonly Node[] =>
  ((of as unknown as { readonly heritageClauses?: readonly { readonly token: SyntaxKind; readonly types: readonly { readonly expression: Node }[] }[] } | undefined)?.heritageClauses ?? [])
    .flatMap(({ token, types }) => (token === SyntaxKind.ExtendsKeyword ? types.map(({ expression }) => expression) : []))

const memberOf = (callee: Node): string | undefined => {
  const view = callee as unknown as { readonly name?: Node; readonly argumentExpression?: Node }
  if (callee.kind === SyntaxKind.PropertyAccessExpression) return textOf(view.name)
  return callee.kind === SyntaxKind.ElementAccessExpression && strip(view.argumentExpression!).kind === SyntaxKind.StringLiteral ? textOf(strip(view.argumentExpression!)) : undefined
}
const ownerOf = (callee: Node): Node => strip((callee as unknown as { readonly expression: Node }).expression)
