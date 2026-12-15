import { readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { TsirTypeDecl } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { SyntaxKind } from "../src/tsapi.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface TsInterface {
  readonly file: string
  readonly name: string
  readonly fields: readonly { readonly name: string; readonly optional: boolean }[]
  /** T-P6-13: a generic interface is no record of its own; each instantiation is (`<name>__<key>`). */
  readonly generic: boolean
}

/** The interfaces of a project, with their property tables read straight off
 * the checker (the ground truth the golden records are compared against). */
function interfacesOf(repoRoot: string, tsconfig: string, prefix: string): TsInterface[] {
  return withProject({ repoRoot, tsconfig }, ({ adapter, sourceFiles }) => {
    const found: TsInterface[] = []
    for (const file of sourceFiles) {
      if (file.isDeclarationFile) continue
      const rel = file.fileName.startsWith(`${repoRoot}/`) ? file.fileName.slice(repoRoot.length + 1) : file.fileName
      const rooted = rel.startsWith(`${prefix}/`) ? rel.slice(prefix.length + 1) : rel
      if (!rooted.startsWith("apps/") && !rooted.includes("record-refusal/")) continue
      for (const statement of file.statements ?? []) {
        if (statement.kind !== SyntaxKind.InterfaceDeclaration) continue
        const nameNode = (statement as unknown as { name?: never }).name
        if (nameNode === undefined) continue
        const symbol = adapter.symbolAt(nameNode)
        const type = adapter.typeAt(nameNode)
        if (symbol === undefined || type === undefined) continue
        found.push({
          file: rooted,
          name: adapter.symbolName(symbol),
          generic: ((statement as unknown as { typeParameters?: readonly unknown[] }).typeParameters?.length ?? 0) > 0,
          fields: adapter
            .properties(type)
            .map((p) => ({ name: adapter.symbolName(p), optional: adapter.symbolFacts(p).has("optional") })),
        })
      }
    }
    return found
  })
}

/** T-P0-28 (TSL-S2): the front-end never emits a record with a different
 * shape than its interface. Every interface of `fixtures/apps` is either a
 * TSIR record with EXACTLY the interface's fields (by name, in checker
 * order, with the same optionality) or a refused `t:` declaration whose code
 * is an error diagnostic of the program at the interface's own span. A field
 * silently dropped fails here. */
describe("record field accounting (T-P0-28)", () => {
  // T-P0-28 review: full-corpus extraction plus one extra project open for the
  // checker property table; measured 3.2 s wall at load 42 (timed out once at
  // 5 s in a `pnpm check` at load ~45). Explicit budget; the global 5 s limit is unchanged.
  it("accounts for every field of every interface in fixtures/apps", { timeout: 30000 }, async () => {
    const root = repositoryRoot()
    const fixturesRoot = resolve(root, "fixtures")
    const { program, outcomes } = await extractProgram("tsconfig.json", { repoRoot: fixturesRoot })
    const interfaces = interfacesOf(fixturesRoot, "tsconfig.json", "")
    expect(readdirSync(join(root, "fixtures/apps")).length).toBeGreaterThan(40)
    expect(interfaces.length).toBeGreaterThan(20)

    const declsById = new Map<string, TsirTypeDecl>()
    for (const module of program.modules) for (const decl of module.types) declsById.set(decl.id, decl)
    const outcomeById = new Map(outcomes.map((o) => [o.decl as string, o]))

    const failures: string[] = []
    let emitted = 0
    let refused = 0
    let instantiated = 0
    for (const iface of interfaces) {
      const id = `t:${iface.file}#${iface.name}`
      const outcome = outcomeById.get(id)
      const decl = declsById.get(id)
      if (outcome?.status === "refused") {
        refused += 1
        if (decl !== undefined) failures.push(`${id}: refused but still emitted as a ${decl.k}`)
        const errorAtSite = program.diagnostics.some(
          (d) =>
            d.category === "error" &&
            outcome.codes.includes(d.code as never) &&
            d.span.file === iface.file &&
            outcome.span !== undefined &&
            d.span.start === outcome.span.start,
        )
        if (outcome.codes.length === 0 || !errorAtSite) failures.push(`${id}: refusal has no error diagnostic at the interface`)
        continue
      }
      if (iface.generic) {
        // T-P6-13: a generic interface is `typeOnly` and never a declaration itself; every instantiation of it is a
        // record `<name>__<key>` with exactly the interface's field names (the checker's property table of the generic).
        if (outcome?.status !== "typeOnly" || decl !== undefined) failures.push(`${id}: a generic interface that is not typeOnly (${outcome?.status}) or is a declaration`)
        const instances = [...declsById.values()].filter((d) => d.id.startsWith(`${id}__`))
        for (const instance of instances) {
          const names = instance.k === "record" ? instance.fields.map((f) => f.name).sort() : []
          if (JSON.stringify(names) !== JSON.stringify(iface.fields.map((f) => f.name).sort())) failures.push(`${instance.id}: instantiation fields [${names.join(", ")}] differ from the interface`)
        }
        instantiated += 1
        continue
      }
      if (decl === undefined) {
        failures.push(`${id}: neither a record nor a refusal (vanished)`)
        continue
      }
      emitted += 1
      if (decl.k !== "record") {
        failures.push(`${id}: interface emitted as ${decl.k}`)
        continue
      }
      const golden = decl.fields.map((f) => `${f.name}${f.optional ? "?" : ""}`)
      const source = iface.fields.map((f) => `${f.name}${f.optional ? "?" : ""}`)
      if (JSON.stringify([...golden].sort()) !== JSON.stringify([...source].sort())) {
        failures.push(`${id}: record fields [${golden.join(", ")}] differ from the interface [${source.join(", ")}]`)
      }
    }
    expect(failures).toEqual([])
    expect(emitted + refused + instantiated).toBe(interfaces.length)
    expect(instantiated).toBeGreaterThan(0)
    expect(emitted).toBeGreaterThan(15)
  })
})

