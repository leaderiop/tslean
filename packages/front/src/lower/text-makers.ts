import { pushAll } from "@ts-lean/tsir"
import { SyntaxKind } from "../tsapi.ts"
import type { Node, SourceFile } from "../tsapi.ts"
import { isOfNode } from "./node-modules.ts"
import { children, isAssignmentTarget, isFunctionLike, outermost, same, strip, textOf } from "./syntax-shape.ts"

/**
 * Whether the program can make the text "constructor" itself (T-P6-585, EL-COMP-005 §2.1).
 *
 * A read under a key that the source does not show can give the built-in Function only where the key is that text. If no code of the program
 * can make it, a caller, a package or the host has given it, and the read is a condition of the claims.
 *
 * Not one value is followed. The question is asked of all code of the program at once, and the answer rests on one fact that every step
 * keeps: no text of the program has the word in it. A part of such a text has it neither, so only these can break it: a text or a name in
 * the source that has it, two texts that are put together so that it can stand across the seam, and a function of the library that gives new
 * letters. The last are found by their names, wherever they stand: to call one, code has to name it.
 *
 * Two texts are not seen, since the engine writes them: the source of a function and the message of an error.
 */
const WORD = "constructor"

/** The functions of the library that can give the word where nothing that they are given has it. `join`, `replace`, `repeat` and `toString`
 * are among them, but for the calls that {@link TextMakers.isHarmless} knows. */
export const MAKERS: ReadonlySet<string> = new Set([
  // They put texts together.
  "join", "concat", "ListFormat", "padStart", "padEnd", "repeat", "replace", "replaceAll", "raw",
  // They read a text as the writing of another one, or a number as letters.
  "toString", "normalize", "fromCharCode", "fromCodePoint", "decodeURI", "decodeURIComponent", "unescape", "atob", "btoa", "TextDecoder", "Buffer",
  // They give the names of what the library holds.
  "getOwnPropertyNames", "getOwnPropertyDescriptors", "ownKeys",
])

/** The globals of the host that give no text made of what they are given, and not the global object, out of which a name that the source
 * shows somewhere (`eval`) is enough. Every other global that is not of the language counts. */
const HARMLESS_OF_HOST: ReadonlySet<string> = new Set([
  "console", "crypto", "performance", "setTimeout", "setInterval", "setImmediate", "clearTimeout", "clearInterval", "clearImmediate", "queueMicrotask", "structuredClone",
  "AbortController", "AbortSignal", "TextEncoder",
])

/** How far into the word a text can have come at its end, one bit for each number of letters. */
type State = number
const START: State = 0
const DONE = 1 << WORD.length
/** After any text that does not have the word. */
const ANYWHERE: State = DONE - 2
const fold = (text: string): string => text.toUpperCase().toLowerCase()

function through(state: State, text: string): State {
  let at = state
  let done = 0
  for (const letter of fold(text)) {
    let next = 0
    for (let n = 0; n < WORD.length; n++) if ((n === 0 || (at & (1 << n)) !== 0) && WORD[n] === letter) next |= 1 << (n + 1)
    done |= next & DONE
    at = next & ~DONE
  }
  return at | done | (state & DONE)
}
/** Any text without the word: it can end one that has begun. */
const throughAny = (state: State): State => ANYWHERE | (state === START ? 0 : DONE)

type View = Node & {
  readonly expression?: Node
  readonly arguments?: readonly Node[]
  readonly name?: Node
  readonly propertyName?: Node
  readonly body?: Node
  readonly left?: Node
  readonly right?: Node
  readonly operatorToken?: Node
  readonly whenTrue?: Node
  readonly whenFalse?: Node
  readonly head?: Node
  readonly attributes?: Node
  readonly literal?: Node
  readonly templateSpans?: readonly Node[]
}
const view = (node: Node): View => node as View
/** A longer chain of names and calls is any text. */
const DEPTH = 50

export interface MakerFacts {
  /** What the `const` holds that a name names; `undefined`: it names something else. */
  readonly constantAt: (name: Node) => readonly Node[] | undefined
  /** The name is a global that neither the program nor the library of the language declares. */
  readonly isOfHost: (name: Node) => boolean
}

export class TextMakers {
  readonly #files: readonly SourceFile[]
  readonly #facts: MakerFacts
  /** The first and the last letters of the word in the source: `x.repeat(2)` needs one of them in one text. */
  #hasHalf = false
  #depth = 0
  /** The state after a node, by the node and the state before it. */
  readonly #known = new Map<Node, Map<State, State>>()

