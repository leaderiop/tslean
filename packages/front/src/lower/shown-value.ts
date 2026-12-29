import { pushAll, stronglyConnected } from "@ts-lean/tsir"
import { GLOBAL_OWNER, builtinRefOfOrigin, catalogueRows, kindOfLibraryMember } from "@ts-lean/tsir/builtins"
import type { BuiltinRow } from "@ts-lean/tsir/builtins"
import { isEsLibraryPath, resolveOrigin } from "../origin.ts"
import { CheckerPanicError, SyntaxKind, bindingKind, certain } from "../tsapi.ts"
import type { CheckerAdapter, Node, Program, SourceFile, SymbolRef, TypeRef } from "../tsapi.ts"
import { numericLiteralKey, staticPropertyKey } from "./literal-text.ts"
import { children, handedOn, hasModifier, isAssignmentTarget, isFunctionLike, isModule, isWrapper, outermost, runsIt, same, sameFile, strip, textOf } from "./syntax-shape.ts"
import { TypeofTests } from "./typeof-test.ts"

/**
 * What the source shows about a value (T-P6-560, T-P6-490; EL-COMP-005 §2.1).
 *
 * A type is no evidence: a cast, an `any`, a type predicate, a declaration of the program or of a package can make one up. So every rule that
 * depends on what a value is asks here. There are two questions, and a rule has to say which one it needs:
 *
 * - {@link ShownValues.shown}: WHICH object it is, by where it comes from. It says nothing about the members that the object has by now.
 * - {@link ShownValues.isUntouched}: the object is still as it was made. Only then is `xs.map` the `map` of a list. It may have been made with
 *   any member: `{ __proto__: o }` and `Object.fromEntries([["toString", f]])` are untouched, and only an object with an `owner` has the
 *   members of that owner's prototype.
 *
 * Every form of expression that is not written out here is `notShown`. The library is taken as it was before the program ran: what the
 * program changes in it (`Array.prototype.map = f`) is T-P6-490's question. One type is asked, the result that TypeScript's own library file declares for a function that
 * is shown to be the one that runs.
 */
export type Shown =
  | { readonly k: "primitive"; readonly of: "text" | "number" | "bigint" | "boolean" | "symbol" | "nothing"; /** The member that it names as a key, where the source writes it. */ readonly literal?: string }
  /** Made by code of the program, each time that code runs. `owner`: a new object of the library (`new Map()`, `/a/`, `Object.keys(o)`).
   * `at` of an instance of a class of the program is the class. */
  | { readonly k: "made"; readonly shape: "object" | "list" | "function" | "class" | "instance"; readonly owner?: string; readonly at: Node }
  /** The one object of the library that all code shares: `Math`, `Array`, `globalThis`, `Array.prototype`. */
  | { readonly k: "library"; readonly owner: string; readonly side: "static" | "prototype"; readonly at: Node }
  | { readonly k: "libraryFunction"; readonly ref: LibraryFunction; readonly at: Node }
  /** `at` is where the way ends, without casts and parentheses: for `const v = T[k]` the access `T[k]`, for a parameter its declaration. */
  | { readonly k: "notShown"; readonly at: Node }
export type LibraryFunction = BuiltinRow["ref"]

type Placement = LibraryFunction["placement"]
type View = Node & {
  readonly expression?: Node
  readonly name?: Node
  readonly argumentExpression?: Node
  readonly arguments?: readonly Node[]
  readonly initializer?: Node
  readonly left?: Node
  readonly right?: Node
  readonly operatorToken?: Node
  readonly operator?: SyntaxKind
  readonly whenTrue?: Node
  readonly whenFalse?: Node
  readonly elements?: readonly Node[]
  readonly members?: readonly Node[]
  readonly heritageClauses?: readonly (Node & { readonly token: SyntaxKind; readonly types: readonly Node[] })[]
  readonly body?: Node
  readonly parameters?: readonly (Node & { readonly dotDotDotToken?: Node })[]
  readonly awaitModifier?: Node
}
const view = (node: Node): View => node as View

const ROWS: ReadonlyMap<string, BuiltinRow> = new Map(catalogueRows().map((row) => [`${row.ref.owner} ${row.ref.placement} ${row.ref.member}`, row]))
const rowOf = (owner: string, placement: Placement, member: string): BuiltinRow | undefined => ROWS.get(`${owner} ${placement} ${member}`)
const OWNERS: ReadonlySet<string> = new Set([...[...ROWS.values()].map(({ ref }) => ref.owner), "Symbol"])

/** An operator makes a value of one of these, whatever it is given. */
const TEXT: Shown = { k: "primitive", of: "text" }
const NUMBER: Shown = { k: "primitive", of: "number" }
const BIGINT: Shown = { k: "primitive", of: "bigint" }
const BOOLEAN: Shown = { k: "primitive", of: "boolean" }
const SYMBOL: Shown = { k: "primitive", of: "symbol" }
const NOTHING: Shown = { k: "primitive", of: "nothing" }
const BY_TYPEOF: ReadonlyMap<string, Shown> = new Map([["string", TEXT], ["number", NUMBER], ["bigint", BIGINT], ["boolean", BOOLEAN], ["symbol", SYMBOL], ["undefined", NOTHING]])
const NUMERIC: readonly Shown[] = [NUMBER, BIGINT]
const SUM: readonly Shown[] = [TEXT, NUMBER, BIGINT]
const PRIMITIVE_OWNERS = { text: "String", number: "Number", bigint: "BigInt", boolean: "Boolean", symbol: "Symbol", nothing: "" } as const

