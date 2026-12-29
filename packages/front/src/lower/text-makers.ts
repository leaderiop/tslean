import { pushAll } from "@ts-lean/tsir"
import { CheckerPanicError, SyntaxKind } from "../tsapi.ts"
import type { Node, SourceFile } from "../tsapi.ts"
import { hasNoNewText, MEMBERS_OF_THE_REALM, HARMLESS_MEMBERS, GLOBALS } from "./text-harmless.ts"
import type { MovedToAConstructor } from "../compiler-options.ts"
import { isOfNode } from "./node-modules.ts"
import { children, isAssignmentTarget, isFunctionLike, outermost, same, storedInto, strip, textOf } from "./syntax-shape.ts"

/**
 * Where a program can get the text "constructor" from (T-P6-585, EL-COMP-005 §2.1). Three answers for each place of its code:
 *
 * - it makes the word: the source has it, or shows the texts and the function that give it. The reads under a key then refuse the state;
 * - it cannot make it, and `text-harmless.ts` or a rule here says why;
 * - it is open: everything else. The claims then rest on a condition that names the place.
 *
 * Not one value is followed. The question is asked of all code of the program at once, and the second answer rests on one fact that every
 * step keeps: no text of the program has the word in it. A part of such a text has it neither. So nothing but these can break it, and each is a place: a
 * text or a name in the source that has it, two texts that are put together so that it can stand across the seam, a function that gives new
 * letters, a text that the engine writes (the source of a function, a message), and what the host makes. What a caller or a package gives has no
 * place here; the condition says so.
 *
 * No answer "it cannot" rests on a type, for a cast can claim any.
 */
const WORD = "constructor"
/** The engine calls a function that `Error` has under this name with each error, and so with a message that it wrote, which can have the word. Where a program can get this name
 * from is the same question, so it is asked in the same way; the answer is never more than "open". */
const NAME_OF_A_HOOK = "prepareStackTrace"
const fold = (text: string): string => text.toUpperCase().toLowerCase()
/** A word in the text of a file, in any letters that {@link fold} makes into it. */
const inASource = (word: string): RegExp => new RegExp(word.replace("st", "(?:st|[\ufb05\ufb06])"), "giu")

/** How far into the word a text can have come at its end, one bit for each number of letters. */
type State = number
const START: State = 0
/** The whole word was there: a bit that the length of no word asked for here comes to. */
const DONE: State = 2 ** 30
const isDone = (state: State): boolean => (state & DONE) !== 0

/** What stands for a text that the source does not show: any text without the word, or one of the texts that the program writes. With the
 * first a place that never comes to the word cannot make it. With the second a place that does is shown to make it. */
type Unknown = "any" | "written"

type View = Node & {
  readonly expression?: Node
  readonly argumentExpression?: Node
  readonly arguments?: readonly Node[]
  readonly elements?: readonly Node[]
  readonly properties?: readonly Node[]
  readonly members?: readonly Node[]
  readonly name?: Node
  readonly propertyName?: Node
  readonly body?: Node
  readonly left?: Node
  readonly right?: Node
  readonly operatorToken?: Node
  readonly whenTrue?: Node
  readonly whenFalse?: Node
  readonly head?: Node
  readonly literal?: Node
  readonly initializer?: Node
  readonly variableDeclaration?: Node
  readonly modifiers?: readonly Node[]
  readonly templateSpans?: readonly Node[]
}
const view = (node: Node): View => node as View
/** A longer chain of names and calls is any text. */
const DEPTH = 50

export interface MakerFacts {
  /** What the `const` holds that a name names; `undefined`: it names something else. */
  readonly constantAt: (name: Node) => readonly Node[] | undefined
  /** The names that a key can be, by what the source writes; `undefined`: any. A number and a symbol name none. */
  readonly stringKeys: (key: Node) => readonly string[] | undefined
  /** The program does not declare the variable that the name names. */
  readonly isGlobal: (name: Node) => boolean
  /** The library of the language declares the member that the name names. */
  readonly isOfLibrary: (name: Node) => boolean
  /** The type of the node says that it is a function. Only for the answer that a place makes the word. */
  readonly isFunction: (node: Node) => boolean
  /** What the text of an import names is a file of code: one of the program, or one of a package. A file of the project that only declares can stand beside data. */
  readonly isOfCode: (name: Node) => boolean
  /** For what the compiler may write a constructor into a class. */
  readonly movedToAConstructor: ReadonlySet<MovedToAConstructor>
}

