import { pushAll } from "@ts-lean/tsir"
import { CheckerPanicError, SyntaxKind, bindingKind } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { children, handedOn, outermost, same, storedInto, strip, takesAFunction, textOf } from "./syntax-shape.ts"

/**
 * Function out of a key nobody knows (T-P6-461, EL-COMP-005 §2.1).
 *
 * `h[c]` can be the class of `h`, where `c` is "constructor" at run time, and what the same name reads out of a class is Function. A call
 * of that with a text builds code, which can import a module and change what it exports.
 *
 * So a read under such a key counts as any code as soon as its value goes on. Where it goes is not asked, nor what it is read out of, nor
 * is a type believed: a cast, an overload, `Object.setPrototypeOf`, `Object.defineProperty` and more make a function look like anything.
 * One fact of the run ends it: `typeof v === "string"` holds where the value is used.
 */
export interface ScanFacts {
  /** The names a key can be; `undefined`: any. */
  readonly stringKeys: (key: Node) => readonly string[] | undefined
  readonly variableOf: (name: Node) => Node | undefined
  /** What a call reads out of its first argument under a key nobody knows: the member (`Reflect.get`), or what describes one or all of them
   * (`Object.getOwnPropertyDescriptor`, `Object.getOwnPropertyDescriptors`). `undefined`: it is no such call. */
  readonly readByCall: (call: Node) => "member" | "description" | undefined
  /** The member that `access` reads calls what it is read out of (`call`, `apply`, `bind`), or gives it back (`valueOf`). */
  readonly handsOnItsReceiver: (access: Node) => boolean
}

export class KeyReads {
  private readonly facts: ScanFacts

  constructor(facts: ScanFacts) {
    this.facts = facts
  }

  /** The reads in the code of `root` that can give Function to other code. */
  find(root: Node): readonly Node[] {
    const found: Node[] = []
    const queue = [root]
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      const read = this.readAt(node)
      // The member stands in its description, so every read out of that hands it on.
      if (read !== undefined && this.goesOn(node, read === "member" ? this.facts.handsOnItsReceiver : () => true)) found.push(node)
      pushAll(queue, children(node))
    }
    return found
  }

  /** `o[k]` in each way to write it (T-P6-497). */
  private readAt(node: Node): "member" | "description" | undefined {
    if (node.kind === SyntaxKind.CallExpression) return this.facts.readByCall(node)
    if (node.kind !== SyntaxKind.ElementAccessExpression || storedInto(node)) return undefined
    return this.facts.stringKeys(strip((node as unknown as { readonly argumentExpression: Node }).argumentExpression)) === undefined ? "member" : undefined
  }

  /** The value is handed to something: not where it ends in an operator, a test or a template, or where a member is read out of it. Function
   * is called through a member, too: `f.call(null, code)`. (`f.constructor` builds code by itself: `buildsCode`.) */
  private goesOn(value: Node, handsOnItsReceiver: (access: Node) => boolean): boolean {
    const parent = outermost(value).parent as unknown as (Node & { readonly name?: Node }) | undefined
    // A method that the program puts on the value gets it as `this`: `d[k].m = f`, whoever calls it.
    if (!handedOn(value, (access) => takesAFunction(access) || handsOnItsReceiver(access))) return false
    // `const v = d[k]`: the uses of `v` say it.
    if (parent?.kind !== SyntaxKind.VariableDeclaration || parent.name?.kind !== SyntaxKind.Identifier) return true
    const uses = this.usesOf(parent)
    return uses === undefined || uses.some((use) => !isChecked(use, blockOf(parent)) && this.goesOn(use, handsOnItsReceiver))
  }

  /** Where a `const` of a block is read; `undefined`: other files can read it, it is no `const`, or it stands in the head of a loop, where a
   * test before the loop can be one of another variable with its name. */
  private usesOf(declaration: Node): readonly Node[] | undefined {
    const list = declaration.parent as Node
    const block = blockOf(declaration)
    if (bindingKind(list) !== "const" || list.parent?.kind !== SyntaxKind.VariableStatement || block.kind !== SyntaxKind.Block) return undefined
    const name = (declaration as unknown as { readonly name: Node }).name
    const uses: Node[] = []
    const queue: Node[] = [block]
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      pushAll(queue, children(at))
      if (at.kind !== SyntaxKind.Identifier || textOf(at) !== textOf(name) || same(at, name)) continue
      // `{ v }` names the member and reads the variable.
      if (at.parent?.kind === SyntaxKind.ShorthandPropertyAssignment) uses.push(at)
      else if (this.isUseOf(at, declaration)) uses.push(at)
    }
    return uses
  }

  private isUseOf(name: Node, declaration: Node): boolean {
    try {
      return same(this.facts.variableOf(name), declaration)
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      return true
    }
  }
}

