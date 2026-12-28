import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import * as Data from "effect/Data"
import { afterAll, afterEach, describe, expect, it } from "vitest"
import type { TsirTypeDecl } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { startCheckersWith } from "../src/tsapi.ts"
import type { CheckerProcess } from "../src/tsapi.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-504: the order of the fields of a record and of the variants of a union follows from the source: as written; where nothing is
 * written, by name. The checker's order changes with its version, with the order of the imports and with the names of the files. */
const REPO = resolve(import.meta.dirname, "../../..")
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})
afterEach(() => startCheckersWith(undefined))

async function extracted(files: Readonly<Record<string, string>>): ReturnType<typeof extractProgram> {
  const dir = mkdtempSync(join(tmpdir(), "type-order-"))
  dirs.push(dir)
  symlinkSync(join(REPO, "node_modules"), join(dir, "node_modules"))
  const all = { "package.json": `{"type":"module"}`, "tsconfig.json": programConfig({ compilerOptions: { target: "es2024", strict: true, exactOptionalPropertyTypes: true, module: "nodenext", noEmit: true, allowImportingTsExtensions: true, skipLibCheck: true, types: [] }, include: ["src"] }), ...files }
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  return extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
}

const listOf = (type: TsirTypeDecl): string => ("fields" in type ? type.fields.map((field) => field.name) : "variants" in type ? type.variants.map((variant) => String(variant.tag)) : []).join(" ")
/** Each type of `src/main.ts` with its fields or variants, and what is refused. */
async function shape(files: Readonly<Record<string, string>>): Promise<{ readonly types: Readonly<Record<string, string>>; readonly refused: readonly string[] }> {
  const { program, outcomes } = await extracted(files)
  return { types: Object.fromEntries(program.modules.find((m) => m.path === "src/main.ts")!.types.map((type) => [type.name, listOf(type)])), refused: outcomes.filter((o) => o.codes.length > 0).map((o) => `${o.decl} ${o.codes.join()}`) }
}

const ONE = `export interface Base { readonly z: string; readonly y: number }
export interface Same { readonly k: "s1"; readonly p: number }
export const make1 = (p: number) => ({ t: "one" as const, p })`
const TWO = `export interface Other { readonly m: string; readonly b: number }
export interface Same { readonly k: "s2"; readonly q: number }
export const make2 = (q: number) => ({ t: "two" as const, q })`
const fromOne = (path: string): string => `import type { Base, Same as S1 } from "${path}"\nimport { make1 } from "${path}"`
const fromTwo = (path: string): string => `import type { Other, Same as S2 } from "${path}"\nimport { make2 } from "${path}"`
const main = (...imports: readonly string[]): string => `${imports.join("\n")}
import * as Data from "effect/Data"
export interface Both extends Other, Base { readonly own: string }
export type Declared = S2 | S1
export class Allow extends Data.TaggedClass("Allow")<{ readonly subject: string; readonly millis: number }> {}
export const omitted = (x: Omit<Both, "own">): string => x.z
export const picked = (x: Pick<Both, "z" | "m" | "own">): string => x.z
export const inline = (x: { readonly d: string; readonly a: number }): string => x.d
export const undeclared = (x: S2 | S1 | { readonly k: "s0"; readonly r: number }): string => x.k
export const inferred = (flag: boolean) => flag ? make2(1) : make1(2)
export const declared = (x: Declared): number => x.k === "s1" ? x.p : x.q
`
// `main.ts` comes after the files of the bases, so the checker reads those in the order of their names.
const written = { "src/main.ts": main(fromOne("./b1.ts"), fromTwo("./b2.ts")), "src/b1.ts": ONE, "src/b2.ts": TWO }

