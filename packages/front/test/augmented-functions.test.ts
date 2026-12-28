import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import type { Extraction } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-96: a function the file declares once, to which another declaration of the name adds a call signature. A call may be
 * typed by the added one, which TypeScript never checks against the body, so the function is refused `TSL-E230` and its
 * callers with it (`TSL-E217`). An overload set the file writes: `overloaded-functions.test.ts`. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

function project(files: Readonly<Record<string, readonly string[]>>): Promise<Extraction> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-augmented-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2022", lib: ["es2022"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }, include: ["src"] }))
  mkdirSync(join(dir, "src"))
  for (const [name, lines] of Object.entries(files)) writeFileSync(join(dir, "src", name), [...lines, ""].join("\n"))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
}

/** `<module>#<name> <status> <codes>` of every value declaration, sorted. */
const values = (e: Extraction): readonly string[] =>
  e.outcomes.filter((o) => o.decl.startsWith("v:src/") && o.status !== "reexport").map((o) => [o.decl.slice("v:src/".length), o.status, ...o.codes].join(" ")).sort()
const functionsOf = (e: Extraction): readonly string[] => e.program.modules.flatMap((m) => m.functions.map((f) => f.name)).sort()

const WIDE = "export function wide(x: number): number { return x }"
const CALLER = "export function w(): 1 | 2 { return wide(7) }"
const REFUSED = ["a.ts#wide refused TSL-E230", "b.ts#w refused TSL-E217"]

describe("a function to which another declaration adds a call signature is refused, TSL-E230 (T-P6-96)", () => {
  it("each augmented function at its declaration, naming the cause, and what calls or passes it; the others are extracted", async () => {
    const e = await project({
      "a.ts": [
        "export function open(x: number | string): number | string { return typeof x === \"string\" ? x.length : \"lie\" }",
        WIDE,
        "export function plain(x: number): number { return x }",
        "export function inside(): number { return wide(1) }",
      ],
      "b.ts": [
        "import { open, plain, wide } from \"./a.ts\"",
        "declare module \"./a.ts\" { export function open(x: number): number; export function wide(x: number): 1 | 2 }",
        "export function s(): number { return open(5) }",
        CALLER,
        "export function p(): number { return plain(7) }",
        "export function passed(xs: readonly number[]): readonly number[] { return xs.map((x) => wide(x)) }",
      ],
    })
    expect(values(e)).toEqual([
      "a.ts#inside refused TSL-E217",
      "a.ts#open refused TSL-E230",
      "a.ts#plain extracted",
      "a.ts#wide refused TSL-E230",
      "b.ts#p extracted",
      "b.ts#passed refused TSL-E217",
      "b.ts#s refused TSL-E217",
      "b.ts#w refused TSL-E217",
    ])
    expect(functionsOf(e)).toEqual(["p", "plain"])
    const located = e.program.diagnostics.filter((d) => d.code === "TSL-E230").map((d) => [d.span.file, d.span.line, /another declaration of (\w+) \(a module augmentation, for example\) adds a call signature/.exec(d.message)?.[1]])
    expect(located).toEqual([["src/a.ts", 1, "open"], ["src/a.ts", 2, "wide"]])
  })

  it("an augmentation that adds no call signature to the function changes nothing: another name, a type, a namespace of its name", async () => {
    const e = await project({
      "a.ts": [WIDE, "export function id<T>(x: T): T { return x }"],
      "b.ts": [
        "import { id, wide } from \"./a.ts\"",
        "declare module \"./a.ts\" {",
        "  export function other(x: number): number",
        "  export interface Shape { readonly a: number }",
        "  export namespace wide { const tag: string }",
        "}",
        "export function w(): number { return id(wide(7)) }",
      ],
    })
    expect(values(e)).toEqual(["a.ts#id__num extracted", "a.ts#wide extracted", "b.ts#w extracted"])
    expect(e.program.diagnostics.filter((d) => d.category === "error")).toEqual([])
  })

  it.each<readonly [string, Readonly<Record<string, readonly string[]>>, readonly string[]]>([
    ["through a declaration file", { "a.ts": [WIDE], "aug.d.ts": ["import \"./a.ts\"", "declare module \"./a.ts\" { export function wide(x: number): 1 | 2 }"], "b.ts": ["import { wide } from \"./a.ts\"", CALLER] }, REFUSED],
    ["through a module that re-exports it", { "a.ts": [WIDE], "index.ts": ["export * from \"./a.ts\""], "b.ts": ["import { wide } from \"./index.ts\"", "declare module \"./index.ts\" { export function wide(x: number): 1 | 2 }", CALLER] }, REFUSED],
    ["a default export", { "a.ts": [WIDE.replace("export", "export default")], "b.ts": ["import wide from \"./a.ts\"", "declare module \"./a.ts\" { export default function wide(x: number): 1 | 2 }", CALLER] }, REFUSED],
    ["a function of a script, by another script file", { "a.ts": [WIDE.replace("export ", ""), CALLER.replace("export ", "")], "b.d.ts": ["declare function wide(x: number): 1 | 2"] }, ["a.ts#w refused TSL-E217", "a.ts#wide refused TSL-E230"]],
    ["a function of a script, by `declare global`", { "a.ts": [WIDE.replace("export ", ""), CALLER.replace("export ", "")], "b.ts": ["export {}", "declare global { function wide(x: number): 1 | 2 }"] }, ["a.ts#w refused TSL-E217", "a.ts#wide refused TSL-E230"]],
    ["an added signature equal to the function's own", { "a.ts": [WIDE], "b.ts": ["import { wide } from \"./a.ts\"", "declare module \"./a.ts\" { export function wide(x: number): number }", "export function w(): number { return wide(7) }"] }, REFUSED],
    [
      "a generic function, once, whose instance is not emitted",
      { "a.ts": ["export function id<T>(x: T): T { return x }"], "b.ts": ["import { id } from \"./a.ts\"", "declare module \"./a.ts\" { export function id(x: number, y: number): 1 | 2 }", "export function g(): number { return id<number>(7) }"] },
      ["a.ts#id refused TSL-E230", "b.ts#g refused TSL-E217"],
    ],
  ])("%s", async (_, files, expected) => {
    const e = await project(files)
    expect(values(e)).toEqual(expected)
    expect(functionsOf(e)).toEqual([])
  })

  it("a method that an interface of the class's name overloads: its body is lowered, and no call of it is", async () => {
    const e = await project({
      "a.ts": ["export class C {", "  readonly n: number", "  constructor(n: number) { this.n = n }", "  m(x: number): number { return x }", "}"],
      "b.ts": [
        "import { C } from \"./a.ts\"",
        "declare module \"./a.ts\" { interface C { m(x: number): 1 | 2 } }",
        "export function u(c: C): 1 | 2 { return c.m(3) }",
        "export function fresh(): 1 | 2 { return new C(1).m(3) }",
      ],
    })
    expect(values(e)).toEqual(["a.ts#C.constructor extracted", "a.ts#C.m extracted", "b.ts#fresh refused TSL-E213", "b.ts#u refused TSL-E213"])
  })
})
