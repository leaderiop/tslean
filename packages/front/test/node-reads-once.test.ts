import type * as ChildProcess from "node:child_process"
import { join } from "node:path"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { withProject } from "../src/project.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"
import { WrittenFiles } from "./support/written-files.ts"

/** T-P6-860: Node is asked once about a project that one process opens again, and again as soon as anything is another that the JavaScript of its files is made from. */

const asked = vi.hoisted(() => ({ times: 0 }))
vi.mock("node:child_process", async (original) => {
  const real = await original<typeof ChildProcess>()
  return {
    ...real,
    spawnSync: (program: string, args: readonly string[], options: Parameters<typeof real.spawnSync>[2]) => {
      asked.times++
      return real.spawnSync(program, args, { ...options, timeout: 60_000, killSignal: "SIGKILL" })
    },
  }
})

shareChecker()

const OPTIONS = { target: "es2022", module: "nodenext", moduleResolution: "nodenext", lib: ["es2022"], strict: true, noEmit: true, types: [] }
const UNREAD = "// @ts-ignore\nexport const r: RegExp = /(/"

describe("Node is asked about a project", () => {
  const files = new WrittenFiles("tsl-node-reads-once-")
  /** The errors of the project, and how often Node was asked for them. */
  const open = (name: string): readonly [errors: readonly string[], asked: number] => {
    asked.times = 0
    const errors = withProject({ repoRoot: join(files.root, name), tsconfig: "tsconfig.json" }, (project) => project.errors.map(({ code, span }) => `${span.file}:${span.line} ${code}`))
    return [errors, asked.times]
  }
  const write = (name: string, texts: Readonly<Record<string, string>>): void => {
    for (const [file, text] of Object.entries(texts)) files.write(`${name}/${file}`, text)
  }
  const config = (options: object): string => programConfig({ compilerOptions: { ...OPTIONS, ...options }, files: ["a.ts"] })
  const PACKAGE = { "node_modules/p/package.json": '{"name":"p","type":"module","types":"p.d.ts"}', "node_modules/p/p.d.ts": "export type P = 1  \n" }
  beforeEach(() => {
    write("one", { "a.ts": `import type { P } from "p"\nexport const p: P = 1\n${UNREAD}`, "package.json": '{"type":"module"}', "tsconfig.json": config({}), ...PACKAGE })
    open("one")
  })

  it("once, with the same answer each time", () => {
    expect([open("one"), open("one")]).toEqual([[["a.ts:4 TSL-E015"], 0], [["a.ts:4 TSL-E015"], 0]])
  })
  it.each<[string, Readonly<Record<string, string>>, readonly string[]]>([
    ["a file of it", { "a.ts": "export const r = /x/" }, []],
    ["an option", { "tsconfig.json": config({ target: "es2021" }) }, ["a.ts:4 TSL-E015"]],
    ["the form in which Node loads a file", { "package.json": "{}", "a.ts": UNREAD }, ["a.ts:2 TSL-E015"]],
    ["a declaration of a package, which says whether an import is written", { "node_modules/p/p.d.ts": "export type P = 1; \n" }, ["a.ts:4 TSL-E015"]],
  ])("again after a change of %s", (_, change, errors) => {
    // The first opening shows that what the earlier rows wrote is known.
    expect(open("one")[1]).toBe(0)
    write("one", change)
    expect(open("one")).toEqual([errors, 1])
    expect(open("one")).toEqual([errors, 0])
  })
  it("each time where it references another one, whose options are not read", () => {
    write("two", {
      "below/tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, noEmit: false, composite: true, outDir: "out" }, files: ["c.ts"] }),
      "below/c.ts": "export const c: number = 1", "below/out/c.d.ts": "export declare const c: number;\n", "package.json": '{"type":"module"}',
      "a.ts": `import { c } from "./below/c.js"\nexport const d = c\n${UNREAD}`, "tsconfig.json": programConfig({ compilerOptions: OPTIONS, files: ["a.ts"], references: [{ path: "./below" }] }),
    })
    expect([open("two"), open("two")]).toEqual([[["a.ts:4 TSL-E015"], 1], [["a.ts:4 TSL-E015"], 1]])
  })
})