/** What the operators give that give none of their operands. */
const COMPUTED: ReadonlyMap<SyntaxKind, readonly Shown[]> = new Map([
  ...[SyntaxKind.MinusToken, SyntaxKind.AsteriskToken, SyntaxKind.AsteriskAsteriskToken, SyntaxKind.SlashToken, SyntaxKind.PercentToken, SyntaxKind.AmpersandToken, SyntaxKind.BarToken, SyntaxKind.CaretToken,
    SyntaxKind.LessThanLessThanToken, SyntaxKind.GreaterThanGreaterThanToken, SyntaxKind.GreaterThanGreaterThanGreaterThanToken,
    SyntaxKind.MinusEqualsToken, SyntaxKind.AsteriskEqualsToken, SyntaxKind.AsteriskAsteriskEqualsToken, SyntaxKind.SlashEqualsToken, SyntaxKind.PercentEqualsToken, SyntaxKind.AmpersandEqualsToken,
    SyntaxKind.BarEqualsToken, SyntaxKind.CaretEqualsToken, SyntaxKind.LessThanLessThanEqualsToken, SyntaxKind.GreaterThanGreaterThanEqualsToken, SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken,
  ].map((op) => [op, NUMERIC] as const),
  ...[SyntaxKind.EqualsEqualsToken, SyntaxKind.ExclamationEqualsToken, SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken, SyntaxKind.LessThanToken, SyntaxKind.LessThanEqualsToken,
    SyntaxKind.GreaterThanToken, SyntaxKind.GreaterThanEqualsToken, SyntaxKind.InKeyword, SyntaxKind.InstanceOfKeyword,
  ].map((op) => [op, [BOOLEAN]] as const),
])
const ADDS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.PlusToken, SyntaxKind.PlusEqualsToken])
const GIVES_EITHER: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.BarBarToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.QuestionQuestionToken, SyntaxKind.BarBarEqualsToken, SyntaxKind.AmpersandAmpersandEqualsToken, SyntaxKind.QuestionQuestionEqualsToken])
const GIVES_THE_RIGHT: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.CommaToken, SyntaxKind.EqualsToken])
/** The value of such an expression can be the operand itself, and goes where the whole goes. */
const PASSES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ConditionalExpression, SyntaxKind.BarBarToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.QuestionQuestionToken, SyntaxKind.CommaToken])
/** The methods of a list that ask no more of what their first argument gives than whether it is true. */
const ASKS_ITS_CALLBACK: ReadonlySet<string> = new Set(["filter", "some", "every", "find", "findIndex", "findLast", "findLastIndex"])
const COMPARES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken])

/** Of those that give their first argument back, the ones that put nothing on it: `Object.freeze`, `seal`, `preventExtensions`, and not
 * `assign` or `setPrototypeOf`. */
const keepsAsItIs = ({ facts }: BuiltinRow): boolean => facts.reflects === null && facts.realm === null
/** What it is given it keeps, compares or converts, and it calls none of it with its receiver: `push`, `set`, `includes`. */
const callsNothing = ({ facts }: BuiltinRow): boolean => facts.callbacks.length === 0
/** Runs a method of its first argument, under a symbol, unless that is a text or an expression: `"a".split({ [Symbol.split]: f })` gives what
 * `f` gives. */
const asksItsArgument = ({ facts }: BuiltinRow): boolean =>
  facts.throws.k === "when" && facts.throws.cases.some(({ unless }) => unless.some((cause) => cause.k === "argOf" && cause.arg === 0 && cause.kinds.includes("regexp")))
/** `String(x)`, `Boolean(x)`, `Number(x)`, `parseInt(x)`: converts what it is given, which a list can hand to it. */
const converts = (name: string): boolean => rowOf(GLOBAL_OWNER, "static", name)?.facts.result.k === "value"

/** The library file says `string`. `JSON.stringify(undefined)` is `undefined`, and `new Date(NaN).toJSON()` is `null`. */
const PERHAPS_NOTHING: ReadonlySet<string> = new Set(["JSON stringify", "Date toJSON"])
/** A longer chain of names and calls is not followed. (The source of a program can be longer than the stack is deep.) */
const DEPTH = 150

/** The forms that are known and show nothing. A test compares these and the ones that `#values` has a case for with all forms of the compiler. */
export const NOT_SHOWN_FORMS: ReadonlySet<SyntaxKind> = new Set([
  // What a call of the program's own code gives, or somebody else's.
  SyntaxKind.AwaitExpression, SyntaxKind.YieldExpression, SyntaxKind.TaggedTemplateExpression,
  // `super` is no value; `import.meta` and `new.target` are the host's and the caller's.
  SyntaxKind.SuperKeyword, SyntaxKind.MetaProperty, SyntaxKind.PrivateIdentifier,
  SyntaxKind.SpreadElement, SyntaxKind.JsxElement, SyntaxKind.JsxSelfClosingElement, SyntaxKind.JsxFragment, SyntaxKind.JsxExpression,
  // The compiler makes these, no source has them.
  SyntaxKind.SyntheticExpression, SyntaxKind.PartiallyEmittedExpression, SyntaxKind.SyntheticReferenceExpression,
])

const isClass = (node: Node): boolean => node.kind === SyntaxKind.ClassDeclaration || node.kind === SyntaxKind.ClassExpression
const isAccess = (node: Node): boolean => node.kind === SyntaxKind.PropertyAccessExpression || node.kind === SyntaxKind.ElementAccessExpression
const isType = (node: Node): boolean => node.kind >= SyntaxKind.FirstTypeNode && node.kind <= SyntaxKind.LastTypeNode && node.kind !== SyntaxKind.ExpressionWithTypeArguments
const fileOf = (node: Node): SourceFile => node.getSourceFile() as SourceFile
const isStatic = (member: Node): boolean => hasModifier(member, SyntaxKind.StaticKeyword)
/** Of a list each member of the library is `Array`'s, a view that only reads too. */
const made = (owner: string, at: Node): Shown => ({ k: "made", shape: owner === "Array" ? "list" : "instance", owner, at })

/** What `declaration` can hold: the values of `nodes`, and `more`. */
interface Given {
  readonly nodes: readonly Node[]
  readonly more: readonly Shown[]
  /** `a + b` and `a += b`: a number where both are one, and else perhaps a text. */
  readonly sums?: readonly Node[]
}

/** The names of one spelling in a file, by what they name. */
type Uses = ReadonlyMap<ReturnType<CheckerAdapter["symbolId"]> | undefined, readonly Node[]>

export class ShownValues {
  readonly #adapter: CheckerAdapter
  readonly #program: Program
  readonly #files: ReadonlySet<string>
  readonly #known = new Map<Node, readonly Shown[]>()
  readonly #reached = new Map<Node, readonly Shown[]>()
  readonly #numeric = new Map<Node, boolean>()
  readonly #typeofTests = new TypeofTests()
  readonly #written = new Map<Node, boolean>()
  readonly #untouched = new Map<Node, boolean>()
  /** By the declaration of the name: all its uses count, whichever of them is asked about. */
  readonly #untouchedNames = new Map<Node, boolean>()
  /** The nodes that an answer is being looked for, by the question: asked again, there is none. */
  readonly #open = new Map<unknown, Set<Node>>([[this.#known, new Set()], [this.#untouched, new Set()], [this.#untouchedNames, new Set()]])
  #depth = 0
  readonly #given = new Map<Node, Given | undefined>()
  readonly #names = new Map<SourceFile, ReadonlyMap<string, readonly Node[]>>()
  readonly #uses = new Map<SourceFile, Map<string, Uses>>()

  /** `sourceFiles`: the code of the program. What a package holds is not read. */
  constructor(adapter: CheckerAdapter, program: Program, sourceFiles: readonly SourceFile[]) {
    this.#adapter = adapter
    this.#program = program
    this.#files = new Set(sourceFiles.filter((file) => !file.isDeclarationFile).map((file) => file.fileName))
  }