/** The block or the file that holds the statement of a variable. */
const blockOf = (declaration: Node): Node => (declaration.parent?.parent?.parent ?? declaration) as Node

/** `typeof v === "string"` was true on the way to this use of a `const v`. That is a fact of the run and no type that is believed. */
function isChecked(use: Node, block: Node): boolean {
  const name = textOf(use)
  for (let at = use; at.parent !== undefined; at = at.parent) {
    const parent = at.parent
    const view = parent as unknown as { readonly condition: Node; readonly whenTrue?: Node; readonly thenStatement?: Node; readonly expression: Node; readonly left: Node; readonly right: Node; readonly operatorToken: Node; readonly name?: Node }
    // A function declaration can be called before the line that tests.
    if (parent.kind === SyntaxKind.FunctionDeclaration) return false
    if (parent.kind === SyntaxKind.ConditionalExpression && !same(view.condition, at)) {
      if (tests(view.condition, name, same(view.whenTrue, at))) return true
    } else if (parent.kind === SyntaxKind.IfStatement && !same(view.expression, at)) {
      if (tests(view.expression, name, same(view.thenStatement, at))) return true
    } else if (parent.kind === SyntaxKind.BinaryExpression && same(view.right, at)) {
      const op = view.operatorToken.kind
      if ((op === SyntaxKind.AmpersandAmpersandToken || op === SyntaxKind.BarBarToken) && tests(view.left, name, op === SyntaxKind.AmpersandAmpersandToken)) return true
    } else if (parent.kind === SyntaxKind.Block) {
      for (const before of children(parent)) {
        if (same(before, at)) break
        const test = before as unknown as { readonly expression: Node; readonly thenStatement: Node }
        if (before.kind === SyntaxKind.IfStatement && leaves(test.thenStatement) && tests(test.expression, name, false)) return true
      }
      // Further out the name is that of another variable.
      if (same(parent, block)) return false
    }
  }
  return false
}

/** Where `condition` comes out as `outcome`, `typeof name` is that of no function and no object. */
function tests(condition: Node, name: string | undefined, outcome: boolean): boolean {
  const at = strip(condition)
  const view = at as unknown as { readonly operator: SyntaxKind; readonly operand: Node; readonly left: Node; readonly right: Node; readonly operatorToken: Node }
  if (at.kind === SyntaxKind.PrefixUnaryExpression && view.operator === SyntaxKind.ExclamationToken) return tests(view.operand, name, !outcome)
  if (at.kind !== SyntaxKind.BinaryExpression) return false
  const op = view.operatorToken.kind
  if (op === (outcome ? SyntaxKind.AmpersandAmpersandToken : SyntaxKind.BarBarToken)) return tests(view.left, name, outcome) || tests(view.right, name, outcome)
  if (op !== (outcome ? SyntaxKind.EqualsEqualsEqualsToken : SyntaxKind.ExclamationEqualsEqualsToken)) return false
  const [kind, text] = [strip(view.left), strip(view.right)]
  const tested = kind.kind === SyntaxKind.TypeOfExpression ? strip((kind as unknown as { readonly expression: Node }).expression) : undefined
  return tested?.kind === SyntaxKind.Identifier && textOf(tested) === name && text.kind === SyntaxKind.StringLiteral && PRIMITIVE_KINDS.has(textOf(text) ?? "")
}

/** The statement does not run into the next one. */
function leaves(statement: Node): boolean {
  if (statement.kind === SyntaxKind.Block) return children(statement).some(leaves)
  return statement.kind === SyntaxKind.ReturnStatement || statement.kind === SyntaxKind.ThrowStatement || statement.kind === SyntaxKind.ContinueStatement || statement.kind === SyntaxKind.BreakStatement
}

const PRIMITIVE_KINDS: ReadonlySet<string> = new Set(["string", "number", "boolean", "bigint", "symbol", "undefined"])