export interface TextPlaces {
  /** The source shows that the word is made here. */
  readonly made: readonly Node[]
  /** The source does not show that it is not. */
  readonly open: readonly Node[]
}
type Answer = "made" | "open" | "harmless"

/** A value that the source shows whole. */
interface Shown {
  readonly is: unknown
  /** Nothing can have changed it: it does not come out of a list or an object that has a name. */
  readonly isSure: boolean
}
const sure = (is: unknown): Shown => ({ is, isSure: true })

export class TextMakers {
  readonly #files: readonly SourceFile[]
  readonly #facts: MakerFacts
  #depth = 0
  /** The texts that the program writes. */
  readonly #written = new Set<string>()
  #hasSource = false
  /** The state after a node, by the node and the state before it. */
  readonly #known: Readonly<Record<Unknown, Map<Node, Map<State, State>>>> = { any: new Map(), written: new Map() }
  readonly #afterWritten = new Map<State, State>()
  readonly #shown = new Map<Node, Shown | undefined>()

  /** In small letters. */
  readonly #word: string
  /** After any text that does not have the word. */
  readonly #anywhere: State

  private constructor(files: readonly SourceFile[], facts: MakerFacts, word: string) {
    this.#files = files
    this.#facts = facts
    this.#word = fold(word)
    this.#anywhere = (1 << word.length) - 2
  }

  static find(files: readonly SourceFile[], facts: MakerFacts): TextPlaces {
    const { made, open } = new TextMakers(files, facts, WORD).#find()
    const hook = new TextMakers(files, facts, NAME_OF_A_HOOK).#find()
    return { made, open: [...new Set([...open, ...hook.made, ...hook.open])] }
  }

