import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { exists } from "./recorded-program.ts"

const REPO = resolve(import.meta.dirname, "../../../..")

/** Which classes give their fields no value (T-P6-657): neither the class nor one that it extends has a constructor or an initialiser, so no code
 * decides which values go together. The TSIR does not say it (T-P6-659), so the source is read. */

/** A node of the syntax tree, as the parser that vite brings gives it. */
interface Node {
  readonly type: string
  readonly [key: string]: unknown
}
const node = (value: unknown): Node | undefined => (typeof value === "object" && value !== null && "type" in value ? (value as Node) : undefined)
const nodes = (value: unknown): readonly Node[] => (value as readonly Node[] | undefined) ?? []

/** The keys of the fields, those of the base first. `code`: a constructor or an initialiser gives values. `unread`: the source does not decide it. */
export type ClassFields = { readonly k: "bare"; readonly fields: readonly string[] } | { readonly k: "code" } | { readonly k: "unread"; readonly why: string }

const unread = (why: string): ClassFields => ({ k: "unread", why })

type Parse = (file: string, code: string) => { readonly program: { readonly body: readonly Node[] }; readonly errors: readonly unknown[] }

/** `source` gives the text of a file, by its path from the root of the repository. */
export async function classReader(source = (path: string): string | undefined => (exists(join(REPO, path)) ? readFileSync(join(REPO, path), "utf8") : undefined)): Promise<(path: string, name: string) => ClassFields> {
  const { parseSync } = (await import(pathToFileURL(createRequire(import.meta.resolve("vitest")).resolve("vite")).href)) as { parseSync: Parse }
  const bodies = new Map<string, readonly Node[] | undefined>()
  const bodyOf = (path: string): readonly Node[] | undefined => {
    if (!bodies.has(path)) {
      const text = source(path)
      const parsed = text === undefined ? undefined : parseSync(path, text)
      bodies.set(path, parsed === undefined || parsed.errors.length > 0 ? undefined : parsed.program.body)
    }
    return bodies.get(path)
  }
  /** The declarations of `name` at the top of the file: classes, and whatever else can merge with one. */
  const declared = (body: readonly Node[], name: string): readonly Node[] =>
    body.map((statement) => (statement.type.startsWith("Export") ? node(statement["declaration"]) : undefined) ?? statement).filter((one) => node(one["id"])?.["name"] === name)

  const read = (path: string, name: string, met: readonly string[]): ClassFields => {
    if (met.includes(`${path}#${name}`)) return unread(`${name} extends itself`)
    const body = bodyOf(path)
    if (body === undefined) return unread(`${path} is not read`)
    const found = declared(body, name)
    const [own] = found
    if (own === undefined || found.length > 1 || own.type !== "ClassDeclaration") return unread(`${name} is not one class of ${path}`)
    if (nodes(own["decorators"]).length > 0) return unread(`${name} has a decorator`)
    const superClass = node(own["superClass"])
    let inherited: readonly string[] = []
    if (superClass !== undefined) {
      const base = superClass.type === "Identifier" && own["superTypeArguments"] == null ? baseOf(body, path, String(superClass["name"])) : undefined
      if (base === undefined) return unread(`the base of ${name} is not found`)
      const fields = read(base.path, base.name, [...met, `${path}#${name}`])
      if (fields.k !== "bare") return fields
      inherited = fields.fields
    }
    const fields: string[] = []
    const members: string[] = []
    let code = false
    for (const member of nodes(node(own["body"])?.["body"])) {
      const key = node(member["key"])
      const text = key?.type === "Identifier" ? String(key["name"]) : key?.type === "Literal" && typeof key["value"] === "string" ? key["value"] : undefined
      if (nodes(member["decorators"]).length > 0 || member["computed"] === true || text === undefined) return unread(`${name} has a member that is not a plain name`)
      if (member.type === "MethodDefinition") {
        if (member["kind"] === "constructor") code = true
        else if (member["kind"] === "set") return unread(`${name} has a set accessor`)
        else if (member["static"] !== true) members.push(text)
      } else if (member.type === "PropertyDefinition" && member["static"] !== true && member["declare"] !== true) {
        if (member["value"] != null) code = true
        fields.push(text)
      } else return unread(`${name} has a member of another kind`)
    }
    if (code) return { k: "code" }
    const all = [...inherited, ...fields]
    if (new Set(all).size < all.length || members.some((key) => all.includes(key))) return unread(`${name} declares a name twice`)
    return { k: "bare", fields: all }
  }

  /** The class that `name` means in the file, where it is one of this file or is imported by its own name from another file. */
  const baseOf = (body: readonly Node[], path: string, name: string): { readonly path: string; readonly name: string } | undefined => {
    for (const statement of body) {
      if (statement.type !== "ImportDeclaration") continue
      const specifier = nodes(statement["specifiers"]).find((one) => node(one["local"])?.["name"] === name)
      if (specifier === undefined) continue
      const from = String(node(statement["source"])?.["value"])
      const file = join(dirname(path), from)
      const imported = specifier.type === "ImportSpecifier" ? node(specifier["imported"])?.["name"] : undefined
      if (!from.startsWith(".") || !from.endsWith(".ts") || typeof imported !== "string") return undefined
      const exported = (bodyOf(file) ?? []).some((one) => one.type === "ExportNamedDeclaration" && node(node(one["declaration"])?.["id"])?.["name"] === imported)
      return exported ? { path: file, name: imported } : undefined
    }
    return declared(body, name).length > 0 ? { path, name } : undefined
  }
  return (path, name) => read(path, name, [])
}