describe("the order of fields and variants is the source's (T-P6-504)", () => {
  it("as written; `_tag` where the constructor writes it; by name where nothing is written", async () => {
    const { types, refused } = await shape(written)
    expect(refused).toEqual([])
    const listed = (name: string): readonly string[] => Object.entries(types).filter(([each]) => each.startsWith(`${name}-`)).map(([, list]) => list)
    // Its own first, then the bases in the order `extends` names them.
    expect(types["Both"]).toBe("own m b z y")
    expect(types["Declared"]).toBe("s2 s1")
    // `new Allow(…)` assigns the given fields and then `_tag`.
    expect(types["Allow"]).toBe("subject millis _tag")
    expect(listed("RecordAD")).toEqual(["d a"])
    // Two bases that no `extends` joins any more.
    expect(listed("RecordBMYZ")).toEqual(["b m y z"])
    expect(listed("RecordMOwnZ")).toEqual(["own m z"])
    // Nobody declares these unions, so their variants go by tag.
    expect(listed("UnionS0S1S2")).toEqual(["s0 s1 s2"])
    expect(listed("UnionOneTwo")).toEqual(["one two"])
  })

  it.each([
    ["the two imports are swapped", { ...written, "src/main.ts": main(fromTwo("./b2.ts"), fromOne("./b1.ts")) }],
    ["the files of the two bases are swapped", { "src/main.ts": main(fromOne("./b2.ts"), fromTwo("./b1.ts")), "src/b2.ts": ONE, "src/b1.ts": TWO }],
    ["a file is in another folder", { "src/main.ts": main(fromOne("./zz/b1.ts"), fromTwo("./b2.ts")), "src/zz/b1.ts": ONE, "src/b2.ts": TWO }],
  ])("nothing changes when %s", async (_, files) => {
    expect(await shape(files)).toEqual(await shape(written))
  })
})

/** The order of the fields of the record that holds `field`. */
const holding = async (files: Readonly<Record<string, string>>, field: string): Promise<readonly string[]> => Object.values((await shape(files)).types).filter((list) => list.split(" ").includes(field))

it.each([
  ["a base of its own in each file", "interface M extends P1 {}\ninterface P1 { readonly z: string; readonly y: number }", "interface M extends P2 {}\ninterface P2 { readonly b: string; readonly a: number }"],
  ["a base in one file, fields in the other", "interface M extends P1 {}\ninterface P1 { readonly z: string; readonly y: number }", "interface M { readonly b: string; readonly a: number }"],
  ["fields in both files", "interface M { readonly z: string; readonly y: number }", "interface M { readonly b: string; readonly a: number }"],
])("an interface merged from two files has its fields by name, whichever file is first: %s (T-P6-504)", async (_, one, two) => {
  const inGlobal = (text: string): string => `export {}\ndeclare global {\n${text}\n}`
  for (const [first, second] of [[one, two], [two, one]] as const) {
    const files = { "src/g1.ts": inGlobal(first), "src/g2.ts": inGlobal(second), "src/main.ts": "export interface K extends M { readonly own: string }\nexport const f = (x: M): string => x.z\nexport const g = (x: K): string => x.z" }
    expect(await holding(files, "z")).toEqual(expect.arrayContaining(["a b y z", "a b own y z"]))
  }
})

it("a literal with a spread has its keys as it writes them, a literal key in brackets too (T-P6-504)", async () => {
  const main = `interface Held { readonly n: number; readonly c: number }
export const near = (x: Held) => ({ z: 1, ...x, a: 2 })
export const computed = (x: Held) => ({ y: 1, ["w"]: 5, ...x, ["b"]: 2 })
const k = "v"
export const named = (x: { readonly n: number; readonly k: number }) => ({ x: 1, [k]: 5, ...x, b: 2 })`
  const listed = async (field: string): Promise<readonly string[]> => holding({ "src/main.ts": main }, field)
  // `[k]` is computed: at the end, and not at the place of the field `k`.
  expect([await listed("z"), await listed("y"), await listed("x")]).toEqual([["z n c a"], ["y w n c b"], ["x n k b v"]])
})

