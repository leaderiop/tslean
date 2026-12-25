import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { idName } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, declLeanName, namespacePrefix } from "../src/lean-names.ts"
import { jsStringTerm } from "../src/print.ts"
import { translate } from "../src/translation.ts"
import type { Translation } from "../src/translation.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { ONE_PATH, moduleOf } from "./support/translate-one.ts"

/** T-P6-245: `structure Record_Holder … deriving Repr, BEq` makes Lean declare `instReprRecord_Holder` and
 * `instBEqRecord_Holder` in the namespace of the module. A function or a constant of that name was declared a second time,
 * and Lean rejected the module. Such a declaration is now named apart, by the shape of its name (`lean-names.ts`).
 *
 * What Lean adds is read from its environment, not from a list: the second test asks Lean for every name of the module's
 * namespace and takes away the ones the translation declares. What is left must be what the rule names apart. */

const DIR = "packages/translate/test/fixtures/derived-instance-names"
const FUNCTIONS = `${DIR}/functions.ts`
const INNER = `${DIR}/functions/inner.ts`
const CONSTANTS = `${DIR}/constants.ts`
const USE = `${DIR}/use.ts`

const prefix = (path: string): string => namespacePrefix(path, DEFAULT_LEAN_ROOT)

async function fixture(): Promise<readonly TsirModule[]> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.status === "refused").map((o) => `${o.decl} ${o.codes.join(",")}`)).toEqual([])
  return program.modules
}

/** The modules' files as one Lean text, in the given order (a module after the ones it imports). */
function programText(modules: readonly TsirModule[], translation: Translation, order: readonly string[]): string {
  const files = order.map((path) => translation.files[translation.modules.get(path)!.file]!)
  return `${HEADER(modules)}\n${files.map((file) => file.slice(file.indexOf("namespace "))).join("\n")}`
}

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const prim = (v: string | number): string => (typeof v === "string" ? `(.string ${jsStringTerm(v)})` : `(.number ${num(v)})`)

type Arg = number | { readonly prim: string | number } | { readonly held: string | number } | { readonly paid: string | number }
const jsArg = (a: Arg): unknown => (typeof a === "object" && "prim" in a ? a.prim : a)
const leanArg = (a: Arg): string => (typeof a === "number" ? num(a) : "prim" in a ? prim(a.prim) : "held" in a ? `{ held := ${prim(a.held)} }` : `{ paid := ${prim(a.paid)} }`)

/** The functions called, with Node's answer. */
const CALLS: readonly (readonly [string, string, readonly Arg[], number])[] = [
  [FUNCTIONS, "instReprRecord_Holder", [{ held: "a" }], 1],
  [FUNCTIONS, "instReprRecord_Holder", [{ held: 6 }], 6],
  [FUNCTIONS, "instBEqRecord_Holder", [4], 10],
  [FUNCTIONS, "instReprSum_StringOrNumber", [{ prim: "a" }], 2],
  [FUNCTIONS, "instReprSum_StringOrNumber", [{ prim: 6 }], 6],
  [FUNCTIONS, "instBEqSum_StringOrNumber", [4], 5],
  [FUNCTIONS, "instReprRecord_Paidᵤ0024", [{ paid: "a" }], 3],
  [FUNCTIONS, "instBEqRecord_Paidᵤ0024", [4], 8],
  [FUNCTIONS, "bound", [5], 20],
  [FUNCTIONS, "instRepr", [1], 11],
  [FUNCTIONS, "instReprHolder", [1], 21],
  [FUNCTIONS, "instHashableRecord_Holder", [1], 31],
  [FUNCTIONS, "my_instReprRecord_Holder", [1], 41],
  [INNER, "viaOuter", [{ held: "a" }], 7],
  [INNER, "viaOuter", [{ held: 6 }], 12],
  [CONSTANTS, "sum", [3], 132],
  [CONSTANTS, "instReprRecord_Twice", [3], 6],
  [USE, "calls", [3], 10],
  [USE, "passed", [3], 15],
]

