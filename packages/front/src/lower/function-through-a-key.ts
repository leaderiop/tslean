import { pushAll } from "@ts-lean/tsir"
import { CheckerPanicError, SyntaxKind, bindingKind } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { children, handedOn, outermost, same, storedInto, strip, takesAFunction, textOf } from "./syntax-shape.ts"
import { TypeofTests } from "./typeof-test.ts"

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
  private readonly typeofTests = new TypeofTests()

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
    return uses === undefined || uses.some((use) => this.typeofTests.kind(use, blockOf(parent)) === undefined && this.goesOn(use, handsOnItsReceiver))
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