  #find(): TextPlaces {
    const nodes: Node[] = []
    const made: Node[] = []
    const open: Node[] = this.#files.flatMap((file) => functionsWith(file, inASource(this.#word)))
    this.#hasSource = open.length > 0
    for (const file of this.#files) {
      const queue = children(file)
      for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
        if (isNoCode(at)) continue
        nodes.push(at)
        if (TEXTS.has(at.kind)) this.#written.add(textOf(at) ?? "")
        pushAll(queue, children(at))
      }
    }
    for (const at of nodes) {
      const answer = this.#answer(at)
      if (answer !== "harmless") (answer === "made" ? made : open).push(at)
    }
    return { made, open }
  }

  #answer(at: Node): Answer {
    try {
      return this.#judge(at)
    } catch (error) {
      // What the checker does not say refuses (T-CHK-13).
      if (!(error instanceof CheckerPanicError)) throw error
      return "made"
    }
  }

  /** Every form of code has a line here or in {@link hasNoNewText}; one that has none is open. */
  #judge(at: Node): Answer {
    const text = textIn(at)
    if (text !== undefined && hasWord(text, this.#word)) return !isOnlyRead(at) ? "made" : isAccessed(at) && !isNoMoreThanAsked(outermost(at.parent!)) ? "open" : "harmless"
    if (text !== undefined && isLoaded(at)) return isOfNode(text) || LOADS_DATA.test(text) || !this.#facts.isOfCode(at) ? "open" : "harmless"
    if (this.#hasSource && turnedIntoText(at).some((from) => this.#facts.isFunction(from))) return "made"
    const shown = COMPUTES.has(at.kind) ? this.#computes(at) : undefined
    if (shown !== undefined && hasWord(shown.is, this.#word)) return "made"
    if (shown?.isSure === true && typeof shown.is !== "object") return "harmless"
    switch (at.kind) {
      case SyntaxKind.Identifier:
        return isVariable(at) && this.#facts.isGlobal(at) ? this.#global(at) : "harmless"
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression:
        return this.#access(at)
      case SyntaxKind.BindingElement: {
        const { propertyName, name } = view(at)
        return at.parent!.kind === SyntaxKind.ObjectBindingPattern ? this.#members(this.#namesOf(propertyName ?? name!), undefined) : "harmless"
      }
      case SyntaxKind.PropertyAssignment:
      case SyntaxKind.ShorthandPropertyAssignment:
        return isAssignmentTarget(at.parent!) ? this.#members(this.#namesOf(view(at).name!), undefined) : "harmless"
      case SyntaxKind.CallExpression:
        // A module whose name is not in sight, or that is loaded as something else than code.
        return view(at).expression!.kind === SyntaxKind.ImportKeyword && (textIn(view(at).arguments![0]!) === undefined || view(at).arguments!.length > 1) ? "open" : "harmless"
      case SyntaxKind.TemplateExpression:
        return this.#seam((unknown) => this.#after(START, at, unknown))
      case SyntaxKind.BinaryExpression:
        return ADDS.has(view(at).operatorToken!.kind) ? this.#seam((unknown) => this.#sum(START, at, unknown)) : "harmless"
      case SyntaxKind.CatchClause:
        // The engine writes a message such as "x is not a constructor", and throws it from any line.
        return view(at).variableDeclaration === undefined ? "harmless" : "open"
      case SyntaxKind.ClassDeclaration:
      case SyntaxKind.ClassExpression:
        return view(at).members!.some((member) => movedOf(member).some((what) => this.#facts.movedToAConstructor.has(what))) ? "open" : "harmless"
      default:
        // `new.target`; `import.meta` is of the host.
        if (at.kind === SyntaxKind.MetaProperty && textOf(view(at).name) === "target") return "harmless"
        return hasNoNewText(at.kind) ? "harmless" : "open"
    }
  }

  /** `globalThis` is one that has no line in {@link GLOBALS}. */
  #global(at: Node): Answer {
    const name = textOf(at)!
    const user = outermost(at).parent!
    const members = GLOBALS.get(name)
    if (name === "Promise") return isNoMoreThanAsked(outermost(at)) ? "harmless" : "open"
    if (members === "all") return "harmless"
    if (members?.has("*") === true) return "harmless"
    if (user.kind !== SyntaxKind.PropertyAccessExpression) return "open"
    const member = textOf(view(user).name)!
    if (members?.has(member) === true) return "harmless"
    const call = callOf(user)
    // `get` and `getOwnPropertyDescriptor` of `Reflect` read `k` of `o` as `o[k]` does.
    return name === "Reflect" && (member === "get" || member === GETS_DESCRIPTION) ? this.#readByCall(call) : "open"
  }

  #access(at: Node): Answer {
    const { expression, name, argumentExpression } = view(at)
    if (storedInto(at)) return "harmless"
    // What such an object gives is asked where its name stands.
    const from = strip(expression!)
    if (name !== undefined && from.kind === SyntaxKind.Identifier && typeof (GLOBALS.get(textOf(from)!) ?? "") !== "string" && this.#facts.isGlobal(from)) return "harmless"
    return this.#members(name === undefined ? this.#keysOf(argumentExpression!) : [textOf(name)!], at)
  }
  #readByCall(call: Node | undefined): Answer {
    const args = call === undefined ? [] : view(call).arguments!
    return args.length < 2 || args.some(isSpread) ? "open" : this.#members(this.#keysOf(args[1]!), undefined)
  }

  /** The names that a key can be; `undefined`: any. */
  #keysOf(key: Node): readonly string[] | undefined {
    const shown = this.#shows(key, "any")
    if (typeof shown?.is === "number") return []
    return shown === undefined ? this.#facts.stringKeys(key) : [String(shown.is)]
  }
  #namesOf(name: Node): readonly string[] | undefined {
    return name.kind === SyntaxKind.ComputedPropertyName ? this.#keysOf(view(name).expression!) : [textOf(name) ?? ""]
  }

  /** What a member under one of the names can do to texts, whatever it is read out of. `access`: where it is read, if by an access. */
  #members(names: readonly string[] | undefined, access: Node | undefined): Answer {
    if (names === undefined) return "open"
    const answers = names.map((name) => this.#member(name, access))
    return answers.find((answer) => answer === "made") ?? answers.find((answer) => answer === "open") ?? "harmless"
  }
  #member(name: string, access: Node | undefined): Answer {
    // The word itself is asked where it stands.
    if (HARMLESS_MEMBERS.has(name) || name === WORD) return "harmless"
    const call = access === undefined ? undefined : callOf(access)
    if (this.#isMadeBy(call)) return "harmless"
    const args = call === undefined ? undefined : view(call).arguments!
    const isPlain = args !== undefined && !args.some(isSpread)
    switch (name) {
      case "toString":
        // A number is given its base. The source of a function has its own place.
        if (isPlain && args.length === 0) return "harmless"
        return access !== undefined && isCalledByCall(access) ? "harmless" : "open"
      case "then":
        // The second function is given what was thrown.
        return isPlain && args.length < 2 ? "harmless" : "open"
      case GETS_DESCRIPTION:
        return this.#readByCall(call)
      case "for": {
        // The symbol of a method that `console` calls, and gives its `inspect`.
        const key = isPlain && args.length > 0 ? this.#shows(args[0]!, "any") : undefined
        return key === undefined || /inspect/i.test(String(key.is)) ? "open" : "harmless"
      }
      case "all":
      case "any":
      case "race":
      case "try":
        // What was thrown goes to the class that it is called on: to one of the program by `call`, but not here (see {@link isNoMoreThanAsked}).
        return call === undefined ? "open" : "harmless"
      case "join":
        if (isPlain) return args.length === 0 ? "harmless" : this.#joined(args[0]!)
        break
      case "repeat":
        // The word does not begin with letters that it ends with, so where the text three times has it, the text twice has it.
        if (isPlain) return this.#seam((unknown) => this.#twice(view(access!).expression!, unknown))
        break
      default:
    }
    if (PUTS_TOGETHER.has(name)) return isDone(this.#listed((state) => state)) ? "made" : "open"
    return MEMBERS_OF_THE_REALM.has(name) || (access !== undefined && view(access).name !== undefined && this.#facts.isOfLibrary(view(access).name!)) ? "open" : "harmless"
  }

  /** The call is one of the places itself, and is named once. */
  #isMadeBy(call: Node | undefined): boolean {
    const shown = call === undefined ? undefined : this.#computes(call)
    return shown !== undefined && hasWord(shown.is, this.#word)
  }

  #seam(after: (unknown: Unknown) => State): Answer {
    if (!isDone(after("any"))) return "harmless"
    return isDone(after("written")) ? "made" : "open"
  }
  #joined(by: Node): Answer {
    if (!isDone(this.#throughUnknown(this.#after(this.#anywhere, by, "any"), "any"))) return "harmless"
    return isDone(this.#listed((state) => this.#after(state, by, "written"))) ? "made" : "open"
  }
  /** The state after a list of texts that the program writes, in any order and number, with something `between` two of them. */
  #listed(between: (state: State) => State): State {
    let state = this.#throughUnknown(START, "written")
    for (;;) {
      const next = state | this.#throughUnknown(between(state), "written")
      if (next === state) return state
      state = next
    }
  }
  /** The state after a text that stands twice. */
  #twice(node: Node, unknown: Unknown): State {
    const at = strip(node)
    // Each of the values that a `const` can hold for itself: the text is the same both times.
    const held = this.#depth < DEPTH ? this.#facts.constantAt(at) : undefined
    if (held === undefined) return this.#after(this.#after(START, at, unknown), at, unknown)
    return this.#deeper(() => held.reduce((all, one) => all | this.#twice(one, unknown), START))
  }
  #deeper<T>(ask: () => T): T {
    this.#depth += 1
    try {
      return ask()
    } finally {
      this.#depth -= 1
    }
  }

  #throughUnknown(state: State, unknown: Unknown): State {
    // It can end a word that has begun.
    if (unknown === "any") return this.#anywhere | (state === START ? START : DONE)
    let after = this.#afterWritten.get(state)
    if (after === undefined) {
      after = [...this.#written].reduce((all, text) => all | through(this.#word, state, text), START)
      this.#afterWritten.set(state, after)
    }
    return after
  }
  /** The state after the value of `node` as a text. */
  #after(state: State, node: Node, unknown: Unknown): State {
    const at = strip(node)
    const known = this.#known[unknown].get(at) ?? new Map<State, State>()
    this.#known[unknown].set(at, known)
    const before = known.get(state)
    if (before !== undefined) return before
    // A value that is given itself is any text there.
    known.set(state, this.#throughUnknown(state, unknown))
    if (this.#depth <= DEPTH) known.set(state, this.#deeper(() => this.#follow(state, at, unknown)))
    return known.get(state)!
  }
  #follow(state: State, at: Node, unknown: Unknown): State {
    const shown = this.#shows(at, "any")
    if (shown !== undefined) return through(this.#word, state, String(shown.is))
    const { whenTrue, whenFalse, head, templateSpans, expression } = view(at)
    switch (at.kind) {
      case SyntaxKind.TemplateExpression:
        return templateSpans!.reduce((before, span) => through(this.#word, this.#after(before, view(span).expression!, unknown), textOf(view(span).literal) ?? ""), through(this.#word, state, textOf(head) ?? ""))
      case SyntaxKind.ConditionalExpression:
        return this.#after(state, whenTrue!, unknown) | this.#after(state, whenFalse!, unknown)
      case SyntaxKind.BinaryExpression:
        return isSum(at) ? this.#sum(state, at, unknown) : this.#throughUnknown(state, unknown)
      case SyntaxKind.Identifier:
      case SyntaxKind.CallExpression: {
        const values = at.kind === SyntaxKind.Identifier ? this.#facts.constantAt(at) : this.#resultsOf(strip(expression!))
        return values === undefined ? this.#throughUnknown(state, unknown) : values.reduce((all, one) => all | this.#after(state, one, unknown), START)
      }
      default:
        return this.#throughUnknown(state, unknown)
    }
  }
  #sum(state: State, sum: Node, unknown: Unknown): State {
    const parts: Node[] = []
    for (let at = sum; ; at = strip(view(at).left!)) {
      parts.push(view(at).right!)
      if (isSum(strip(view(at).left!))) continue
      parts.push(view(at).left!)
      return parts.reduceRight((before, part) => this.#after(before, part, unknown), state)
    }
  }

  /** What a call of a `const` gives that is an arrow function; `undefined`: something else. (A call that ends without a `return` gives
   * "undefined", and an `async` one "[object Promise]": neither ends the word nor is a part of it.) */
  #resultsOf(callee: Node): readonly Node[] | undefined {
    const values = this.#facts.constantAt(callee)?.map(strip)
    if (values?.every((value) => value.kind === SyntaxKind.ArrowFunction) !== true) return undefined
    return values.flatMap((value) => (view(value).body!.kind === SyntaxKind.Block ? returnedBy(view(value).body!) : [view(value).body!]))
  }

  // --- values that the source shows whole ----------------------------------

  /** The text or the number that the expression is, where literals, constants and pure functions of the library alone make it: `"jo" + "in"`,
   * `"JOIN".toLowerCase()`. For the answer "cannot" nothing can have changed it. */
  #shows(node: Node, unknown: Unknown): Shown | undefined {
    const value = this.#computes(node)
    return value === undefined || typeof value.is === "object" || (unknown === "any" && !value.isSure) ? undefined : value
  }
  #computes(node: Node): Shown | undefined {
    const at = strip(node)
    if (this.#shown.has(at)) return this.#shown.get(at)
    // While it is asked, and where it is given itself.
    this.#shown.set(at, undefined)
    const value = this.#depth > DEPTH ? undefined : this.#deeper(() => this.#compute(at))
    this.#shown.set(at, value)
    return value
  }
  #compute(at: Node): Shown | undefined {
    const { left, right, head, templateSpans, elements, properties, expression } = view(at)
    switch (at.kind) {
      case SyntaxKind.StringLiteral:
      case SyntaxKind.NoSubstitutionTemplateLiteral:
        return sure(textOf(at) ?? "")
      case SyntaxKind.NumericLiteral:
        return sure(Number(textOf(at)))
      case SyntaxKind.BigIntLiteral:
        return sure(BigInt(textOf(at)!.replace(/n$/, "")))
      case SyntaxKind.Identifier: {
        const values = this.#facts.constantAt(at)
        const value = values?.length === 1 ? this.#computes(values[0]!) : undefined
        return value !== undefined && typeof value.is === "object" ? { is: value.is, isSure: false } : value
      }
      case SyntaxKind.TemplateExpression:
        return this.#combined(templateSpans!.map((span) => view(span).expression!), (parts) => (textOf(head) ?? "") + parts.map((part, i) => String(part) + (textOf(view(templateSpans![i]!).literal) ?? "")).join(""))
      case SyntaxKind.BinaryExpression: {
        const sum = isSum(at) ? this.#combined([left!, right!], ([a, b]) => (typeof a === "string" || typeof b === "string" ? String(a) + String(b) : undefined)) : undefined
        return sum?.is === undefined ? undefined : sum
      }
      case SyntaxKind.ArrayLiteralExpression:
        return this.#combined(elements!, (values) => values, true)
      case SyntaxKind.ObjectLiteralExpression: {
        // (`__proto__: x` sets the prototype.)
        const isPlain = properties!.every((property) => property.kind === SyntaxKind.PropertyAssignment && view(property).name!.kind !== SyntaxKind.ComputedPropertyName && textOf(view(property).name) !== "__proto__")
        return isPlain ? this.#combined(properties!.map((property) => view(property).initializer!), (values) => Object.fromEntries(values.map((value, i) => [textOf(view(properties![i]!).name) ?? "", value])), true) : undefined
      }
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression: {
        const [key, from] = [this.#memberOf(at), this.#computes(expression!)]
        if (key === undefined || from === undefined || !isPlainValue(from.is) || !Object.hasOwn(Object(from.is) as object, String(key.is))) return undefined
        return { is: (from.is as Record<string, unknown>)[String(key.is)], isSure: key.isSure && from.isSure }
      }
      case SyntaxKind.CallExpression:
        return this.#calls(at)
      default:
        return undefined
    }
  }
  /** What `of` makes of the values of the parts, each of them a text or a number; `whole`: or a list or an object. */
  #combined(parts: readonly Node[], of: (values: readonly unknown[]) => unknown, whole = false): Shown | undefined {
    const values = parts.map((part) => (whole ? this.#computes(part) : this.#shows(part, "written")))
    return values.every((value) => value !== undefined) ? { is: of(values.map(({ is }) => is)), isSure: values.every(({ isSure }) => isSure) } : undefined
  }
  #memberOf(access: Node): Shown | undefined {
    const { name, argumentExpression } = view(access)
    return name === undefined ? this.#shows(argumentExpression!, "written") : sure(textOf(name))
  }
  #calls(call: Node): Shown | undefined {
    const args = this.#combined(view(call).arguments!, (values) => values, true)
    const callee = strip(view(call).expression!)
    if (args === undefined) return undefined
    const values = args.is as readonly unknown[]
    // The program can have put a function of its own there.
    const run = (method: unknown, owner: unknown): Shown | undefined => {
      if (typeof method !== "function" || !isShort(owner, values)) return undefined
      try {
        return { is: Reflect.apply(method, owner, values) as unknown, isSure: false }
      } catch {
        return undefined
      }
    }
    if (callee.kind === SyntaxKind.Identifier) return this.#facts.isGlobal(callee) ? run(PURE.get(textOf(callee)!), undefined) : undefined
    if (callee.kind !== SyntaxKind.PropertyAccessExpression && callee.kind !== SyntaxKind.ElementAccessExpression) return undefined
    const key = this.#memberOf(callee)
    const from = strip(view(callee).expression!)
    if (key === undefined) return undefined
    if (from.kind === SyntaxKind.Identifier && this.#facts.isGlobal(from)) return run(PURE.get(`${textOf(from)}.${String(key.is)}`), String)
    const owner = this.#computes(from)
    const isBuiltIn = owner !== undefined && isPlainValue(owner.is) && (typeof owner.is !== "object" || Array.isArray(owner.is)) && PURE_METHODS.has(String(key.is))
    return isBuiltIn ? run((Object(owner.is) as Record<string, unknown>)[String(key.is)], owner.is) : undefined
  }
}

// --- functions of the library that are run here ----------------------------

const PURE: ReadonlyMap<string, (...args: never[]) => unknown> = new Map<string, (...args: never[]) => unknown>([
  ["decodeURI", decodeURI], ["decodeURIComponent", decodeURIComponent], ["atob", atob], ["btoa", btoa], ["String", String],
  ["String.fromCharCode", String.fromCharCode], ["String.fromCodePoint", String.fromCodePoint], ["JSON.parse", (text: string) => JSON.parse(text) as unknown], ["Object.keys", Object.keys],
])
const PURE_METHODS: ReadonlySet<string> = new Set([
  "at", "charAt", "concat", "join", "normalize", "padEnd", "padStart", "repeat", "replace", "replaceAll", "slice", "split", "substring", "toLowerCase", "toString", "toUpperCase", "trim",
])
/** A longer text is not computed: the place is judged as one that the source does not show. */
const LONGEST = 100_000

const isPlainValue = (value: unknown): boolean => value !== null && value !== undefined && typeof value !== "function"
/** The call gives no long text: `repeat(n)`, `padEnd(n)`. */
function isShort(owner: unknown, args: readonly unknown[]): boolean {
  const length = typeof owner === "string" ? owner.length : 1
  return args.every((arg) => typeof arg !== "number" || arg * length <= LONGEST)
}

function hasWord(value: unknown, word: string): boolean {
  if (typeof value === "string") return fold(value).includes(word)
  return typeof value === "object" && value !== null && Object.entries(value).some(([name, member]) => hasWord(name, word) || hasWord(member, word))
}

function through(word: string, state: State, text: string): State {
  let at = state & ~DONE
  let done = state & DONE
  for (const letter of fold(text)) {
    let next = 0
    for (let n = 0; n < word.length; n++) if ((n === 0 || (at & (1 << n)) !== 0) && word[n] === letter) next |= 1 << (n + 1)
    if ((next & (1 << word.length)) !== 0) done = DONE
    at = next
  }
  return at | done
}

// --- the shape of the code -------------------------------------------------

/** They put texts together that they are given. */
const PUTS_TOGETHER: ReadonlySet<string> = new Set(["concat", "join", "padEnd", "padStart", "raw", "repeat", "replace", "replaceAll"])
const GETS_DESCRIPTION = "getOwnPropertyDescriptor"
const TEXTS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.TemplateHead, SyntaxKind.TemplateMiddle, SyntaxKind.TemplateTail])
/** An expression of these kinds can be a text that no other place has. */
const COMPUTES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.CallExpression, SyntaxKind.PropertyAccessExpression, SyntaxKind.ElementAccessExpression, SyntaxKind.TemplateExpression, SyntaxKind.BinaryExpression])
const ADDS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.PlusToken, SyntaxKind.PlusEqualsToken])
const isSum = (node: Node | undefined): boolean => node?.kind === SyntaxKind.BinaryExpression && view(node).operatorToken!.kind === SyntaxKind.PlusToken
const isSpread = (node: Node): boolean => node.kind === SyntaxKind.SpreadElement
/** What a member of a class has that an older target does not know. */
const movedOf = (member: Node): readonly MovedToAConstructor[] => [
  ...(member.kind === SyntaxKind.PropertyDeclaration ? ["field" as const] : []),
  ...(view(member).name?.kind === SyntaxKind.PrivateIdentifier ? ["private" as const] : []),
  ...(view(member).modifiers?.some(({ kind }) => kind === SyntaxKind.Decorator) === true ? ["decorator" as const] : []),
]

