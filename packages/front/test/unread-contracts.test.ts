import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { documentedContracts } from "../src/documented-contracts.ts"
import { extractTypeValid } from "../src/index.ts"
import { programConfig } from "./support/program-config.ts"

/* T-P6-697: a contract in the words of a comment, or in a declaration file, is named, and no input that it can forbid counts. */

async function read(files: string | Readonly<Record<string, string>>) {
  const dir = mkdtempSync(join(tmpdir(), "tslean-unread-contracts-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./*.ts"] }))
    for (const [name, text] of Object.entries(typeof files === "string" ? { "a.ts": files } : files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true })
      writeFileSync(join(dir, name), text)
    }
    const { program, unreadRequires } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir, schemaDomains: true })
    return {
      said: program.diagnostics.filter(({ code }) => /^TSL-E26/.test(code)).map(({ code, category, span, message }) =>
        `${span.file}:${String(span.line)}:${String(span.column)} ${code} ${category} ${/`(@.*?)`, and/.exec(message)?.[1] ?? message}`),
      unread: Object.fromEntries([...unreadRequires].map(([id, what]) => [id.slice(id.indexOf("#") + 1), what])),
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const f = "export function f(n: number, a: number): number { return n + a }"
const comment = (text: string, line: number): string => `comment \`@requires ${text}\` on line ${String(line)}`

describe("a contract that is not read (T-P6-697)", { timeout: 120_000 }, () => {
  it("in the words of a comment is named, and the inputs of its function are not known", async () => {
    const rows: readonly (readonly [string, readonly string[], Readonly<Record<string, string>>])[] = [
      [`/** @requires n >= 1 */\n${f}`, ["a.ts:1:5 TSL-E264 advisory @requires n >= 1"], { f: comment("n >= 1", 1) }],
      [`// @requires n >= 1\n${f}`, ["a.ts:1:4 TSL-E264 advisory @requires n >= 1"], { f: comment("n >= 1", 1) }],
      [`/**\n * Adds.\n * @param n the first\n * @requires n >= 1\n *   && a >= 1\n * @returns the sum\n */\n${f}`, ["a.ts:4:4 TSL-E264 advisory @requires n >= 1 && a >= 1"], { f: comment("n >= 1 && a >= 1", 4) }],
      [`/** Adds. @require: n is positive */\n${f}`, ["a.ts:1:11 TSL-E264 advisory @requires n is positive"], { f: comment("n is positive", 1) }],
      [`/** @requires n >= 1 @ensures __result >= 1 */\n${f}`, ["a.ts:1:5 TSL-E264 advisory @requires n >= 1", "a.ts:1:22 TSL-E264 advisory @ensures __result >= 1"], { f: comment("n >= 1", 1) }],
      // A promise forbids no input.
      [`/** @ensures __result >= 1 */\n${f}`, ["a.ts:1:5 TSL-E264 advisory @ensures __result >= 1"], {}],
      [`${f} // @requires n >= 1`, [`a.ts:1:${String(f.length + 5)} TSL-E264 advisory @requires n >= 1`], { f: comment("n >= 1", 1) }],
      // Above a member only that member; above a class each of its functions; where the syntax tree shows no function, each of the file.
      ["export class A {\n  /** @requires k >= 1 */\n  m(k: number): number { return k }\n  o(k: number): number { return k }\n}", ["a.ts:2:7 TSL-E264 advisory @requires k >= 1"], { "A.m": comment("k >= 1", 2) }],
      ["/** @requires k >= 1 */\nexport class A {\n  m(k: number): number { return k }\n  o(k: number): number { return k }\n}", ["a.ts:1:5 TSL-E264 advisory @requires k >= 1"], { "A.constructor": comment("k >= 1", 1), "A.m": comment("k >= 1", 1), "A.o": comment("k >= 1", 1) }],
      [`${f}\n/** @requires n >= 1 */`, ["a.ts:2:5 TSL-E264 advisory @requires n >= 1"], { f: comment("n >= 1", 2) }],
    ]
    for (const [source, said, unread] of rows) expect(await read(`${source}\n`), source).toEqual({ said, unread })
  })

  it("prose above a function is not named, but its inputs are not known; and a remark on the file, a module and a tag of something else are nothing", async () => {
    expect(await read(`/** @requires a network */\n${f}\n`)).toEqual({ said: [], unread: { f: comment("a network", 1) } })
    const rows = [
      `/** @requires module:n/a>b */\n${f}`, `/** @requires {@link module:n} */\n${f}`, `/** @requires */\n${f}`, `/** @required n >= 1 */\n${f}`, `/** Reads \`@requires n >= 1\` and {@requires n >= 1} */\n${f}`,
      `/** requires n >= 1 */\n${f}`, `${f}\n/** @requires a network */`, `${f}\nexport const s = "/** @requires n >= 1 */"`, `/** @param n >= 1 */\n${f}`, `/** See me@requires.n */\n${f}`,
    ]
    for (const source of rows) expect(await read(`${source}\n`), source).toEqual({ said: [], unread: {} })
  })

  it("is nothing beside an annotation that says the same, and stays beside another", async () => {
    expect(await read(`/** @requires n >= 1. */\n//@ requires n>=1\n${f}\n`)).toEqual({ said: [], unread: {} })
    expect(await read(`/** @requires n >= 2 */\n//@ requires n >= 1\n${f}\n`)).toEqual({ said: ["a.ts:1:5 TSL-E264 advisory @requires n >= 2"], unread: { f: comment("n >= 2", 1) } })
    // Of two comments the first is quoted.
    expect((await read(`/** @requires n >= 2 @requires a >= 3 */\n${f}\n`)).unread).toEqual({ f: comment("n >= 2", 1) })
    // An annotation that is not read comes first in the row of the function.
    expect((await read(`/** @requires n >= 2 */\n//@ requires n >=\n${f}\n`)).unread).toEqual({ f: "`//@ requires`" })
  })

  it("in a declaration file of the project is named, and in one of a package not", async () => {
    const declared = "//@ requires n >= 1\nexport declare function g(n: number): number\n/** @requires n >= 1 */\nexport declare function h(n: number): number\n"
    const none = "TSL-E261 error Spec annotation is not attached to a function: it stands in a declaration file, of which nothing is extracted"
    const files = { "a.ts": `import type { g } from "p"\nexport type G = typeof g\n${f}\n`, "d.d.ts": declared, "node_modules/p/package.json": '{ "name": "p", "types": "index.d.ts" }', "node_modules/p/index.d.ts": declared }
    expect(await read(files)).toEqual({ said: [`d.d.ts:1:1 ${none}`, "d.d.ts:3:5 TSL-E264 advisory @requires n >= 1"], unread: {} })
  })
})

describe("what the words of a comment say (T-P6-697)", () => {
  const conditions = (text: string): readonly boolean[] => documentedContracts(text).map(({ isCondition }) => isCondition)

  it("is a condition with an operator, and not with an arrow or a path", () => {
    for (const text of ["n > 0", "n<m", "a === b", "a != b", "!done", "a && b", "a || b", "n ≥ 1", "it is so that (!done)"]) expect(conditions(`// @requires ${text}`), text).toEqual([true])
    for (const text of ["jsmin/parser", "a => b", "a -> b", "wow!", "a, b & c", "Array.isArray"]) expect(conditions(`// @requires ${text}`), text).toEqual([false])
  })

  it("ends at the next tag, at an empty line and with the comment", () => {
    expect(documentedContracts("/**\r\n * @requires n >= 1\r\n *\r\n * Then prose. */").map(({ text }) => text)).toEqual(["n >= 1"])
    expect(documentedContracts("/* @exact p\n@Ensures x > 1*/").map(({ tag, text }) => [tag, text])).toEqual([["exact", "p"], ["ensures", "x > 1"]])
  })
})
