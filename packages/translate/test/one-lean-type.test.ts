import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { MEMBER_KINDS, unaliased } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { memberTagOf } from "../src/typeof-unions.ts"
import { type Translation, translate } from "../src/translation.ts"
import { readTsirGoldens } from "./support/golden-source.ts"
import { REPO } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-333 (ADR-EL-024): one TypeScript type has one Lean type in a program. The identity of a type is asked here of the TSIR alone, by a walk
 * through two declarations at once, and never of the names or the hashes that the translator gives. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/one-lean-type"
type Decls = ReadonlyMap<string, TsirTypeDecl>
type Shaped = Extract<TsirTypeDecl, { k: "record" | "union" | "typeofUnion" }>
const isShaped = (decl: TsirTypeDecl): decl is Shaped => decl.k === "record" || decl.k === "union" || decl.k === "typeofUnion"

/** What a declaration says itself, and the types that it says it of, in an order that is no part of the type. */
function parts(decl: Shaped, decls: Decls): { readonly own: string; readonly types: readonly TsirType[] } {
  if (decl.k === "record") {
    const fields = [...decl.fields].sort((a, b) => (a.name < b.name ? -1 : 1))
    return { own: JSON.stringify(fields.map((f) => [f.name, f.optional])), types: fields.map((f) => f.type) }
  }
  if (decl.k === "union") {
    const variants = [...decl.variants].sort((a, b) => (JSON.stringify(a.tag) < JSON.stringify(b.tag) ? -1 : 1))
    return { own: JSON.stringify([decl.tagField, variants.map((v) => v.tag)]), types: variants.map((v): TsirType => ({ k: "ref", decl: v.record })) }
  }
  const kind = (member: TsirType): number => MEMBER_KINDS.indexOf(memberTagOf(member, decls)!)
  const members = [...decl.members].sort((a, b) => kind(a) - kind(b))
  return { own: JSON.stringify(members.map(kind)), types: members }
}

/** Whether no walk through both types finds a difference: two declarations that are being compared are taken for one. */
function isSame(a: TsirType, b: TsirType, decls: Decls, open: Set<string> = new Set()): boolean {
  const [x, y] = [unaliased(a, decls), unaliased(b, decls)]
  if (x.k === "ref" && y.k === "ref") {
    if (x.decl === y.decl) return true
    const [p, q] = [decls.get(x.decl), decls.get(y.decl)]
    if (p === undefined || q === undefined || p.k !== q.k) return false
    if (p.k === "enum" && q.k === "enum") return JSON.stringify([...p.members].sort()) === JSON.stringify([...q.members].sort())
    if (!isShaped(p) || !isShaped(q)) return false
    const pair = `${x.decl} ${y.decl}`
    if (open.has(pair)) return true
    open.add(pair)
    const [s, t] = [parts(p, decls), parts(q, decls)]
    return s.own === t.own && s.types.every((type, i) => isSame(type, t.types[i]!, decls, open))
  }
  if (x.k !== y.k) return false
  const [m, n] = [x, y] as unknown as readonly Readonly<Record<string, unknown>>[]
  const isType = (value: unknown): value is TsirType => typeof value === "object" && value !== null && "k" in value
  return [...new Set([...Object.keys(m!), ...Object.keys(n!)])].every((key) => {
    const [v, w] = [m![key], n![key]]
    if (isType(v) && isType(w)) return isSame(v, w, decls, open)
    if (Array.isArray(v) && Array.isArray(w)) return v.length === w.length && v.every((one, i) => (isType(one) && isType(w[i]) ? isSame(one, w[i], decls, open) : JSON.stringify(one) === JSON.stringify(w[i])))
    return JSON.stringify(v) === JSON.stringify(w)
  })
}

/** The Lean types that a program declares, by the names its modules use for them (without the quotation marks of a name): an `abbrev` is what it
 * stands for. */
function declared(files: Translation["files"]): ReadonlyMap<string, string> {
  const own = new Map<string, string>()
  const short = new Map<string, string>()
  for (const [file, text] of Object.entries(files)) {
    if (!file.endsWith(".lean")) continue
    let namespace = ""
    for (const line of text.replaceAll(/[«»]/g, "").split("\n")) {
      const opened = /^namespace (\S+)$/.exec(line)
      if (opened !== null && opened[1]!.includes(".")) namespace = opened[1]!
      const type = /^\s*(?:structure|inductive|opaque) (\S+) (?:where|: Type)$/.exec(line)
      if (type !== null) own.set(`${namespace}.${type[1]!}`, `${namespace}.${type[1]!}`)
      const abbreviated = /^abbrev (\S+) := (\S+)$/.exec(line)
      if (abbreviated !== null) short.set(`${namespace}.${abbreviated[1]!}`, abbreviated[2]!)
    }
  }
  return new Map([...own, ...[...short].map(([name, stands]) => [name, own.get(stands) ?? stands] as const)])
}