/** The call `x.m(…)` of the access `x.m`. */
function callOf(access: Node): Node | undefined {
  const callee = outermost(access)
  const { parent } = callee
  return parent?.kind === SyntaxKind.CallExpression && same(view(parent).expression, callee) ? parent : undefined
}
/** `Object.prototype.toString.call(x)`, which gives the function no argument. */
function isCalledByCall(access: Node): boolean {
  const { parent } = outermost(access)
  const call = parent?.kind === SyntaxKind.PropertyAccessExpression && textOf(view(parent).name) === "call" ? callOf(parent) : undefined
  return call !== undefined && view(call).arguments!.length < 2 && !view(call).arguments!.some(isSpread)
}

/** The innermost functions and classes of the file whose source has the word: a program can turn each into a text. */
function functionsWith(file: SourceFile, word: RegExp): readonly Node[] {
  const found = new Set<Node>()
  for (const { index } of file.text.matchAll(word)) {
    let holder: Node | undefined
    // (A comment that stands before a function is no part of its source.)
    for (let at: Node | undefined = file; at !== undefined; at = children(at).find(({ pos, end }) => pos <= index && index < end)) {
      if (at.getStart(file) <= index && ((isFunctionLike(at) && at.kind !== SyntaxKind.Constructor && at.kind !== SyntaxKind.ClassStaticBlockDeclaration) || at.kind === SyntaxKind.ClassDeclaration || at.kind === SyntaxKind.ClassExpression)) holder = at
    }
    if (holder !== undefined) found.add(holder)
  }
  return [...found]
}

