import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Effect, Exit } from "effect"
import { describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { extractCached } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import * as node from "./fixtures/effect-import-names/input.ts"

/** T-P6-288: a function of Effect is the one that Effect exports, whatever the program calls it. `import { fail as succeed }` was modelled as `succeed`, with
 * no diagnostic. Each function of the fixture is named for the function of Effect that runs in Node, and that is asked of Node here too. */

const REPO = join(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/effect-import-names"
const load = () => extractCached(`${DIR}/tsconfig.json`, REPO)
const rows = async (file: string) =>
  Object.fromEntries((await load()).outcomes.filter((o) => o.decl.includes(`/${file}.ts#`)).map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.status === "refused" ? o.codes.join(",") : o.status]))

/** What the one `return` of each function of a file calls. */
const called = async (file: string) =>
  Object.fromEntries((await load()).program.modules.find((m) => m.path === `${DIR}/${file}.ts`)!.functions.map((f) => {
    const value = (f.body[0] as { readonly value?: TsirExpr }).value
    return [f.name, value?.k === "libCall" ? value.model.replace("pkg:effect/Effect#", "") : value?.k]
  }))

const EXPECTED = {
  isFail: "fail", isSucceed: "succeed", isSucceedOfFunction: "succeed", isMap: "map", isSucceedOwnName: "succeed", isCatch: "catch",
  isFailHandedOn: "fail", isSucceedHandedOn: "succeed", isFlatMapHandedOn: "flatMap", isSyncHandedOn: "sync",
  isFailByDefault: "fail", isFailByNamedDefault: "fail",
  isSucceedByNamespace: "succeed", isCatchByNamespace: "catch", isSucceedOfAll: "succeed", isSucceedOfRenamed: "succeed",
}

describe("a function of Effect has the name that Effect exports (T-P6-288)", () => {
  it("the model calls it, by each way of an import", async () => {
    expect(await called("input")).toEqual(EXPECTED)
    expect(await called("others")).toMatchObject({ isFailByImportEquals: "fail", own: "call" })
  })

  it("Node runs the same one", () => {
    const failure = Exit.fail(1)
    for (const name of ["isFail", "isFailHandedOn", "isFailByDefault", "isFailByNamedDefault"] as const) expect(Effect.runSyncExit(node[name]()), name).toEqual(failure)
    for (const name of ["isSucceed", "isSucceedOwnName", "isSucceedHandedOn", "isSyncHandedOn", "isSucceedByNamespace", "isSucceedOfAll", "isSucceedOfRenamed"] as const) {
      expect(Effect.runSyncExit(node[name]()), name).toEqual(Exit.succeed(1))
    }
    expect(Effect.runSync(node.isSucceedOfFunction())()).toBe(1)
    expect([Effect.runSync(node.isMap(Effect.succeed(1))), Effect.runSync(node.isFlatMapHandedOn(Effect.succeed(1)))]).toEqual([2, 2])
    expect([Effect.runSync(node.isCatch(Effect.fail("no"))), Effect.runSync(node.isCatchByNamespace(Effect.fail("no")))]).toEqual([2, 2])
  })

  it("a value of Effect is refused with one code and one name, whatever the program calls it", async () => {
    expect(await rows("input")).toMatchObject({ isGen: "extracted", isVoid: "TSL-E401", isVoidByNamespace: "TSL-E401", isVoidInShorthand: "TSL-E401", isModule: "TSL-E401" })
    const said = (await load()).program.diagnostics.filter((d) => d.span.file === `${DIR}/input.ts`).map((d) => d.message.replace(/^.*the Effect value /, ""))
    expect(said.sort()).toEqual(["Effect.Effect", "Effect.void", "Effect.void", "Effect.void"].map((name) => `${name} is not a row of EL-COMP-011 §4`))
  })

  it("the classes and services of Effect, and a function of the program with a name of Effect's", async () => {
    expect(await rows("others")).toEqual({
      OfClass: "typeOnly", OfError: "typeOnly", Plain: "typeOnly", OfSchema: "typeOnly", readPlain: "extracted", Db: "typeOnly", Port: "typeOnly",
      isSome: "TSL-E401", succeed: "extracted", own: "extracted", isFailByImportEquals: "extracted",
    })
    expect((await load()).program.diagnostics.filter((d) => d.span.file === `${DIR}/others.ts`).map((d) => d.message)).toEqual([expect.stringContaining("Option.some is not a row")])
  })

  it("a function of another package has the name that the package exports too", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-import-names-"))
    try {
      const write = (path: string, text: string): void => writeFileSync(join(dir, path), text)
      mkdirSync(join(dir, "node_modules/other"), { recursive: true })
      write("node_modules/other/package.json", JSON.stringify({ name: "other", version: "1.0.0", type: "module", types: "./index.d.ts" }))
      write("node_modules/other/index.d.ts", "export declare function one(n: number): number\nexport declare function two(n: number): number\n")
      write("tsconfig.json", programConfig({ compilerOptions: { strict: true, noEmit: true, module: "nodenext", target: "es2022", types: [] }, files: ["a.ts"] }))
      write("a.ts", 'import { one as two, two as one } from "other"\nexport const first = (n: number): number => two(n)\nexport const second = (n: number): number => one(n)\n')
      const { program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
      const named = (line: number): string[] => program.diagnostics.filter((d) => d.span.line === line).flatMap((d) => d.message.match(/`other\/other#\w+`/g) ?? [])
      expect([named(2), named(3)]).toEqual([["`other/other#one`"], ["`other/other#two`"]])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