/** The constants read, with the test of the Lean value against Node's. */
const READS: readonly (readonly [string, unknown, (ref: string) => string])[] = [
  ["instReprRecord_Holder", 7, (ref) => `decide (${ref} = ${num(7)})`],
  ["instBEqRecord_Holder", { held: 8 }, (ref) => `${ref} == { held := ${prim(8)} }`],
  ["instReprSum_StringOrNumber", "nine", (ref) => `${ref} == ${prim("nine")}`],
  ["instBEqSum_StringOrNumber", 8, (ref) => `decide (${ref} = ${num(8)})`],
]

/** The names of the namespace `ns` that Lean declares and `translation` does not, private ones by the name they were given.
 * A name below another declaration (`f.match_1`, `instReprRecord_H.repr`) is that declaration's: no source name holds a dot. */
async function addedByLean(text: string, translation: Translation, paths: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>> {
  const list = (path: string): string => `
run_cmd do
  let env ← Lean.getEnv
  for (c, _) in env.constants.toList do
    let u := (Lean.privateToUserName? c).getD c
    if (\`${prefix(path)}).isPrefixOf u then
      let name := u.replacePrefix \`${prefix(path)} .anonymous
      if name.isAtomic then IO.println s!"NAME ${path} {name.toString (escape := false)}"`
  const result = await lean(`import Lean\n${text}\nopen Lean Elab Command in${paths.map(list).join("\nopen Lean Elab Command in")}\n`)
  expect(result.output).not.toContain("error")
  expect(result.status).toBe(0)
  return new Map(paths.map((path) => {
    const all = new Set([...result.output.matchAll(/^NAME (\S+) (.+)$/gm)].filter((m) => m[1] === path).map((m) => m[2]!))
    const declared = [...translation.declarations.values()].filter((d) => d.module === path && d.status === "emitted").map((d) => (d as { readonly lean: string }).lean.slice(prefix(path).length + 1).replace(/^«(.*)»$/, "$1"))
    for (const name of declared) expect(all, `${path} declares ${name}`).toContain(name)
    return [path, [...all].filter((name) => !declared.includes(name)).sort()]
  }))
}

describe("a declaration that has the name of an instance Lean derives (T-P6-245)", () => {
  it("every name keeps its answer: Node and the real Lean compiler agree, for functions, constants, and reads from other modules", { timeout: 600000 }, async () => {
    const modules = await fixture()
    const translation = translate(modules)
    expect([...translation.declarations.values()].filter((d) => d.status === "refused")).toEqual([])
    const node = new Map(await Promise.all([FUNCTIONS, INNER, CONSTANTS, USE].map(async (path) => [path, (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, unknown>] as const)))
    const ref = (path: string, name: string): string => (translation.declarations.get(`v:${path}#${name}`) as { readonly lean: string }).lean
    // Every function of the fixture, and the constant that is one, is generic in its error type: none throws.
    const guards = [
      ...CALLS.map(([path, name, args, expected]) => {
        expect((node.get(path)![name] as (...xs: unknown[]) => unknown)(...args.map(jsArg)), `${name} in Node`).toBe(expected)
        return `#guard (match (${ref(path, name)} (ε := Empty) ${args.map(leanArg).join(" ")}).run with | some (.ok v) => decide (v = ${num(expected)}) | _ => false)`
      }),
      ...READS.map(([name, expected, test]) => {
        expect(node.get(CONSTANTS)![name], `${name} in Node`).toEqual(expected)
        return `#guard ${test(ref(CONSTANTS, name))}`
      }),
    ]
    const result = await lean(`${programText(modules, translation, [FUNCTIONS, INNER, CONSTANTS, USE])}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("what Lean adds to a module's namespace is what the rule names apart, for every kind of type declaration", { timeout: 600000 }, async () => {
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${ONE_PATH}#${name}` }) as TsirType
    const decl = (k: TsirTypeDecl["k"], name: string, parts: object): TsirTypeDecl => ({ k, id: `t:${ONE_PATH}#${name}`, name, ...parts }) as unknown as TsirTypeDecl
    const record = (name: string, ...fields: readonly TsirType[]): TsirTypeDecl => decl("record", name, { exact: true, fields: fields.map((type, i) => ({ name: `f${i}`, type, optional: i === 1 })) })
    const str: TsirType = { k: "str" }
    const numT: TsirType = { k: "num" }
    const types = [
      record("Plain", str, numT),
      decl("enum", "Mode", { members: ["a", "b"] }),
      decl("typeofUnion", "Prim", { members: [str, numT, { k: "bigint" }, { k: "bool" }] }),
      decl("typeofUnion", "Li$ted", { members: [str, { k: "array", elem: str, readonly: true }] }),
      record("Holder", ref("Prim"), { k: "bigint" }),
      record("Hold€r", ref("Holder"), ref("Mode")),
      decl("union", "Tagged", { tagField: "_tag", variants: [{ tag: "A", record: `t:${ONE_PATH}#Plain` }, { tag: "Node", record: `t:${ONE_PATH}#Node` }] }),
      record("Node", ref("Tagged"), ref("Node")),
      record("Self", { k: "array", elem: ref("Self"), readonly: true } as TsirType),
      decl("alias", "Named", { target: { k: "option", some: ref("Prim"), none: "undef" } }),
      decl("alias", "Endless", { target: { k: "array", elem: ref("Endless"), readonly: true } }),
    ]
    const one = moduleOf(ONE_PATH, { types })
    const synthetic = translate([one])
    const added = (await addedByLean(programText([one], synthetic, [ONE_PATH]), synthetic, [ONE_PATH])).get(ONE_PATH)!
    const of = (...typeNames: readonly string[]): readonly string[] => typeNames.flatMap((t) => [`instBEq${t}`, `instRepr${t}`]).sort()
    expect(added.filter((name) => name !== "Alias_Endless")).toEqual(of("Record_Holder", "Record_Holdᵤ20ACr", "Sum_Prim", "Sum_Liᵤ0024ted"))

    const modules = await fixture()
    const translation = translate(modules)
    const paths = [FUNCTIONS, INNER, CONSTANTS, USE]
    const inFixture = await addedByLean(programText(modules, translation, paths), translation, paths)
    const both = of("Record_Holder", "Sum_StringOrNumber")
    expect(inFixture).toEqual(new Map([
      [FUNCTIONS, [...both, ...of("Record_Paidᵤ0024")].sort()],
      [INNER, both],
      [CONSTANTS, both],
      [USE, []],
    ]))

    for (const name of [...added, ...[...inFixture.values()].flat()]) expect(declLeanName(name, DEFAULT_LEAN_ROOT), name).toBe(`${name}'`)
  })

  it("a name of another shape keeps its text", async () => {
    const translation = translate(await fixture())
    const names = [...translation.declarations.values()].filter((d) => d.module === FUNCTIONS && d.kind !== "type").map((d) => [idName(d.id), (d as { readonly lean: string }).lean.slice(prefix(FUNCTIONS).length + 1)])
    expect(names.filter(([ts, leanName]) => ts === leanName).map(([ts]) => ts).sort()).toEqual(["bound", "instHashableRecord_Holder", "instRepr", "instReprHolder", "my_instReprRecord_Holder"])
    expect(names.filter(([ts, leanName]) => ts !== leanName).every(([ts, leanName]) => leanName === `${ts}'`)).toBe(true)
    expect(names.length).toBe(11)
    // A parameter and a local are no declarations of the namespace: they keep their text too.
    const file = translation.files[translation.modules.get(FUNCTIONS)!.file]!
    expect(file).toMatch(/\bdef bound \{ε : Type\} \(instReprRecord_Holder : /)
    expect(file).toContain("let instBEqSum_StringOrNumber := ")
  })
})