  constructor(files: readonly SourceFile[], facts: MakerFacts) {
    this.#files = files
    this.#facts = facts
  }

  /** The places of the program that can make the word, or that hand on the global object. */
  find(): readonly Node[] {
    const nodes: Node[] = []
    for (const file of this.#files) {
      const queue = children(file)
      for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
        if (isNoCode(at)) continue
        nodes.push(at)
        pushAll(queue, children(at))
      }
    }
    this.#hasHalf = nodes.some((at) => /constr|ructor/.test(fold(textIn(at) ?? "")))
    return nodes.filter((at) => this.#makes(at))
  }

  #makes(at: Node): boolean {
    const text = textIn(at)
    // `x.constructor` reads under the name and gives nobody the name.
    if (text !== undefined && (fold(text).includes(WORD) || hasEscape(text))) return !isAccessed(at)
    if (text !== undefined && MAKERS.has(text) && isMember(at, text)) return !this.#isHarmless(at, text)
    if (text !== undefined && isLoaded(at)) return isOfNode(text) || /\.json$|^data:/i.test(text) || view(at.parent!).attributes !== undefined || (view(at.parent!).arguments?.length ?? 0) > 1
    if (text !== undefined && at.kind === SyntaxKind.Identifier) return isGlobalName(at) && !HARMLESS_OF_HOST.has(text) && this.#facts.isOfHost(at)
    if (at.kind === SyntaxKind.TemplateExpression) return (this.#after(START, at) & DONE) !== 0
    // A sum in a sum is judged with it.
    const whole = at.kind === SyntaxKind.BinaryExpression && ADDS.has(view(at).operatorToken!.kind) && !isSum(outermost(at).parent)
    return whole && (this.#sum(START, at) & DONE) !== 0
  }

  /** The name of a maker stands in a call that cannot make the word. */
  #isHarmless(name: Node, text: string): boolean {
    const access = name.parent
    if (access?.kind !== SyntaxKind.PropertyAccessExpression || !same(view(access).name, name)) return false
    const callee = outermost(access)
    const call = callee.parent
    if (call === undefined) return false
    const args = call.kind === SyntaxKind.CallExpression && same(view(call).expression, callee) ? view(call).arguments! : undefined
    const between = (text: Node): boolean => (throughAny(this.#after(ANYWHERE, text)) & DONE) === 0
    switch (text) {
      case "toString":
        // `Object.prototype.toString.call(x)`: a number is given its base by a second argument.
        return args === undefined ? textOf(view(call).name) === "call" && view(outermost(call).parent!).arguments?.length === 1 : args.length === 0
      case "join":
        return args !== undefined && (args.length === 0 || between(args[0]!))
      case "repeat":
        // The word is no text twice, so its first or its last six letters are in the text that is repeated.
        return args !== undefined && !this.#hasHalf
      default:
        return false
    }
  }

  /** The state after the value of `node` as a text. */
  #after(state: State, node: Node): State {
    const at = strip(node)
    const known = this.#known.get(at) ?? new Map<State, State>()
    this.#known.set(at, known)
    const found = known.get(state) ?? this.#follow(state, at)
    known.set(state, found)
    return found
  }
  #follow(state: State, at: Node): State {
    const { whenTrue, whenFalse, head, templateSpans } = view(at)
    if (this.#depth > DEPTH) return throughAny(state)
    this.#depth += 1
    try {
      switch (at.kind) {
        case SyntaxKind.StringLiteral:
        case SyntaxKind.NoSubstitutionTemplateLiteral:
        case SyntaxKind.NumericLiteral:
          return through(state, textOf(at) ?? "")
        case SyntaxKind.TemplateExpression:
          return templateSpans!.reduce((before, span) => through(this.#after(before, view(span).expression!), textOf(view(span).literal) ?? ""), through(state, textOf(head) ?? ""))
        case SyntaxKind.ConditionalExpression:
          return this.#after(state, whenTrue!) | this.#after(state, whenFalse!)
        case SyntaxKind.BinaryExpression:
          return isSum(at) ? this.#sum(state, at) : throughAny(state)
        case SyntaxKind.Identifier:
        case SyntaxKind.CallExpression: {
          const values = at.kind === SyntaxKind.Identifier ? this.#facts.constantAt(at) : this.#resultsOf(strip(view(at).expression!))
          return values === undefined ? throughAny(state) : values.reduce((all, value) => all | this.#after(state, value), START)
        }
        default:
          return throughAny(state)
      }
    } finally {
      this.#depth -= 1
    }
  }
  #sum(state: State, sum: Node): State {
    const parts: Node[] = []
    for (let at = sum; ; at = strip(view(at).left!)) {
      parts.push(view(at).right!)
      if (isSum(strip(view(at).left!))) continue
      parts.push(view(at).left!)
      return parts.reduceRight((before, part) => this.#after(before, part), state)
    }
  }

  /** What a call of a `const` gives that is an arrow function; `undefined`: something else. (A call that ends without a `return` gives
   * "undefined", which neither ends the word nor is a part of it.) */
  #resultsOf(callee: Node): readonly Node[] | undefined {
    const values = this.#facts.constantAt(callee)?.map(strip)
    if (values?.every((value) => value.kind === SyntaxKind.ArrowFunction) !== true) return undefined
    return values.flatMap((value) => (view(value).body!.kind === SyntaxKind.Block ? returnedBy(view(value).body!) : [view(value).body!]))
  }
}

const ADDS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.PlusToken, SyntaxKind.PlusEqualsToken])
const isSum = (node: Node | undefined): boolean => node?.kind === SyntaxKind.BinaryExpression && view(node).operatorToken!.kind === SyntaxKind.PlusToken

/** The name can lead to the function of the library: it stands in a text, in an access or in a pattern, or is the name of a global. */
function isMember(at: Node, name: string): boolean {
  const { parent } = at
  if (at.kind !== SyntaxKind.Identifier || name in globalThis) return true
  if (isAccessed(at)) return true
  switch (parent?.kind) {
    case SyntaxKind.BindingElement:
      return same(view(parent).propertyName ?? view(parent).name, at)
    case SyntaxKind.PropertyAssignment:
    case SyntaxKind.ShorthandPropertyAssignment:
      return same(view(parent).name, at) && isAssignmentTarget(outermost(parent.parent!))
    default:
      return false
  }
}

/** `\u0063` in a text is a letter to `JSON.parse`. */
const hasEscape = (text: string): boolean =>
  /\\(?:$|u(?!\{|[0-9a-f]{4}))/i.test(text) || [...text.matchAll(/\\u([0-9a-f]{4})/gi)].some(([, code]) => [...fold(String.fromCharCode(parseInt(code!, 16)))].some((letter) => WORD.includes(letter)))

/** What the `return` statements of a function give, those of the functions in it left out. */
function returnedBy(block: Node): readonly Node[] {
  const found: Node[] = []
  const queue = [block]
  for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
    if (isFunctionLike(at)) continue
    if (at.kind === SyntaxKind.ReturnStatement) pushAll(found, children(at))
    else pushAll(queue, children(at))
  }
  return found
}

/** A type. */
const isNoCode = (at: Node): boolean =>
  (at.kind >= SyntaxKind.FirstTypeNode && at.kind <= SyntaxKind.LastTypeNode && at.kind !== SyntaxKind.ExpressionWithTypeArguments) ||
  at.kind === SyntaxKind.InterfaceDeclaration || at.kind === SyntaxKind.TypeAliasDeclaration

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
/** The name stands for a variable, or for a member of the global object. (`window` counts itself.) */
function isGlobalName(name: Node): boolean {
  const { parent } = name
  if (isAccessed(name)) return textOf(strip(view(parent!).expression!)) === "globalThis"
  // What is declared here is named here, too, and `{ name: 1 }` names a member.
  return parent?.kind === SyntaxKind.ShorthandPropertyAssignment || !(same(view(parent!).name, name) || same(view(parent!).propertyName, name))
}

/** The text names a module that an import, an `import()` or a `require` loads: the library of Node puts texts together in many ways, and a file of data
 * can have the word. */
function isLoaded(text: Node): boolean {
  const { parent } = text
  const { expression } = view(parent!)
  return parent?.kind === SyntaxKind.ImportDeclaration || parent?.kind === SyntaxKind.ExportDeclaration || parent?.kind === SyntaxKind.ExternalModuleReference ||
    (parent?.kind === SyntaxKind.CallExpression && (expression!.kind === SyntaxKind.ImportKeyword || textOf(expression) === "require"))
}