  /** Every value that `node` can have, one entry each, and never none. */
  shown(node: Node): readonly Shown[] {
    return this.#answer(this.#known, node, [{ k: "notShown", at: node }], () => this.#follow(node))
  }

  /** A number, a bigint or a truth value: as a key it names no member that a library or a class declares. */
  isNumber(key: Node): boolean {
    return this.shown(key).every((value) => isNumeric(value) && value.of !== "nothing")
  }

  /** No object: nothing can be written on it, and it leads to nothing. */
  isPrimitive(node: Node): boolean {
    return this.shown(node).every(({ k }) => k === "primitive")
  }

  /** An object that is no function, or no object. */
  isNoFunction(node: Node): boolean {
    return this.shown(node).every((value) => value.k === "primitive" || (value.k === "made" && value.shape !== "function" && value.shape !== "class"))
  }

  /** The function of the library that a callee names, by the names in the source. */
  libraryFunction(callee: Node): LibraryFunction | undefined {
    const at = strip(callee)
    // `String` is a constructor, and called without `new` it is a function of the global object.
    const values = this.shown(at)
    const refs = values.map((value) => (value.k === "libraryFunction" ? value.ref : value.k === "library" && value.side === "static" ? rowOf(GLOBAL_OWNER, "static", value.owner)?.ref : undefined))
    return refs.every((ref) => ref !== undefined && ref === refs[0]) ? refs[0] : undefined
  }

  /** Whatever object `node` can be, it has the members it was made with: it is a primitive, it is made in this expression, or it is held by a
   * name whose every use is written out below and puts nothing on it. A cast of the name, another name for it, a place that it is handed to
   * and a write under a name or a key that is not a number are no such uses. An object of the library that all code shares is not judged. */
  isUntouched(node: Node): boolean {
    return this.#answer(this.#untouched, node, false, () => this.#isUntouched(strip(node)))
  }