/** The values that `at` turns into a text. */
function turnedIntoText(at: Node): readonly Node[] {
  const { templateSpans, operatorToken, left, right, expression, arguments: args } = view(at)
  if (at.kind === SyntaxKind.TemplateExpression) return templateSpans!.map((span) => view(span).expression!)
  if (at.kind === SyntaxKind.BinaryExpression && ADDS.has(operatorToken!.kind)) return [left!, right!]
  if (at.kind !== SyntaxKind.CallExpression) return []
  const callee = strip(expression!)
  if (callee.kind !== SyntaxKind.PropertyAccessExpression) return textOf(callee) === "String" ? args!.slice(0, 1) : []
  return textOf(view(callee).name) === "toString" ? [view(callee).expression!] : []
}

/** `at` is `x.constructor` or `Promise`, and what it names is only called or compared, or one of its members is read: nobody else is given it. A program that has `Promise` can
 * put it before a function of its own, whose `try` then hands that function what was thrown. */
function isNoMoreThanAsked(at: Node): boolean {
  const { parent } = at
  switch (parent?.kind) {
    case SyntaxKind.PropertyAccessExpression:
    case SyntaxKind.ElementAccessExpression:
      return isMemberOfAClass(view(parent).name ?? strip(view(parent).argumentExpression!))
    case SyntaxKind.NewExpression:
      return same(view(parent).expression, at)
    case SyntaxKind.BinaryExpression:
      // On its left the other side can be given it (`Symbol.hasInstance`).
      return COMPARES.has(view(parent).operatorToken!.kind) || (view(parent).operatorToken!.kind === SyntaxKind.InstanceOfKeyword && same(view(parent).right, at))
    default:
      return parent?.kind === SyntaxKind.TypeOfExpression
  }
}
const COMPARES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.EqualsEqualsToken, SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken])
/** The member that is read under `name` is not the class itself, as `valueOf()` is, nor a text of it. */
function isMemberOfAClass(name: Node): boolean {
  // A name in brackets is a variable.
  const text = isAccessed(name) || name.kind === SyntaxKind.StringLiteral ? textOf(name)! : undefined
  return text !== undefined && CLASS_MEMBERS.has(text)
}
const CLASS_MEMBERS: ReadonlySet<string> = new Set(["all", "allSettled", "any", "length", "name", "prototype", "race", "reject", "resolve", "try", "withResolvers"])
/** A file of data; a name that `package.json` gives to any file or to a library of Node. */
const LOADS_DATA = /\.(?:json|wasm|node)$|^data:|^#/i