it("the keys of a tagged data class are refused, because Node gives them in the order of the argument, with `_tag` last (T-P6-504)", async () => {
  class Allow extends Data.TaggedClass("Allow")<{ readonly subject: string; readonly millis: number }> {}
  expect(Object.keys(new Allow({ millis: 1, subject: "" }))).toEqual(["millis", "subject", "_tag"])
  const { refused } = await shape({ "src/main.ts": `import * as Data from "effect/Data"
export class Allow extends Data.TaggedClass("Allow")<{ readonly subject: string; readonly millis: number }> {}
export const keys = (x: Allow): readonly string[] => Object.keys(x)
export const json = (x: Allow): string => JSON.stringify(x)
export const each = (x: Allow): string => { let s = ""; for (const k in x) s += k; return s }
` })
  expect(refused).toEqual(["v:src/main.ts#keys TSL-E305", "v:src/main.ts#json TSL-E305", "v:src/main.ts#each TSL-E233"])
})

type Reversed = "properties" | "members"
/** What puts back what {@link listBackwards} changed in the class of the checker's types. */
let putBack: (() => void) | undefined
afterEach(() => {
  putBack?.()
  putBack = undefined
})

/** Every checker started from here on lists the properties of a type, or the members of a union, from the last to the first. */
function listBackwards(which: Reversed): { count: number } {
  const lists = { count: 0 }
  const reversed = <T>(list: readonly T[]): readonly T[] => {
    if (list.length > 1) lists.count++
    return [...list].reverse()
  }
  interface UnionLike { isUnionType(): boolean; getTypes(): readonly unknown[] | undefined }
  /** The members come from a method of the type itself, so its class is changed when the checker gives the first type. */
  const reverseMembersOf = (answer: unknown): void => {
    const type = (Array.isArray(answer) ? answer.find((each) => each !== undefined) : answer) as Partial<UnionLike> | undefined
    if (putBack !== undefined || typeof type !== "object" || type === null || typeof type.getTypes !== "function") return
    let owner = type as object
    while (!Object.hasOwn(owner, "getTypes")) owner = Object.getPrototypeOf(owner) as object
    const own = owner as UnionLike
    const { getTypes } = own
    own.getTypes = function (this: UnionLike) {
      const list = getTypes.call(this)
      return list !== undefined && this.isUnionType() ? reversed(list) : list
    }
    putBack = () => {
      own.getTypes = getTypes
    }
  }
  /** `target` with some of its members replaced; the others run on `target` itself. */
  const over = <T extends object>(target: T, replaced: Readonly<Record<string, unknown>>): T =>
    new Proxy(target, {
      get(of, key) {
        if (typeof key === "string" && Object.hasOwn(replaced, key)) return replaced[key]
        const value: unknown = Reflect.get(of, key, of)
        return typeof value === "function" ? value.bind(of) : value
      },
    })
  startCheckersWith((_cwd, start) => {
    const process = start()
    return over(process, {
      updateSnapshot: (opening: Parameters<CheckerProcess["updateSnapshot"]>[0]) => {
        const snapshot = process.updateSnapshot(opening)
        const backwards = (project: ReturnType<typeof snapshot.getProjects>[number]) => {
          const { checker } = project
          if (which === "properties") return over(project, { checker: over(checker, { getPropertiesOfType: (type: Parameters<typeof checker.getPropertiesOfType>[0]) => reversed(checker.getPropertiesOfType(type)) }) })
          const watched = new Proxy(checker, {
            get(of, key) {
              const value: unknown = Reflect.get(of, key, of)
              if (typeof value !== "function") return value
              return (...args: unknown[]) => {
                const answer: unknown = value.apply(of, args)
                reverseMembersOf(answer)
                return answer
              }
            },
          })
          return over(project, { checker: watched })
        }
        return over(snapshot, {
          getProject: (path: string) => {
            const project = snapshot.getProject(path)
            return project === undefined ? undefined : backwards(project)
          },
          getProjects: () => snapshot.getProjects().map(backwards),
        })
      },
    })
  })
  return lists
}

