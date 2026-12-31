/** The members that a class writes itself and that hold code (T-P6-320, D-32): the rows of a class in the score. They are read off the source, so a
 * class has the same rows whether it is refused whole or lowered member by member, and one that only inherits a member has no row for it. */

import type { DeclarationOutcome } from "./lower/module.ts"
import { staticPropertyKey } from "./literal-text.ts"
import { SyntaxKind, type Node, type SourceFile } from "./tsapi.ts"

export interface ClassMember {
  /** The id that the member has, or would have, as a declaration: `v:src/a.ts#C.m`. */
  readonly id: string
  /** For a function that a field holds: the declaration whose Lean definition has its code, the constructor of the class. */
  readonly within?: string
}

export interface ClassMembers {
  readonly decl: string
  /** In the order of the source, each name once: an overloaded method is one member, and so are a getter and a setter of one name. */
  readonly members: readonly ClassMember[]
}

interface MemberView {
  readonly name?: Node
  readonly body?: Node
  readonly initializer?: Node
  readonly modifiers?: readonly Node[]
}

const FUNCTIONS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.MethodDeclaration, SyntaxKind.GetAccessor, SyntaxKind.SetAccessor])

const withoutParentheses = (node: Node): Node => (node.kind === SyntaxKind.ParenthesizedExpression ? withoutParentheses((node as unknown as { readonly expression: Node }).expression) : node)

const holdsFunction = (initializer: Node | undefined): boolean => {
  const kind = initializer === undefined ? undefined : withoutParentheses(initializer).kind
  return kind === SyntaxKind.ArrowFunction || kind === SyntaxKind.FunctionExpression
}

/** The members of one class statement. A signature without a body (an overload, an abstract or a `declare`d member) is no code. */
function membersOf(sf: SourceFile, statement: Node, id: string): readonly ClassMember[] {
  const found = new Map<string, ClassMember>()
  const isStatic = new Map<string, boolean>()
  for (const node of (statement as unknown as { readonly members: readonly Node[] }).members) {
    const member = node as unknown as MemberView
    const field = node.kind === SyntaxKind.PropertyDeclaration && holdsFunction(member.initializer)
    const constructs = node.kind === SyntaxKind.Constructor
    if (!field && !((constructs || FUNCTIONS.has(node.kind)) && member.body !== undefined)) continue
    const ofClass = (member.modifiers ?? []).some((m) => m.kind === SyntaxKind.StaticKeyword)
    const name = constructs ? "constructor" : (staticPropertyKey(sf, member.name!) ?? member.name!.getText(sf))
    // One name for a static member and one of the instance: the class is refused for it, and both are its code.
    const key = (isStatic.get(name) ?? ofClass) === ofClass ? name : `${name} (${ofClass ? "static" : "instance"})`
    if (key === name) isStatic.set(name, ofClass)
    if (!found.has(key)) found.set(key, { id: `${id}.${key}`, ...(field && !ofClass ? { within: `${id}.constructor` } : {}) })
  }
  return [...found.values()]
}

/** The classes of `outcomes` that write such members, by the path of the file. `files`: the source files by their path in an id. */
export function classMembers(files: ReadonlyMap<string, SourceFile>, outcomes: readonly Pick<DeclarationOutcome, "decl">[]): readonly ClassMembers[] {
  const known = new Set(outcomes.map(({ decl }) => decl as string))
  return [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).flatMap(([path, sf]) =>
    [...(sf.statements ?? [])].flatMap((statement) => {
      if (statement.kind !== SyntaxKind.ClassDeclaration) return []
      const named = `${path}#${(statement as unknown as { readonly name?: { readonly text: string } }).name?.text ?? "<anonymous>"}`
      const members = known.has(`t:${named}`) ? membersOf(sf, statement, `v:${named}`) : []
      return members.length === 0 ? [] : [{ decl: `t:${named}`, members }]
    }),
  )
}