/** The name gives nobody a text: `x.name` reads under it, `name.x` and `const x = name` read a variable, and `const name = 1` makes one. (An assignment of a function to it stands by itself.) */
function isOnlyRead(name: Node): boolean {
  const { parent } = name
  if (isAccessed(name)) {
    const access = outermost(parent!)
    return !isAssignmentTarget(access) && access.parent?.kind !== SyntaxKind.PrefixUnaryExpression && access.parent?.kind !== SyntaxKind.PostfixUnaryExpression
  }
  if (name.kind !== SyntaxKind.Identifier) return false
  if (parent?.kind === SyntaxKind.PropertyAccessExpression) return true
  // A function takes the name of its variable, and an object has the names that a module exports.
  if (parent?.kind !== SyntaxKind.VariableDeclaration) return false
  const { initializer } = view(parent)
  return initializer !== undefined && !NAMED.has(strip(initializer).kind) && view(parent.parent!.parent!).modifiers === undefined
}
const NAMED: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ArrowFunction, SyntaxKind.FunctionExpression, SyntaxKind.ClassExpression])

/** What the `return` statements of a function give, and those of the functions in it. */
function returnedBy(block: Node): readonly Node[] {
  const found: Node[] = []
  const queue = [block]
  for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
    if (at.kind === SyntaxKind.ReturnStatement) pushAll(found, children(at))
    else pushAll(queue, children(at))
  }
  return found
}

