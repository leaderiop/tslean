import { NODE_22_LACKS } from "@ts-lean/tsir/builtins"
import { isEsLibraryPath } from "../origin.ts"
import { SyntaxKind } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { fileOf, view } from "./built-in-source.ts"
import { textOf } from "./syntax-shape.ts"

/** Built-ins that Node 22 does not have, which ts-lean supports (T-P6-830). `Math.f16round(x)` throws there, and a theorem about its caller says nothing
 * about that run. As for syntax (TSL-E015) every project is refused the same, whatever its `engines` say. `changed-built-in.ts` finds who uses one. */
const LACKS: ReadonlySet<string> = new Set(NODE_22_LACKS)
/** Each by its last part. Only a node with such a name is asked further. */
const BY_NAME: ReadonlyMap<string, readonly string[]> = Map.groupBy(NODE_22_LACKS, (path) => path.split(".").at(-1)!)
/** Those with this name. */
export const lackedWithName = (name: string): readonly string[] => BY_NAME.get(name) ?? []
const WRITTEN = new RegExp(`\\\\[ux]|${[...BY_NAME.keys()].map((name) => name.replace("@@", "")).join("|")}`)
/** The text of the file holds such a name, or an escape that could spell one. */
export const canNameLacked = (file: { readonly text: string }): boolean => WRITTEN.test(file.text)

/** What to write instead, where there is something short. */
const INSTEAD: ReadonlyMap<string, string> = new Map([
  ["RegExp.escape", "put a `\\` before each of `\\ ^ $ . * + ? ( ) [ ] { } | /` with `replace`"],
  ["Promise.try", "call the function in an `async` function and await its result"],
  ["Error.isError", "use `instanceof Error`, which is false for an error of another realm"],
  ["Map.prototype.getOrInsert", "ask `has`, and `set` the value where it is missing"],
  ["Map.prototype.getOrInsertComputed", "ask `has`, and `set` the value where it is missing"],
  ["WeakMap.prototype.getOrInsert", "ask `has`, and `set` the value where it is missing"],
  ["WeakMap.prototype.getOrInsertComputed", "ask `has`, and `set` the value where it is missing"],
  ["Iterator.concat", "write a generator with one `yield*` for each"],
])
export const insteadOf = (path: string): string => INSTEAD.get(path) ?? "take what it gives, or a function that does the same, as a parameter"

/** The entry that `member` of a declaration of TypeScript's library is, or is inside of. `in Intl, interface Locale, getCalendars` is `Intl.Locale.prototype.getCalendars`. */
export function lackedAt(declaration: Node, member: string): string | undefined {
  if (!isEsLibraryPath(fileOf(declaration).fileName)) return undefined
  let paths = [member]
  for (let at = declaration.parent as Node | undefined; at !== undefined; at = at.parent as Node | undefined) {
    if (at.kind !== SyntaxKind.InterfaceDeclaration && at.kind !== SyntaxKind.ModuleDeclaration) continue
    const name = textOf(view(at).name) ?? ""
    const owners = name.endsWith("Constructor") ? [name.slice(0, -"Constructor".length)] : at.kind === SyntaxKind.InterfaceDeclaration ? [name, `${name}.prototype`] : [name]
    // (The type of `Math` is an interface with its name, and that of a `Map` too.)
    paths = paths.flatMap((path) => owners.map((owner) => `${owner}.${path}`))
  }
  for (const path of paths) {
    const parts = path.split(".")
    const found = parts.map((_, i) => parts.slice(0, i + 1).join(".")).find((prefix) => LACKS.has(prefix))
    if (found !== undefined) return found
  }
  return undefined
}
