import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/* A brand on a text says nothing of its value. Which brand is one of Effect the adapter says, by the package that declares it and the key that marks it,
 * and not by the path of a file or by the name `Brand` (T-P6-807). */

const KEYED = `export declare const TypeId = "~effect/Brand"\nexport interface Brand<in out K extends string> { readonly [TypeId]: { readonly [P in K]: K } }\n`
const BY_SYMBOL = `export declare const TypeId: unique symbol\nexport interface Brand<in out K extends string> { readonly [TypeId]: { readonly [P in K]: K } }\n`
const WITH_MORE = `export declare const TypeId = "~effect/Brand"\nexport interface Brand<in out K extends string> { readonly [TypeId]: { readonly [P in K]: K }; readonly is: (x: string | number) => x is string }\n`
const MARKED_ELSE = `export interface Brand<K extends string> { readonly mark: K }\n`

/** Each copy has a version of its own: TypeScript takes two packages of one name and version for one. */
const COPIES = {
  renamed: { name: "effect", version: "4.0.0", brand: KEYED },
  fork: { name: "effect", version: "4.9.9", brand: WITH_MORE },
  marked: { name: "effect", version: "4.9.8", brand: MARKED_ELSE },
  old: { name: "effect", version: "3.10.0", brand: BY_SYMBOL },
  oldKeyed: { name: "effect", version: "3.10.1", brand: KEYED },
  unnumbered: { name: "effect", version: undefined, brand: KEYED },
  other: { name: "other", version: "1.0.0", brand: KEYED },
  otherSymbol: { name: "other-symbol", version: "1.0.0", brand: BY_SYMBOL },
} as const

const FORMS: Readonly<Record<string, string>> = {
  "a brand": `string & Brand<"Id">`,
  "the alias of the package": `Branded<string, "Id">`,
  "two brands": `string & Brand<"A"> & Brand<"B">`,
  "one that may be absent": `(string & Brand<"Id">) | undefined`,
  "one in a record": `{ readonly id: string & Brand<"Id"> }`,
  "a list": `readonly (string & Brand<"Id">)[]`,
  "an interface of the program that extends the brand": `string & Mine`,
  "a type made of its members": `string & Pick<Brand<"Id">, keyof Brand<"Id">>`,
}
/** Their refusal names a member whose key is a symbol. */
const BY_A_SYMBOL = ["old-6.ts", "old-7.ts"]
type Said = Map<string, { readonly status: string | undefined; readonly codes: readonly string[] | undefined; readonly says: string; readonly predicates: number }>

