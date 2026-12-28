import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-561: an interface of the program, or of a package, merges with the library's and declares a member with a number for a name. The
 * value has no such member, so a read that the checker types by it is refused, `TSL-E214`, by the file that adds it. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

/** What each function of `a.ts` becomes: `extracted`, or its codes, with the key and the file or package that a `TSL-E214` names. */
async function outcomes(files: Readonly<Record<string, string>>, functions: Readonly<Record<string, string>>, options: Readonly<Record<string, unknown>> = {}): Promise<Readonly<Record<string, string>>> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-library-element-"))
  scratch.push(dir)
  const compilerOptions = { target: "ES2025", lib: ["es2025"], strict: true, noUncheckedIndexedAccess: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [], ...options }
  const text = Object.entries(functions).map(([name, body]) => `export const ${name} = ${body}\n`).join("")
  for (const [name, content] of Object.entries({ "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts"] }), ...files, "a.ts": `${files["a.ts"] ?? ""}${text}` })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), content)
  }
  const e = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const said = new Map(e.program.diagnostics.map((d) => [d.span.line, /the element at `(.+)` is typed by a member that (.+) adds to a type of the library/.exec(d.message)]))
  return Object.fromEntries(
    e.outcomes.filter((o) => o.decl.startsWith("v:a.ts#")).map((o) => {
      const added = said.get(o.span!.line)
      return [o.decl.slice("v:a.ts#".length), o.status === "extracted" ? "extracted" : [...o.codes, ...(added ? [added[1], "by", added[2]] : [])].join(" ")]
    }),
  )
}

const every = (functions: Readonly<Record<string, string>>, outcome: string): Readonly<Record<string, string>> => Object.fromEntries(Object.keys(functions).map((name) => [name, outcome]))

const LISTS = { "own.d.ts": "interface ReadonlyArray<T> { 5: T }\ninterface Array<T> { 5: T }\n" }

describe("a read of a numbered member that is added to a type of the library is refused (T-P6-561)", () => {
  it("of a list: by a number, its text, a constant, a type of literals, and a pattern", async () => {
    const functions = {
      number: "(s: readonly number[]): number => s[5]",
      text: `(s: readonly number[]): number => s["5"]`,
      mutable: "(s: number[]): number => s[5]",
      constant: "(s: readonly number[]): number => { const k = 5; return s[k] }",
      literal: "(s: readonly number[], k: 5): number => s[k]",
      either: "(s: readonly number[], k: 4 | 5): number | undefined => s[k]",
      absent: "(s: readonly number[] | undefined): number | undefined => s?.[5]",
      nested: "(s: readonly (readonly number[])[]): number | undefined => s[0]?.[5]",
      pattern: "(s: readonly number[]): number => { const [, , , , , b] = s; return b }",
      defaulted: "(s: readonly number[]): number => { const [, , , , , b = 0] = s; return b }",
      parameter: "([, , , , , b]: readonly number[]): number => b",
      callback: "(s: readonly (readonly number[])[]): readonly number[] => s.map(([, , , , , b]) => b)",
    }
    expect(await outcomes(LISTS, functions)).toEqual(every(functions, "TSL-E214 5 by own.d.ts"))
  })

  it("of a string, whose added member claims a letter", async () => {
    const functions = {
      letter: `(s: string): "a" => s[0]`,
      compared: `(s: string): boolean => s[0] === "a"`,
      literals: `(s: "xy" | "z"): "a" => s[0]`,
    }
    expect(await outcomes({ "own.d.ts": `interface String { 0: "a" }\n` }, functions)).toEqual(every(functions, "TSL-E214 0 by own.d.ts"))
  })

  it("of a number and a boolean, which have no elements", async () => {
    const own = { "own.d.ts": "interface Number { [n: number]: number }\ninterface Boolean { 0: number }\n" }
    expect(await outcomes(own, { number: "(n: number) => n[0]", boolean: "(b: boolean): number => b[0]" })).toEqual({ number: "TSL-E214", boolean: "TSL-E214 0 by own.d.ts" })
  })

  it("added by `declare global`, by an interface that the library's is made to extend, and by a package", async () => {
    const functions = { sixth: "(s: readonly number[]): number => s[5]" }
    expect(await outcomes({ "a.ts": "declare global { interface ReadonlyArray<T> { 5: T } }\n" }, functions)).toEqual({ sixth: "TSL-E214 5 by a.ts" })
    expect(await outcomes({ "own.d.ts": "interface Long<T> { 5: T }\ninterface ReadonlyArray<T> extends Long<T> {}\n" }, functions)).toEqual({ sixth: "TSL-E214 5 by own.d.ts" })
    const files = {
      "node_modules/long/package.json": `{ "name": "long", "version": "1.0.0", "types": "index.d.ts" }`,
      "node_modules/long/index.d.ts": "declare global { interface ReadonlyArray<T> { 5: T } }\nexport {}\n",
      "a.ts": `import type {} from "long"\n`,
    }
    expect(await outcomes(files, functions)).toEqual({ sixth: "TSL-E214 5 by the package long" })
  })

  it("the other reads of the same values lose nothing", async () => {
    const functions = {
      other: "(s: readonly number[]): number | undefined => s[4]",
      unknown: "(s: readonly number[], i: number): number | undefined => s[i]",
      before: "(s: readonly number[]): number | undefined => { const [, , , , b] = s; return b }",
      tuple: "(s: readonly [number, number]): number => s[1]",
      labelled: "(s: readonly [a: number, b: number]): number => { const [x] = s; return x + s[1] }",
      long: "(s: readonly [number, number, number, number, number, number]): number => s[5]",
      record: "(s: { readonly 5: number }): number => s[5]",
      ownRecord: "(s: Own): number => s[5]",
      ownPattern: "(s: Own): number => { const { a } = s; return a }",
      match: "(s: string): string => { const m = s.match(/a/); return m === null ? '' : m[0] }",
      mapped: "(s: Doubled<readonly [a: number, b: number]>): number => s[0]",
      claimed: `(s: ReadonlySet<string>): string => { const q = (x: ReadonlySet<string>): x is ReadonlySet<string> & { readonly 0: string } => true; return q(s) ? s[0] : "" }`,
      map: "(s: ReadonlyMap<number, number>): number | undefined => s.get(5)",
      letter: "(s: string): string | undefined => s[5]",
    }
    const types = "interface Own { readonly 0: number; readonly 5: number; readonly a: number }\ntype Doubled<T> = { readonly [K in keyof T]: T[K] }\n"
    expect(await outcomes({ ...LISTS, "a.ts": types }, functions)).toEqual(every(functions, "extracted"))
  })
})