/** The whole answer for a project: the program, and each declaration with its codes and messages. */
const answer = async (tsconfig: string, repoRoot: string): Promise<unknown> => {
  const { program, outcomes } = await extractProgram(tsconfig, { repoRoot })
  return { modules: program.modules, diagnostics: program.diagnostics, outcomes }
}

describe.each<[Reversed]>([["properties"], ["members"]])("a checker that lists the %s in another order (T-P6-504, T-P6-529)", (which) => {
  it("gives the same types", async () => {
    const before = await shape(written)
    const lists = listBackwards(which)
    expect(await shape(written)).toEqual(before)
    expect(lists.count).toBeGreaterThan(which === "properties" ? 10 : 2)
  })

  // Projects whose list of types, codes or messages followed the checker before T-P6-529.
  it.each(["front/test/fixtures/adapter-async", "front/test/fixtures/claimed-element-types", "front/test/fixtures/field-callee", "front/test/fixtures/library-container-names/class", "front/test/fixtures/other-modules", "front/test/fixtures/nil-key-at-open-union/calls", "front/test/fixtures/untagged-record-union", "front/test/fixtures/literal-or-record-union", "front/test/fixtures/string-or-array-unions", "front/test/fixtures/substitution-base", "front/test/fixtures/types/enum-collision", "translate/test/fixtures/false-theorems", "translate/test/fixtures/math-computed-member/refused"])("gives the same answer for %s, with its refusals", async (project) => {
    const tsconfig = join(REPO, "packages", project, "tsconfig.json")
    const before = await answer(tsconfig, REPO)
    listBackwards(which)
    expect(await answer(tsconfig, REPO)).toEqual(before)
  })

  // The guard for new code: what takes an order from the checker changes one of these programs.
  it("gives the committed TSIR of the whole corpus", { timeout: 600_000 }, async () => {
    const { buildGoldens } = (await import(join(REPO, "scripts/gen-tsir-goldens.mjs"))) as { buildGoldens: () => Promise<{ files: Readonly<Record<string, string>> }> }
    const lists = listBackwards(which)
    const { files } = await buildGoldens()
    const all = Object.entries(files)
    expect(all.length).toBeGreaterThan(50)
    expect(all.filter(([path, text]) => readFileSync(join(REPO, "fixtures/golden/tsir", basename(path)), "utf8") !== text).map(([path]) => basename(path))).toEqual([])
    expect(lists.count).toBeGreaterThan(100)
  })
})

describe("one record with no name, spelled in two orders (T-P6-529)", () => {
  const F = "readonly f: { readonly a: number; readonly b: string }"
  const G = "readonly g: { readonly b: string; readonly a: number }"
  it("has the order of the spelling that is first in the source, whatever the checker lists first", async () => {
    const files = { "src/main.ts": `interface Z { ${F}; ${G} }\nexport const h = (x: Z): number => x.f.a` }
    expect(await holding(files, "a")).toEqual(["a b"])
    listBackwards("properties")
    expect(await holding(files, "a")).toEqual(["a b"])
  })

  it("does not follow the names of the files that an interface is merged from", async () => {
    const inGlobal = (text: string): string => `export {}\ndeclare global {\n  interface M { ${text} }\n}`
    const main = "export const h = (x: M): number => x.f.a"
    const [one, two] = [await holding({ "src/g1.ts": inGlobal(F), "src/g2.ts": inGlobal(G), "src/main.ts": main }, "a"), await holding({ "src/g1.ts": inGlobal(G), "src/g2.ts": inGlobal(F), "src/main.ts": main }, "a")]
    expect([one, two]).toEqual([["a b"], ["a b"]])
  })
})