/** Every `ref` in the program (type declarations, function/constant types
 * and expression nodes) resolves to an emitted declaration: a refused type
 * never lingers as a dangling reference. */
function danglingRefs(
  program: Awaited<ReturnType<typeof extractProgram>>["program"],
): string[] {
  const known = new Set<string>()
  for (const module of program.modules) for (const decl of module.types) known.add(decl.id)
  const dangling: string[] = []
  const walk = (value: unknown, owner: string): void => {
    if (value === null || typeof value !== "object") return
    if (Array.isArray(value)) return value.forEach((v) => walk(v, owner))
    const node = value as Record<string, unknown>
    if (node["k"] === "ref" && typeof node["decl"] === "string" && !known.has(node["decl"])) {
      dangling.push(`${owner} -> ${node["decl"]}`)
    }
    if (node["k"] === "object" && typeof node["decl"] === "string" && !known.has(node["decl"])) {
      dangling.push(`${owner} -> ${node["decl"]}`)
    }
    for (const key of Object.keys(node)) walk(node[key], owner)
  }
  for (const module of program.modules) walk(module, module.path)
  return dangling
}

describe("record refusal (T-P0-28)", () => {
  const root = repositoryRoot()
  const rel = "packages/front/test/fixtures/record-refusal/input.ts"
  const load = memoInTests(() => extractProgram("packages/front/test/fixtures/record-refusal/tsconfig.json", { repoRoot: root }))
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number] | undefined
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
    module = program.modules.find((m) => m.path === rel)
  })
  const emitted = (name: string) => module?.types.find((t) => t.name === name)
  const outcome = (name: string, kind: "t" | "v" = "t") => outcomes.find((o) => o.decl === `${kind}:${rel}#${name}`)

  it("emits a record whose fields all map, with every field", () => {
    const good = emitted("Good")
    expect(good?.k).toBe("record")
    expect(good?.k === "record" ? good.fields.map((f) => f.name) : []).toEqual(["a", "b"])
    expect(emitted("Fine")?.k).toBe("record")
    expect(outcome("Good")?.status).toBe("typeOnly")
  })

  it("refuses a record with an unmappable field instead of emitting it without the field (TSL-E102)", () => {
    expect(emitted("Bad")).toBeUndefined()
    expect(outcome("Bad")).toMatchObject({ status: "refused", codes: ["TSL-E102"] })
    const site = program.diagnostics.filter((d) => d.category === "error" && d.span.file === rel && d.span.line === 14)
    expect(site.map((d) => d.code)).toEqual(["TSL-E102"])
    expect(site[0]?.message).toContain("field bad")
  })

  it("refuses everything that depends on the refused record, transitively, with the root cause's code", () => {
    for (const name of ["Holder", "OptionalHolder", "Outer", "ThroughAlias", "HolderAlias"]) {
      expect(emitted(name), `${name} must not be emitted`).toBeUndefined()
      expect(outcome(name), `${name} outcome`).toMatchObject({ status: "refused", codes: ["TSL-E102"] })
    }
    for (const name of ["useBad", "useHolder"]) {
      expect(outcome(name, "v")?.status, `${name} must refuse`).toBe("refused")
    }
    expect(outcome("useGood", "v")?.status).toBe("extracted")
    expect(outcome("useFine", "v")?.status).toBe("extracted")
  })

  it("leaves no dangling reference to a refused declaration anywhere in the program", () => {
    expect(danglingRefs(program)).toEqual([])
  })
})

describe("no dangling references in fixtures/apps (T-P0-28)", () => {
  // T-P0-28 review: one full-corpus extraction, measured 2.0 s wall at load 42.
  it("resolves every type reference of the corpus program", { timeout: 30000 }, async () => {
    const { program } = await extractProgram("tsconfig.json", { repoRoot: resolve(repositoryRoot(), "fixtures") })
    expect(danglingRefs(program)).toEqual([])
  })
})

/** T-P0-29: the recursive and mutually recursive named types of the corpus are
 * emitted with EVERY field, each recursive occurrence a `ref` to the declaration
 * (nothing expanded, nothing dropped), and every function of the eleven that
 * T-P2-11e found refused is extracted. */