/** What is said of each file, and of two of them in a program that has only those, the last one first. */
const both = memoInTests(async (): Promise<readonly [all: Said, few: Said]> => {
  const root = mkdtempSync(join(tmpdir(), "tsl-brands-"))
  const write = (path: string, text: string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  for (const [folder, { name, version, brand }] of Object.entries(COPIES)) {
    write(`node_modules/${folder}/package.json`, JSON.stringify({ name, version, type: "module", exports: { "./*": { types: "./dist/*.d.ts" } } }))
    write(`node_modules/${folder}/dist/Brand.d.ts`, `${brand}export type Branded<A, K extends string> = A & Brand<K>\n`)
  }
  symlinkSync(join(import.meta.dirname, "../../../node_modules/effect"), join(root, "node_modules/effect"))
  const files: string[] = []
  for (const from of [...Object.keys(COPIES), "effect"]) {
    ;[...Object.values(FORMS), `number & Brand<"Id">`, `{ readonly n: number } & Brand<"Id">`, `string & Longer`, `string & { readonly [K in "~effect/Brand"]: { readonly Id: "Id" } }`].forEach((type, i) => {
      files.push(`${from}-${i}.ts`)
      write(files.at(-1)!, `import type { Brand, Branded } from "${from}/Brand"\nexport type All = Brand<"z"> | Branded<string, "z">\ninterface Mine extends Brand<"Mine"> {}\ninterface Longer extends Brand<"Longer"> { readonly own: number }\nexport type Own = Mine | Longer\nexport const f = (g: (s: ${type}) => number, s: ${type}): number => g(s)\n`)
    })
  }
  write("package.json", `{"type":"module"}`)
  const said = async (config: string, these: readonly string[]): Promise<Said> => {
    write(config, programConfig({ compilerOptions: { target: "ES2024", lib: ["ESNext"], types: [], strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, files: these }))
    const { program, outcomes } = await extractTypeValid(join(root, config), { repoRoot: root })
    return new Map(these.map((file) => {
      const outcome = outcomes.find(({ decl }) => decl === `v:${file}#f`)
      return [file, {
        status: outcome?.status,
        codes: outcome?.codes,
        says: program.diagnostics.filter(({ span }) => span.file === file && span.line === 6).map(({ message }) => message).join("\n"),
        predicates: program.modules.find(({ path }) => path === file)?.assumptions.filter(({ id }) => id.startsWith("a:predicate.")).length ?? 0,
      }]
    }))
  }
  return [await said("tsconfig.json", files), await said("tsconfig.few.json", BY_A_SYMBOL.toReversed())]
})
const extracted = async (): Promise<Said> => (await both())[0]
const rows = (from: readonly string[]): readonly (readonly [form: string, from: string, file: string])[] => from.flatMap((one) => Object.keys(FORMS).map((form, i) => [form, one, `${one}-${i}.ts`] as const))

describe("a brand of Effect on a text (T-P6-807)", { timeout: 120_000 }, () => {
  it.each(rows(["effect", "renamed"]))("is a text: %s, of `%s`", async (_, __, file) => {
    expect((await extracted()).get(file)).toMatchObject({ status: "extracted", codes: [] })
  })
  it.each(rows(["old", "oldKeyed", "unnumbered"]))("is refused as every type of a release out of range: %s, of `%s`", async (_, __, file) => {
    const { codes, says } = (await extracted()).get(file)!
    expect(codes).toEqual(["TSL-E408"])
    expect(says).toMatch(/is declared in (?:effect@3\.10\.[01]|an `effect` package that records no version), outside the governed Effect range/)
  })
  it.each(rows(["fork", "marked", "other"]))("is no brand where it has another member, or another package declares the key: %s, of `%s`", async (_, __, file) => {
    expect((await extracted()).get(file)?.codes).toEqual(["TSL-E108"])
  })
  it.each(rows(["otherSymbol"]))("is a text by a `unique symbol` of any package: %s, of `%s`", async (_, __, file) => {
    expect((await extracted()).get(file)).toMatchObject({ status: "extracted", codes: [] })
  })
  it("names the type, or the member that an interface of the program has from there", async () => {
    expect((await extracted()).get("old-0.ts")?.says).toContain("the type Brand is declared in effect@3.10.0")
    expect((await extracted()).get("oldKeyed-6.ts")?.says).toContain("the member ~effect/Brand is declared in effect@3.10.1")
  })
  it("names a member with a symbol for its key by that alone: the number the checker gives it differs between programs", async () => {
    const [all, few] = await both()
    for (const file of BY_A_SYMBOL) {
      expect(all.get(file)?.says).toContain("the member keyed by the symbol `TypeId` is declared in effect@3.10.0")
      expect(few.get(file)).toEqual(all.get(file))
    }
    expect([...all.values()].filter(({ says }) => says.includes("__@"))).toEqual([])
  })
  it("on a number, or a record, asks the release too", async () => {
    const all = await extracted()
    expect(["effect", "renamed", "old", "unnumbered"].map((from) => [all.get(`${from}-8.ts`)?.codes, all.get(`${from}-9.ts`)?.codes])).toEqual([[["TSL-E108"], []], [["TSL-E108"], []], [["TSL-E408"], ["TSL-E408"]], [["TSL-E408"], ["TSL-E408"]]])
  })
  it("with a member of the program beside it is none, and the release is asked all the same", async () => {
    const all = await extracted()
    expect(["effect", "renamed", "old", "oldKeyed"].map((from) => all.get(`${from}-10.ts`)?.codes)).toEqual([["TSL-E108"], ["TSL-E108"], ["TSL-E408"], ["TSL-E408"]])
  })
  it("the key alone, which the program writes, marks none", async () => {
    expect((await extracted()).get("effect-11.ts")?.codes).toEqual(["TSL-E108"])
  })
  it("a type predicate that the brand of a copy holds is assumed", async () => {
    const all = await extracted()
    expect(["effect-9.ts", "renamed-9.ts", "fork-9.ts"].map((file) => all.get(file)?.predicates)).toEqual([0, 0, 1])
  })
})