  /** What `super()` gives in a constructor of the class, by the bases that the source writes: a new object, or something nobody knows. A
   * program can give a class another base later (`Object.setPrototypeOf(C, other)`, `x.constructor.__proto__ = other`). Who asks has to rule
   * that out, and `shown` does not ask this. */
  superGives(classNode: Node): "fresh" | "notShown" {
    let at = classNode
    const seen = new Set<Node>()
    for (;;) {
      if (seen.has(at)) return "notShown"
      seen.add(at)
      const clause = view(at).heritageClauses?.find(({ token }) => token === SyntaxKind.ExtendsKeyword)
      const base = clause?.types[0]
      if (clause === undefined) return "fresh"
      const [value, more] = base === undefined ? [] : this.shown(view(base).expression!)
      if (value === undefined || more !== undefined) return "notShown"
      if (value.k === "library" && value.side === "static") return this.#isNewObject(value.owner) ? "fresh" : "notShown"
      if (value.k !== "made" || value.shape !== "class" || !isClass(value.at) || !this.#isPlainClass(value.at)) return "notShown"
      at = value.at
    }
  }

  #answer<A>(known: Map<Node, A>, node: Node, none: A, compute: () => A): A {
    const found = known.get(node)
    if (found !== undefined) return found
    const open = this.#open.get(known)!
    if (open.has(node) || this.#depth > DEPTH) return none
    open.add(node)
    this.#depth += 1
    try {
      const answer = compute()
      known.set(node, answer)
      return answer
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      return none
    } finally {
      open.delete(node)
      this.#depth -= 1
    }
  }

  /** Through the forms that give one of their operands, and the names. */
  #follow(node: Node): readonly Shown[] {
    const found = this.#along(this.#reached, node, ({ nodes }) => nodes, (given, further) => [
      ...new Set([...given.flatMap(({ more, sums = [] }) => [...more, ...sums.flatMap((sum) => (this.#addsNumbers(sum) ? NUMERIC : SUM))]), ...[...further].flat()]),
    ])
    // `const a = b, b = a`: nothing gives it a value.
    return found.length > 0 ? found : [{ k: "notShown", at: node }]
  }

  /** `i + 1`, `i += 1`: each value that a part of the sum can have is a number, if the sums that it takes part in itself are (`i = i + 1`). */
  #addsNumbers(sum: Node): boolean {
    const partsOf = (of: Node): readonly Node[] => [view(of).left!, view(of).right!]
    return partsOf(sum).every((part) => this.#along(this.#numeric, part, ({ nodes, sums = [] }) => [...nodes, ...sums.flatMap(partsOf)], (given, further) => given.every(({ more }) => more.every(isNumeric)) && !further.has(false)))
  }

  /** The answer for `node`: `join` of what each expression gives that the way over `next` leads to, those of a cycle together, and of the answers
   * `further` on. Each expression keeps its answer, so a chain of names is walked once, whichever of them is asked about. */
  #along<A>(known: Map<Node, A>, node: Node, next: (given: Given) => readonly Node[], join: (given: readonly Given[], further: ReadonlySet<A>) => A): A {
    const given = new Map<Node, Given>()
    const nextOf = (at: Node): readonly Node[] => next(given.get(at)!).map(strip)
    const start = strip(node)
    const queue = [start]
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      if (given.has(at) || known.has(at)) continue
      given.set(at, this.#values(at))
      pushAll(queue, [...nextOf(at)])
    }
    for (const cycle of stronglyConnected(given.keys(), nextOf)) {
      const inside = new Set(cycle)
      const answer = join(cycle.map((at) => given.get(at)!), new Set(cycle.flatMap(nextOf).filter((at) => !inside.has(at)).map((at) => known.get(at)!)))
      for (const at of cycle) known.set(at, answer)
    }
    return known.get(start)!
  }

  #values(at: Node): Given {
    const is = (value: Shown): Given => ({ nodes: [], more: [value] })
    const isOneOf = (more: readonly Shown[]): Given => ({ nodes: [], more })
    const { expression, left, right, operator, operatorToken, whenTrue, whenFalse } = view(at)
    switch (at.kind) {
      case SyntaxKind.StringLiteral:
      case SyntaxKind.NoSubstitutionTemplateLiteral: {
        const literal = staticPropertyKey(fileOf(at), at)
        return is(literal === undefined ? TEXT : { ...TEXT, literal } as Shown)
      }
      case SyntaxKind.NumericLiteral: {
        const literal = numericLiteralKey(at)
        return is(literal === undefined ? NUMBER : { ...NUMBER, literal } as Shown)
      }
      case SyntaxKind.BigIntLiteral:
        return is(BIGINT)
      case SyntaxKind.TrueKeyword:
      case SyntaxKind.FalseKeyword:
      case SyntaxKind.DeleteExpression:
        return is(BOOLEAN)
      case SyntaxKind.NullKeyword:
      case SyntaxKind.VoidExpression:
      case SyntaxKind.OmittedExpression:
        return is(NOTHING)
      case SyntaxKind.TemplateExpression:
      case SyntaxKind.TypeOfExpression:
        return is(TEXT)
      case SyntaxKind.PostfixUnaryExpression:
        return isOneOf(NUMERIC)
      case SyntaxKind.PrefixUnaryExpression:
        return operator === SyntaxKind.ExclamationToken ? is(BOOLEAN) : operator === SyntaxKind.PlusToken ? is(NUMBER) : isOneOf(NUMERIC)
      case SyntaxKind.BinaryExpression: {
        const op = operatorToken!.kind
        const computed = COMPUTED.get(op)
        if (computed !== undefined) return isOneOf(computed)
        if (ADDS.has(op)) return { nodes: [], more: [], sums: [at] }
        if (GIVES_EITHER.has(op)) return { nodes: [left!, right!], more: [] }
        return GIVES_THE_RIGHT.has(op) ? { nodes: [right!], more: [] } : is({ k: "notShown", at })
      }
      case SyntaxKind.ConditionalExpression:
        return { nodes: [whenTrue!, whenFalse!], more: [] }
      case SyntaxKind.ParenthesizedExpression:
      case SyntaxKind.AsExpression:
      case SyntaxKind.TypeAssertionExpression:
      case SyntaxKind.SatisfiesExpression:
      case SyntaxKind.NonNullExpression:
      case SyntaxKind.ExpressionWithTypeArguments:
        return { nodes: [expression!], more: [] }
      case SyntaxKind.ObjectLiteralExpression:
        return is({ k: "made", shape: "object", at })
      case SyntaxKind.ArrayLiteralExpression:
        return is({ k: "made", shape: "list", owner: "Array", at })
      case SyntaxKind.RegularExpressionLiteral:
        return is({ k: "made", shape: "instance", owner: "RegExp", at })
      case SyntaxKind.FunctionExpression:
      case SyntaxKind.ArrowFunction:
        return is({ k: "made", shape: "function", at })
      case SyntaxKind.ClassExpression:
        return is(isDecorated(at) ? { k: "notShown", at } : { k: "made", shape: "class", at })
      case SyntaxKind.Identifier:
        return this.#ofName(at)
      case SyntaxKind.ThisKeyword:
        return is(this.#ofThis(at))
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression:
        return isOneOf(this.#ofMember(at))
      case SyntaxKind.NewExpression:
        return isOneOf(this.shown(expression!).map((value): Shown => {
          if (value.k === "library" && value.side === "static" && this.#isNewObject(value.owner)) return made(value.owner, at)
          if (value.k === "made" && value.shape === "class" && this.#givesInstance(value.at)) return { k: "made", shape: "instance", at: value.at }
          return { k: "notShown", at }
        }))
      case SyntaxKind.CallExpression:
        return this.#ofCall(at)
      default:
        return is({ k: "notShown", at })
    }
  }

  // --- names ------------------------------------------------------------------

  #symbolAt(name: Node): SymbolRef | undefined {
    const { parent } = name
    const isShort = parent?.kind === SyntaxKind.ShorthandPropertyAssignment && same(view(parent).name, name)
    const symbol = certain(() => (isShort ? this.#adapter.shorthandValueSymbol(parent!) : this.#adapter.symbolAt(name)))
    return symbol === undefined ? undefined : certain(() => this.#adapter.canonicalSymbol(symbol))
  }

  #ofName(name: Node): Given {
    let none: Given = { nodes: [], more: [{ k: "notShown", at: name }] }
    const symbol = this.#symbolAt(name)
    if (symbol === undefined) return none
    const declared = certain(() => this.#adapter.declarationsOf(symbol))
    const text = textOf(name) ?? ""
    if (declared.length === 0) return text === "undefined" ? { nodes: [], more: [NOTHING] } : text === "globalThis" ? { nodes: [], more: [this.#global(text, name)] } : none
    const values = declared.filter(({ kind }) => kind !== SyntaxKind.InterfaceDeclaration && kind !== SyntaxKind.TypeAliasDeclaration)
    if (values.length > 0 && values.every((d) => isEsLibraryPath(fileOf(d).fileName))) return { nodes: [], more: [this.#global(this.#adapter.symbolName(symbol), name)] }
    // (An overload has no body.)
    const [declaration, more] = values.filter((d) => d.kind !== SyntaxKind.FunctionDeclaration || view(d).body !== undefined)
    if (declaration === undefined || more !== undefined || !this.#files.has(fileOf(declaration).fileName) || isInNamespace(declaration)) return none
    if (declaration.kind === SyntaxKind.Parameter) none = { nodes: [], more: [{ k: "notShown", at: declaration }] }
    const tested = this.#tested(name, declaration)
    return tested === undefined ? this.#givenTo(declaration) ?? none : { nodes: [], more: [tested] }
  }

  /** What `typeof v === "string"` showed of `v` on the way here. Any write to the name, wherever it stands, leaves it unknown. */
  #tested(name: Node, declaration: Node): Shown | undefined {
    let root = declaration
    while (root.kind === SyntaxKind.BindingElement) root = root.parent!.parent!
    const list = root.kind === SyntaxKind.VariableDeclaration && root.parent?.kind === SyntaxKind.VariableDeclarationList ? root.parent : undefined
    if (list === undefined ? root.kind !== SyntaxKind.Parameter : bindingKind(list) === "var") return undefined
    const holder = list === undefined ? root.parent! : list.parent!
    const kind = this.#typeofTests.kind(name, holder.kind === SyntaxKind.VariableStatement ? holder.parent! : holder)
    if (kind === undefined || (list !== undefined && bindingKind(list) === "const")) return kind === undefined ? undefined : BY_TYPEOF.get(kind)
    // (`arguments[0] = v` writes a parameter where the code is not strict.)
    const isElsewhere = this.#isOfScript(root) || this.#hasEval(name) || (list === undefined && this.#namesOf(name).has("arguments"))
    return isElsewhere || this.#isWritten(declaration) ? undefined : BY_TYPEOF.get(kind)
  }

  #isWritten(declaration: Node): boolean {
    const known = this.#written.get(declaration) ?? this.#usesOf(declaration).some(isStoredInto)
    this.#written.set(declaration, known)
    return known
  }

  /** What a name of the global object holds. */
  #global(name: string, at: Node): Shown {
    if (name === "globalThis") return { k: "library", owner: GLOBAL_OWNER, side: "static", at }
    const holds = kindOfLibraryMember(GLOBAL_OWNER, "static", name)
    if (holds === "number") return NUMBER
    if (name === "undefined") return NOTHING
    if (OWNERS.has(name) && (holds === "function" || holds === "object")) return { k: "library", owner: name, side: "static", at }
    const row = rowOf(GLOBAL_OWNER, "static", name)
    return row !== undefined && holds === "function" ? { k: "libraryFunction", ref: row.ref, at } : { k: "notShown", at }
  }

  /** All that a name is given; `undefined`: also something else. */
  #givenTo(declaration: Node): Given | undefined {
    if (!this.#given.has(declaration)) this.#given.set(declaration, this.#readGivenTo(declaration))
    return this.#given.get(declaration)
  }
  #readGivenTo(declaration: Node): Given | undefined {
    const { name, initializer } = view(declaration)
    if (name?.kind !== SyntaxKind.Identifier) return undefined
    const nodes: Node[] = []
    const more: Shown[] = []
    const sums: Node[] = []
    let isConstant = false
    if (declaration.kind === SyntaxKind.FunctionDeclaration) more.push({ k: "made", shape: "function", at: declaration })
    else if (declaration.kind === SyntaxKind.ClassDeclaration) {
      // `declare class C`: the value is whatever has the name.
      if (isDecorated(declaration) || hasModifier(declaration, SyntaxKind.DeclareKeyword)) return undefined
      more.push({ k: "made", shape: "class", at: declaration })
    } else if (declaration.kind === SyntaxKind.VariableDeclaration && declaration.parent?.kind === SyntaxKind.VariableDeclarationList) {
      const list = declaration.parent
      const binding = bindingKind(list)
      const head = list.parent
      isConstant = binding === "const"
      // Before its statement has run it is `undefined`.
      if (binding === "var") more.push(NOTHING)
      if (head?.kind === SyntaxKind.ForInStatement) more.push(TEXT)
      else if (head?.kind === SyntaxKind.ForOfStatement) {
        const over = strip(view(head).expression!)
        // `for await` waits for each: it gives what a `then` gives.
        if (view(head).awaitModifier !== undefined || over.kind !== SyntaxKind.ArrayLiteralExpression) return undefined
        pushAll(nodes, [...view(over).elements!])
      } else if (initializer !== undefined) nodes.push(initializer)
      // `let x!: T` holds nothing before it is assigned.
      else if (hasModifier(list.parent!, SyntaxKind.DeclareKeyword)) return undefined
      else more.push(NOTHING)
    } else return undefined
    // Another file can assign what a script declares, and no other name; and the text that `eval` runs each name around it.
    if (!isConstant && (this.#isOfScript(declaration) || this.#hasEval(declaration))) return undefined
    for (const use of this.#usesOf(declaration)) {
      if (isShortTarget(use)) return undefined
      const target = outermost(use)
      const { parent } = target
      if (parent !== undefined && isUpdate(parent)) pushAll(more, [...NUMERIC])
      if (!isAssignmentTarget(target)) continue
      // `[i] = xs`, `[i = 0] = xs`, `for (i of xs)`.
      if (parent!.kind !== SyntaxKind.BinaryExpression || isAssignmentTarget(parent!)) return undefined
      const op = view(parent!).operatorToken!.kind
      const computed = COMPUTED.get(op)
      if (ADDS.has(op)) sums.push(parent!)
      else if (computed === undefined) nodes.push(view(parent!).right!)
      else pushAll(more, [...computed])
    }
    return { nodes, more, sums }
  }

  /** What a script declares is on the global object, or seen by every script. A block ends the names in it, but not those of `var` and `function`. */
  #isOfScript(declaration: Node): boolean {
    const endsAtBlock = declaration.kind === SyntaxKind.ClassDeclaration || (declaration.kind === SyntaxKind.VariableDeclaration && bindingKind(declaration.parent!) !== "var")
    let at = declaration.parent!
    while (at.parent !== undefined && !isFunctionLike(at) && !(endsAtBlock && at.kind === SyntaxKind.Block)) at = at.parent
    return at.kind === SyntaxKind.SourceFile && !isModule(at as unknown as SourceFile)
  }

  /** The uses of a name in its file, but for its declaration and the types that name it. */
  #usesOf(declaration: Node): readonly Node[] {
    const { name } = view(declaration)
    const text = textOf(name) ?? ""
    const file = fileOf(declaration)
    const known = this.#uses.get(file) ?? new Map<string, Uses>()
    this.#uses.set(file, known)
    const uses = known.get(text) ?? this.#bySymbol(this.#namesOf(declaration).get(text) ?? [])
    known.set(text, uses)
    const id = this.#idAt(name!)
    // A use that the checker gives no symbol can be one of any name.
    return (id === undefined ? [...uses.values()].flat() : [...(uses.get(id) ?? []), ...(uses.get(undefined) ?? [])]).filter((use) => !same(use, name))
  }
  #bySymbol(names: readonly Node[]): Uses {
    return Map.groupBy(names, (name) => this.#idAt(name))
  }
  #idAt(name: Node): ReturnType<CheckerAdapter["symbolId"]> | undefined {
    const symbol = this.#symbolAt(name)
    return symbol === undefined ? undefined : this.#adapter.symbolId(symbol)
  }

  #namesOf(node: Node): ReadonlyMap<string, readonly Node[]> {
    const file = fileOf(node)
    const known = this.#names.get(file) ?? namesIn(file)
    this.#names.set(file, known)
    return known
  }
  #hasEval(node: Node): boolean {
    return this.#namesOf(node).has("eval")
  }

  // --- members and calls ------------------------------------------------------

  /** The member that an access names, `undefined` where the source does not write it. */
  #memberOf(access: Node): string | undefined {
    if (access.kind === SyntaxKind.PropertyAccessExpression) return textOf(view(access).name)
    const keys = this.shown(view(access).argumentExpression!)
    const [key] = keys
    return keys.length === 1 && key!.k === "primitive" ? key!.literal : undefined
  }

  #ofMember(at: Node): readonly Shown[] {
    const none: Shown = { k: "notShown", at }
    const base = view(at).expression!
    const member = this.#memberOf(at)
    if (member === undefined) return [none]
    const functionOf = (owner: string, placement: "static" | "instance"): Shown => {
      const row = rowOf(owner, placement, member)
      return row !== undefined && kindOfLibraryMember(owner, placement, member) === "function" ? { k: "libraryFunction", ref: row.ref, at } : none
    }
    const ofObject = (owner: string): Shown => functionOf(owner, "instance")
    return this.shown(base).map((value): Shown => {
      switch (value.k) {
        case "primitive":
          if (value.of === "text" && member === "length") return NUMBER
          return ofObject(PRIMITIVE_OWNERS[value.of])
        case "made":
          // The length of a list is always a number, whoever sets it.
          if (value.shape === "list" && member === "length") return NUMBER
          return value.owner !== undefined && this.isUntouched(base) ? ofObject(value.owner) : none
        case "libraryFunction":
          return ofObject("Function")
        case "library": {
          if (value.side === "prototype") return member === "constructor" ? { k: "library", owner: value.owner, side: "static", at } : ofObject(value.owner)
          if (value.owner === GLOBAL_OWNER) return OWNERS.has(member) || rowOf(GLOBAL_OWNER, "static", member) !== undefined ? this.#global(member, at) : none
          const holds = kindOfLibraryMember(value.owner, "static", member)
          if (member === "prototype" && holds !== undefined) return { k: "library", owner: value.owner, side: "prototype", at }
          if (value.owner === "Symbol" && holds === "symbol") return { ...SYMBOL, literal: `@@${member}` } as Shown
          return holds === "number" ? NUMBER : functionOf(value.owner, "static")
        }
        case "notShown":
          return none
      }
    })
  }

  #ofCall(at: Node): Given {
    const none: Given = { nodes: [], more: [{ k: "notShown", at }] }
    const { expression, arguments: args } = view(at)
    const ref = this.libraryFunction(expression!)
    const row = ref === undefined ? undefined : rowOf(ref.owner, ref.placement, ref.member)
    if (ref === undefined || row === undefined) return none
    const callee = strip(expression!)
    const { result } = row.facts
    if (asksItsArgument(row) && args!.length > 0 && !this.isPattern(args![0]!)) return none
    // `new String("a").valueOf()` is the text in it.
    switch (ref.member === "valueOf" ? "value" : result.k) {
      case "fresh":
        return { nodes: [], more: [ref.member === "fromEntries" ? { k: "made", shape: "object", at } : made(ref.placement === "static" || ref.member === "split" ? "Array" : ref.owner, at)] }
      case "operand": {
        if (result.k !== "operand") return none
        const [first] = args!
        if (result.operand === "receiver") return isAccess(callee) && !same(callee, expression) ? none : isAccess(callee) ? { nodes: [view(callee).expression!], more: [] } : none
        // `Object.assign("a", o)` gives an object that holds the text.
        return first === undefined || (ref.member === "assign" && this.shown(first).some(({ k }) => k === "primitive")) ? none : { nodes: [first], more: [] }
      }
      default: {
        const declared = this.#declaredResult(at, ref)
        return declared === undefined ? none : { nodes: [], more: PERHAPS_NOTHING.has(`${ref.owner} ${ref.member}`) ? [...declared, NOTHING] : declared }
      }
    }
  }

  /** A text, or an expression that has the members of its prototype. */
  isPattern(arg: Node): boolean {
    return (arg.kind !== SyntaxKind.SpreadElement && this.isUntouched(arg) && this.shown(arg).every((value) => value.k === "primitive" || (value.k === "made" && value.owner === "RegExp")))
  }

  /** The primitives that TypeScript's own library file declares as the result of the function that runs. The checker finds the function by
   * types, so it must be the `ref` that the source shows. Every signature of it counts: which one a call takes is decided by types too, and for
   * a call that fits none the checker makes one up. One that the program adds to the library's can so only make the answer wider. */
  #declaredResult(call: Node, ref: LibraryFunction): readonly Shown[] | undefined {
    const callee = view(call).expression!
    const at = strip(callee)
    if (isAccess(at)) {
      const origin = resolveOrigin(this.#adapter, this.#program, at)
      const typed = origin === undefined ? undefined : builtinRefOfOrigin(origin)
      if (typed?.owner !== ref.owner || typed.member !== ref.member) return undefined
    } else if (this.#symbolAt(at) === undefined || !this.#isNamedByLibrary(at)) return undefined
    const type = certain(() => this.#adapter.typesAt([at]))[0]
    const signatures = type === undefined ? [] : certain(() => this.#adapter.callSignatures(type))
    const found: Shown[] = []
    for (const signature of signatures) {
      const declared = certain(() => this.#adapter.declaredSignature(signature))
      const result = declared === undefined ? undefined : certain(() => this.#adapter.signatureShape(declared).returnType)
      const primitives = result === undefined ? undefined : this.#primitives(result)
      if (primitives === undefined) return undefined
      pushAll(found, [...primitives])
    }
    return found.length === 0 ? undefined : found
  }
  #isNamedByLibrary(name: Node): boolean {
    const symbol = this.#symbolAt(name)
    const paths = symbol === undefined ? [] : this.#adapter.declarationPaths(symbol)
    return paths.length > 0 && paths.every(isEsLibraryPath)
  }
  #primitives(type: TypeRef): readonly Shown[] | undefined {
    const facts = this.#adapter.typeFacts(type)
    const parts = facts.has("union") ? certain(() => this.#adapter.unionParts(type)) : [type]
    const found: Shown[] = []
    for (const part of parts) {
      const own = this.#adapter.typeFacts(part)
      const value = own.has("stringLike") ? TEXT : own.has("numberLike") ? NUMBER : own.has("bigintLike") ? BIGINT : own.has("booleanLike") ? BOOLEAN : own.has("esSymbolLike") ? SYMBOL
        : own.has("undefined") || own.has("null") || own.has("void") || own.has("never") ? NOTHING : undefined
      if (value === undefined) return undefined
      found.push(value)
    }
    return found.length === 0 ? undefined : found
  }

  // --- classes ----------------------------------------------------------------

  /** `new` of the library's constructor makes an object. Not of `Object` and `Proxy`, which can give or stand for another one, and what
   * `Function` makes has code that the source does not show. */
  #isNewObject(owner: string): boolean {
    return owner !== "Function" && rowOf(owner, "constructor", "constructor")?.facts.result.k === "fresh"
  }
  /** No constructor of the class gives another object than the one it was called for. */
  #isPlainClass(classNode: Node): boolean {
    return !isDecorated(classNode) && (view(classNode).members ?? []).every((member) => member.kind !== SyntaxKind.Constructor || !returnsValue(member))
  }
  /** `new` of it makes an object. A class without a base makes it itself; with one, its base decides, and that can be changed. */
  #givesInstance(classNode: Node): boolean {
    return this.#isPlainClass(classNode) && (view(classNode).heritageClauses ?? []).every(({ token }) => token !== SyntaxKind.ExtendsKeyword)
  }

  #ofThis(node: Node): Shown {
    const none: Shown = { k: "notShown", at: node }
    let [inner, at] = [node, node.parent]
    for (; at !== undefined; [inner, at] = [at, at.parent]) {
      // A name in brackets and a decorator are evaluated outside of the member that they stand at.
      if (inner.kind === SyntaxKind.ComputedPropertyName || inner.kind === SyntaxKind.Decorator) {
        at = at.parent
        if (at === undefined) return none
        continue
      }
      if (at.kind === SyntaxKind.PropertyDeclaration || (isFunctionLike(at) && at.kind !== SyntaxKind.ArrowFunction)) break
    }
    const of = at?.parent
    if (at === undefined || of === undefined || !isClass(of) || isDecorated(of)) return none
    if (at.kind === SyntaxKind.ClassStaticBlockDeclaration || (at.kind === SyntaxKind.PropertyDeclaration && isStatic(at))) return { k: "made", shape: "class", at: of }
    if (at.kind !== SyntaxKind.Constructor && at.kind !== SyntaxKind.PropertyDeclaration) return none
    return this.#givesInstance(of) ? { k: "made", shape: "instance", at: of } : none
  }

  // --- where a value ends -----------------------------------------------------

  /** Nobody calls the value of `node` or gets it: wherever it goes, it is asked something, a member of it is read by name, or it becomes a primitive.
   * The places are listed here, and any other hands it on. (That a prototype is as the library left it is for the caller to know.) */
  endsHere(node: Node, seen: Set<Node> = new Set()): boolean {
    if (!handedOn(node, runsIt)) return true
    let at = outermost(node)
    for (let up = view(at.parent!); PASSES.has(up.kind === SyntaxKind.BinaryExpression ? up.operatorToken!.kind : up.kind); up = view(at.parent!)) at = outermost(at.parent!)
    const parent = at.parent!
    const { expression, arguments: args, left, operatorToken } = view(parent)
    switch (parent.kind) {
      case SyntaxKind.VariableDeclaration:
        return this.#nameEnds(parent, seen)
      case SyntaxKind.BinaryExpression: {
        const symbol = operatorToken!.kind === SyntaxKind.EqualsToken && left!.kind === SyntaxKind.Identifier ? this.#symbolAt(left!) : undefined
        const [declaration] = symbol === undefined ? [] : certain(() => this.#adapter.declarationsOf(symbol))
        return declaration !== undefined && this.#nameEnds(declaration, seen) && this.endsHere(parent, seen)
      }
      case SyntaxKind.CallExpression: {
        const index = args!.findIndex((arg) => same(arg, at))
        if (args!.slice(0, index).some(({ kind }) => kind === SyntaxKind.SpreadElement)) return false
        const ref = this.libraryFunction(expression!)
        if (ref !== undefined) return (ref.owner === GLOBAL_OWNER && converts(ref.member)) || (ref.owner === "Math" && ref.placement === "static")
        const [called, more] = this.shown(expression!)
        if (called?.k !== "made" || called.shape !== "function" || more !== undefined || called.at.kind !== SyntaxKind.ArrowFunction) return false
        const parameter = view(called.at).parameters![index]
        // (What nobody takes is dropped: an arrow function has no `arguments`.)
        return parameter === undefined ? !view(called.at).parameters!.some(({ dotDotDotToken }) => dotDotDotToken !== undefined) : parameter.dotDotDotToken === undefined && this.#nameEnds(parameter as Node, seen)
      }
      case SyntaxKind.ArrowFunction: {
        // `xs.filter((x) => o[x])`: the list asks whether it is true.
        const call = outermost(parent).parent
        const ref = hasModifier(parent, SyntaxKind.AsyncKeyword) || call?.kind !== SyntaxKind.CallExpression || !same(view(call).arguments![0], outermost(parent)) ? undefined : this.libraryFunction(view(call).expression!)
        return ref !== undefined && ASKS_ITS_CALLBACK.has(ref.member)
      }
      default:
        return false
    }
  }
  /** The name is seen wherever it is used, and its value ends at each use. (Another file sees only what is exported and what a script declares. `eval` is a
   * place of its own.) */
  #nameEnds(declaration: Node, seen: Set<Node>): boolean {
    if (seen.has(declaration)) return true
    seen.add(declaration)
    const isVariable = declaration.kind === SyntaxKind.VariableDeclaration
    if ((!isVariable && declaration.kind !== SyntaxKind.Parameter) || view(declaration).name!.kind !== SyntaxKind.Identifier) return false
    if (isVariable && (this.#isOfScript(declaration) || hasModifier(declaration.parent!.parent!, SyntaxKind.ExportKeyword))) return false
    return this.#usesOf(declaration).every((use) => {
      const { parent } = outermost(use)
      return (parent?.kind === SyntaxKind.BinaryExpression && view(parent).operatorToken!.kind === SyntaxKind.EqualsToken && same(view(parent).left, outermost(use))) || this.endsHere(use, seen)
    })
  }

  // --- untouched --------------------------------------------------------------

  #isUntouched(at: Node): boolean {
    const values = this.shown(at)
    if (values.every(({ k }) => k === "primitive")) return true
    if (values.some(({ k }) => k !== "primitive" && k !== "made")) return false
    const { expression, arguments: args, left, right, operatorToken, whenTrue, whenFalse } = view(at)
    switch (at.kind) {
      case SyntaxKind.ObjectLiteralExpression:
      case SyntaxKind.ArrayLiteralExpression:
      case SyntaxKind.RegularExpressionLiteral:
      case SyntaxKind.NewExpression:
      case SyntaxKind.FunctionExpression:
      case SyntaxKind.ArrowFunction:
        return true
      case SyntaxKind.ConditionalExpression:
        return this.isUntouched(whenTrue!) && this.isUntouched(whenFalse!)
      case SyntaxKind.BinaryExpression:
        // `(xs = [1]).map(f)`: the name has it too.
        return operatorToken!.kind === SyntaxKind.CommaToken ? this.isUntouched(right!) : [SyntaxKind.BarBarToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.QuestionQuestionToken].includes(operatorToken!.kind) && this.isUntouched(left!) && this.isUntouched(right!)
      case SyntaxKind.CallExpression: {
        const ref = this.libraryFunction(expression!)
        const row = ref === undefined ? undefined : rowOf(ref.owner, ref.placement, ref.member)
        const result = row?.facts.result
        if (result?.k === "fresh") return true
        if (result?.k !== "operand") return false
        // `[2, 1].sort()`. None of these members gives its receiver to a callback.
        if (result.operand === "receiver") return isAccess(strip(expression!)) && this.isUntouched(view(strip(expression!)).expression!)
        return keepsAsItIs(row!) && this.isUntouched(args![0]!)
      }
      case SyntaxKind.Identifier:
        return this.#isNameUntouched(at)
      default:
        return false
    }
  }

  #isNameUntouched(name: Node): boolean {
    const symbol = this.#symbolAt(name)
    const [declaration] = symbol === undefined ? [] : certain(() => this.#adapter.declarationsOf(symbol))
    if (declaration?.kind !== SyntaxKind.VariableDeclaration || declaration.parent === undefined || !sameFile(declaration, name)) return false
    return this.#answer(this.#untouchedNames, declaration, false, () => this.#isDeclaredUntouched(declaration, name))
  }
  #isDeclaredUntouched(declaration: Node, name: Node): boolean {
    const statement = declaration.parent!.parent
    if ((statement !== undefined && hasModifier(statement, SyntaxKind.ExportKeyword)) || this.#isOfScript(declaration)) return false
    if (this.#hasEval(name)) return false
    const given = this.#givenTo(declaration)
    const owners = new Set(this.shown(name).map((value) => (value.k === "made" ? value.owner : undefined)))
    return given !== undefined && given.nodes.every((node) => this.isUntouched(node))
      && this.#usesOf(declaration).every((use) => this.#leavesAsItIs(use, owners))
  }

  /** The use puts no member on the object, and hands it to nobody. */
  #leavesAsItIs(use: Node, owners: ReadonlySet<string | undefined>): boolean {
    let at = use
    while (at.parent?.kind === SyntaxKind.ParenthesizedExpression || at.parent?.kind === SyntaxKind.NonNullExpression) at = at.parent
    const { parent } = at
    if (parent === undefined) return false
    const { expression, left, operatorToken } = view(parent)
    switch (parent.kind) {
      case SyntaxKind.TypeOfExpression:
      case SyntaxKind.SpreadElement:
      case SyntaxKind.SpreadAssignment:
      case SyntaxKind.ExpressionStatement:
      // `for (xs of o)` gives the name another object, which is none that the source shows.
      case SyntaxKind.ForOfStatement:
        return true
      case SyntaxKind.PrefixUnaryExpression:
        return view(parent).operator === SyntaxKind.ExclamationToken
      case SyntaxKind.BinaryExpression:
        // Another object under the same name is judged where it is made.
        return COMPARES.has(operatorToken!.kind) || (operatorToken!.kind === SyntaxKind.EqualsToken && same(left, at) && outermost(parent).parent?.kind === SyntaxKind.ExpressionStatement)
      case SyntaxKind.ElementAccessExpression:
        return same(expression, at) && this.isNumber(view(parent).argumentExpression!) && !isCallee(parent)
      case SyntaxKind.PropertyAccessExpression: {
        const member = textOf(view(parent).name) ?? ""
        const access = outermost(parent)
        if (member === "length") return !isCallee(parent)
        const call = access.parent
        if (!isCallee(parent) || call?.kind !== SyntaxKind.CallExpression) return false
        const isHarmless = view(call).arguments!.every((arg) => this.#isHarmless(arg))
        for (const owner of owners) {
          const row = owner === undefined ? undefined : rowOf(owner, "instance", member)
          if (row === undefined || !(isHarmless || callsNothing(row))) return false
          // `xs.sort()` as a value is another name for it.
          if (row.facts.result.k === "operand" && outermost(call).parent?.kind !== SyntaxKind.ExpressionStatement) return false
        }
        return true
      }
      default:
        return false
    }
  }

  /** An argument that is no function which could get at the receiver: a list hands itself to a callback as the last argument. */
  #isHarmless(arg: Node): boolean {
    return this.shown(arg).every((value) => {
      if (value.k === "primitive") return true
      // `xs.map(Array)` gives lists that hold `xs`.
      if (value.k === "libraryFunction") return converts(value.ref.member)
      if (value.k === "library") return converts(value.owner)
      if (value.k !== "made") return false
      // A class cannot be called.
      if (value.shape !== "function") return true
      const { parameters } = view(value.at)
      return value.at.kind === SyntaxKind.ArrowFunction && parameters!.length <= 2 && parameters!.every(({ dotDotDotToken }) => dotDotDotToken === undefined)
    })
  }
}

const isNumeric = (value: Shown): value is Shown & { readonly k: "primitive" } => value.k === "primitive" && value.of !== "text" && value.of !== "symbol"
const isUpdate = (node: Node): boolean => [SyntaxKind.PlusPlusToken, SyntaxKind.MinusMinusToken].includes(view(node).operator as SyntaxKind.PlusPlusToken)
/** `({ v } = o)` */
const isShortTarget = (use: Node): boolean => use.parent?.kind === SyntaxKind.ShorthandPropertyAssignment && isAssignmentTarget(use.parent)
/** The name gets a value here. */
const isStoredInto = (use: Node): boolean => isShortTarget(use) || isAssignmentTarget(outermost(use)) || (outermost(use).parent !== undefined && isUpdate(outermost(use).parent!))
const isDecorated = (node: Node): boolean => hasModifier(node, SyntaxKind.Decorator)

/** The function that is called, constructed or run as a tag. */
function isCallee(access: Node): boolean {
  const at = outermost(access)
  const parent = at.parent as (Node & { readonly expression?: Node; readonly tag?: Node }) | undefined
  if (parent?.kind === SyntaxKind.TaggedTemplateExpression) return same(parent.tag, at)
  return (parent?.kind === SyntaxKind.CallExpression || parent?.kind === SyntaxKind.NewExpression) && same(parent.expression, at)
}

/** Other code writes a variable that a `namespace` exports without its name: it is a member of the object. */
function isInNamespace(declaration: Node): boolean {
  for (let at: Node | undefined = declaration; at !== undefined; at = at.parent) if (at.kind === SyntaxKind.ModuleDeclaration) return true
  return false
}

/** `return v` in the constructor itself. */
function returnsValue(constructor: Node): boolean {
  const queue = children(constructor)
  for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
    if (at.kind === SyntaxKind.ReturnStatement && view(at).expression !== undefined) return true
    if (!isFunctionLike(at) && !isClass(at)) pushAll(queue, children(at))
  }
  return false
}

/** The identifiers of a file by their text, types left out. */
function namesIn(file: SourceFile): ReadonlyMap<string, readonly Node[]> {
  const found = new Map<string, Node[]>()
  const queue = children(file)
  for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
    if (isType(at) || at.kind === SyntaxKind.InterfaceDeclaration || at.kind === SyntaxKind.TypeAliasDeclaration) continue
    if (at.kind === SyntaxKind.Identifier && !isMemberName(at)) {
      const text = textOf(at) ?? ""
      const list = found.get(text)
      if (list === undefined) found.set(text, [at])
      else list.push(at)
    }
    pushAll(queue, children(at))
  }
  return found
}
/** `m` of `o.m` and of `{ m: 1 }`. */
function isMemberName(name: Node): boolean {
  const parent = name.parent
  return (parent?.kind === SyntaxKind.PropertyAccessExpression || parent?.kind === SyntaxKind.PropertyAssignment) && same(view(parent).name, name)
}