describe("recursive type accounting (T-P0-29)", () => {
  it("emits every recursive interface and union of fixtures/apps with all its fields as refs", { timeout: 30000 }, async () => {
    const { program, outcomes } = await extractProgram("tsconfig.json", { repoRoot: resolve(repositoryRoot(), "fixtures") })
    const declsById = new Map<string, TsirTypeDecl>()
    for (const module of program.modules) for (const decl of module.types) declsById.set(decl.id, decl)
    const T = (file: string, name: string) => `t:apps/${file}.ts#${name}`
    const fieldsOf = (id: string) => {
      const decl = declsById.get(id)
      return decl?.k === "record" ? decl.fields.map((f) => `${f.name}${f.optional ? "?" : ""}`) : undefined
    }
    const refsInside = (id: string): string[] => {
      const found: string[] = []
      const walk = (value: unknown): void => {
        if (value === null || typeof value !== "object") return
        if (Array.isArray(value)) return value.forEach(walk)
        const node = value as Record<string, unknown>
        if (node["k"] === "ref" && typeof node["decl"] === "string") found.push(node["decl"])
        for (const key of Object.keys(node)) walk(node[key])
      }
      walk(declsById.get(id))
      return found
    }

    // Self-recursive records: the exact fields of the interface, the recursive one a ref to itself.
    const selfRecursive: readonly [string, string, readonly string[]][] = [
      ["role-permissions", "RNode", ["name", "perms", "inherits"]],
      ["policy-trees", "PChain", ["op", "bound", "left"]],
      ["decision-fold", "PNode", ["tag", "key", "bound", "left", "right"]],
      ["predicate-tree", "PNode", ["tag", "op", "bound", "children"]],
    ]
    for (const [file, name, expected] of selfRecursive) {
      const id = T(file, name)
      expect(fieldsOf(id), `${id} fields`).toEqual(expected)
      expect(refsInside(id), `${id} refers to itself, by ref`).toContain(id)
      expect(outcomes.find((o) => o.decl === id)?.status).toBe("typeOnly")
    }
    for (const [file, name, expected] of [["matcher-eval", "MExpr", ["tag", "bound", "inner"]], ["matcher-refs", "MNode", ["tag", "refTag", "inner"]]] as const) {
      const id = T(file, name)
      expect(fieldsOf(id), `${id} fields`).toEqual(expected)
      expect(refsInside(id), `${id} refers to itself, by ref`).toContain(id)
    }

    // The mutually recursive interface/union groups: the union has exactly its source members as variants,
    // each variant record exactly the member's fields without the tag, and the interface's field is the union's ref.
    const groups: readonly [string, string, string, Record<string, readonly string[]>][] = [
      ["rule-policy-mutual", "Policy", "Rule", { HasRole: ["role"], Not: ["policy"], AllOf: ["policies"], Rules: ["rules"] }],
      [
        "simplify-policy", "Policy", "PolicyRule",
        {
          HasPermission: ["label"], HasRole: ["label"], AllOf: ["policies", "fieldStrategy"], AnyOf: ["policies", "fieldStrategy"],
          Rules: ["rules", "combining"], Not: ["policy"], Obliged: ["obligation", "policy"], Labeled: ["label", "policy"],
        },
      ],
    ]
    for (const [file, unionName, recordName, variants] of groups) {
      const union = declsById.get(T(file, unionName))
      expect(union?.k, `${file}#${unionName} is a union`).toBe("union")
      if (union?.k !== "union") continue
      expect(union.variants.map((v) => v.tag), `${file}#${unionName} variants`).toEqual(Object.keys(variants))
      for (const variant of union.variants) {
        expect(fieldsOf(variant.record), `${variant.record} fields`).toEqual(variants[String(variant.tag)])
      }
      expect(fieldsOf(T(file, recordName)), `${recordName} fields`).toEqual(["condition", "effect"])
      expect(refsInside(T(file, recordName)), `${recordName} refers to the union`).toContain(T(file, unionName))
      expect(union.variants.some((v) => refsInside(v.record).includes(T(file, recordName))), `a variant of ${unionName} refers to ${recordName}`).toBe(true)
      expect(outcomes.find((o) => o.decl === T(file, recordName))?.status).toBe("typeOnly")
      expect(outcomes.find((o) => o.decl === T(file, unionName))?.status).toBe("typeOnly")
    }

    // The eleven declarations T-P2-11e found refused are extracted.
    const eleven = [
      ...["flattenPermissions", "roleNames"].map((n) => `v:apps/role-permissions.ts#${n}`),
      "v:apps/policy-trees.ts#evalChain",
      ...["hasRole", "not", "allOf", "rules", "makeRule", "ruleEffect", "isRules", "ruleCount"].map((n) => `v:apps/rule-policy-mutual.ts#${n}`),
    ]
    expect(eleven.map((d) => [d, outcomes.find((o) => o.decl === d)?.status])).toEqual(eleven.map((d) => [d, "extracted"]))
  })
})