/** Each pair of declarations of one type that have two Lean types, and how many pairs of one type there are. */
function copies(modules: readonly TsirModule[], { files }: Pick<Translation, "files">): { readonly found: readonly string[]; readonly compared: number } {
  const decls: Decls = new Map(modules.flatMap((mod) => mod.types.map((decl) => [decl.id as string, decl] as const)))
  const [types, names] = [declared(files), leanNames(indexProgram(modules), DEFAULT_LEAN_ROOT)]
  const groups = new Map<string, { readonly id: string; readonly lean: string }[]>()
  for (const decl of decls.values()) {
    if (!isShaped(decl)) continue
    const lean = types.get(names.ref(decl.id, decl.k))
    if (lean === undefined) throw new Error(`no Lean type of ${decl.id}, ${names.ref(decl.id, decl.k)}`)
    const key = `${decl.k} ${parts(decl, decls).own}`
    const group = groups.get(key)
    if (group === undefined) groups.set(key, [{ id: decl.id, lean }])
    else group.push({ id: decl.id, lean })
  }
  const found: string[] = []
  let compared = 0
  for (const group of groups.values()) for (const [i, a] of group.entries()) for (const b of group.slice(i + 1)) {
    if (!isSame({ k: "ref", decl: a.id } as TsirType, { k: "ref", decl: b.id } as TsirType, decls)) continue
    compared++
    if (a.lean !== b.lean) found.push(`${a.id} is ${a.lean}, and ${b.id} is ${b.lean}`)
  }
  return { found, compared }
}

describe("one TypeScript type has one Lean type in a program (T-P6-333)", () => {
  const load = async () => (await recorded(`${DIR}/tsconfig.json`)).program.modules

  it("in the fixture, with unnamed, generic, variant and recursive types", async () => {
    const { program: { modules }, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused").map((o) => o.decl)).toEqual([])
    const translation = translate(modules)
    expect([...translation.declarations].filter(([, d]) => d.status === "refused")).toEqual([])
    const { found, compared } = copies(modules, translation)
    expect(found).toEqual([])
    expect(compared).toBeGreaterThan(10)
  })

  it("control: a second copy that is written by hand is found, and so is one of a recursive type", async () => {
    const modules = await load()
    const translation = translate(modules)
    const file = translation.modules.get(`${DIR}/user.ts`)!.file
    for (const name of ["Held", "Plant", "Form"]) {
      const text = translation.files[file]!.replace(new RegExp(`^abbrev (\\S+_${name}) := \\S+$`, "m"), "structure $1 where")
      expect(text, name).not.toBe(translation.files[file])
      expect(copies(modules, { files: { ...translation.files, [file]: text } }).found.join("\n"), name).toContain(`#${name} is `)
    }
  })

  it("two types that differ in a part keep two Lean types, also when the part is one step further", async () => {
    const modules = await load()
    const [types, names] = [declared(translate(modules).files), leanNames(indexProgram(modules), DEFAULT_LEAN_ROOT)]
    const leanOf = (name: string): string => types.get(names.ref(`t:${DIR}/store.ts#${name}`, "record"))!
    expect(new Set(["Tree", "Bush", "Even", "Odd", "Near", "Far", "Same"].map(leanOf)).size).toBe(7)
  })

  it("every function that hands such a value to the other module agrees with Node in the real Lean compiler", { timeout: 600_000 }, async () => {
    const { ran, agrees, wrong } = await runsAsNode(await load(), DIR, ["store", "user"], { user: ["named", "unnamed", "inList", "asFunction", "inUnion", "inUnionList", "variants", "generic", "mutual", "other"] })
    expect(ran).toHaveLength(10)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })

  it("in the corpus", () => {
    const { modules } = readTsirGoldens(join(REPO, "fixtures/golden/tsir"))
    const { found, compared } = copies(modules, translate(modules))
    expect(found).toEqual([])
    expect(compared).toBeGreaterThan(20)
  })

  // `compare-versions` declares no type twice.
  it.each([["std-semver@f834d02", 1], ["compare-versions@497a7e0", 0], ["tempo@e80e7f2", 1]] as const)("in the library %s", { timeout: 300_000 }, async (library, pairs) => {
    const root = join(REPO, "fixtures/generality", library)
    const { program } = await recorded(join(root, "tsconfig.ts-lean.json"), { root })
    const translation = translate(program.modules)
    expect(translation.projectRefusals).toEqual([])
    const { found, compared } = copies(program.modules, translation)
    expect(found).toEqual([])
    expect(compared).toBeGreaterThanOrEqual(pairs)
  })
})