/** A type. */
const isNoCode = (at: Node): boolean =>
  (at.kind >= SyntaxKind.FirstTypeNode && at.kind <= SyntaxKind.LastTypeNode) || at.kind === SyntaxKind.InterfaceDeclaration || at.kind === SyntaxKind.TypeAliasDeclaration || at.kind === SyntaxKind.TypeParameter

/** A text of the source, or a name: a program can ask for the names of its members and of its functions. */
function textIn(at: Node): string | undefined {
  switch (at.kind) {
    case SyntaxKind.StringLiteral:
    case SyntaxKind.NoSubstitutionTemplateLiteral:
    case SyntaxKind.TemplateHead:
    case SyntaxKind.TemplateMiddle:
    case SyntaxKind.TemplateTail:
    case SyntaxKind.RegularExpressionLiteral:
    case SyntaxKind.Identifier:
    case SyntaxKind.PrivateIdentifier:
    case SyntaxKind.JsxText:
      return textOf(at)
    default:
      return undefined
  }
}

/** `x.name`. */
const isAccessed = (name: Node): boolean => name.parent?.kind === SyntaxKind.PropertyAccessExpression && same(view(name.parent).name, name)
/** The name stands for a variable. What is declared here is named here, too, and `{ name: 1 }` names a member. */
function isVariable(name: Node): boolean {
  const { parent } = name
  if (parent?.kind === SyntaxKind.ShorthandPropertyAssignment) return !isAssignmentTarget(parent.parent!)
  return !(same(view(parent!).name, name) || same(view(parent!).propertyName, name))
}

/** The text names a module that an import loads (`require` is a global of the host): the library of Node puts texts together in many ways, and a file of data
 * can have the word. */
function isLoaded(text: Node): boolean {
  const { parent } = text
  const { expression } = view(parent!)
  return parent?.kind === SyntaxKind.ImportDeclaration || parent?.kind === SyntaxKind.ExportDeclaration || parent?.kind === SyntaxKind.ExternalModuleReference ||
    (parent?.kind === SyntaxKind.CallExpression && expression!.kind === SyntaxKind.ImportKeyword)
}
