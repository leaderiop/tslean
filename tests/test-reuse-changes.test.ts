import { existsSync, globSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { commit, DATA, dir, environment, GIT, git, LEAF, LEAN, linux, names, type Options, out, put, root, start, test, useRepository } from "./support/reuse-repository.ts"

/** What ends a record (T-P6-375): each row changes one thing a test sees, and the old result must not be used. The rest is in tests/test-reuse.test.ts. */

/** Many processes per row, on a machine that may be busy with other checks: a bound on a hang only. */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
useRepository()

describe.runIf(linux)("a record counts only for the inputs it was made with", () => {
  /** A plant that changes what the test sees; without the reuse the test would be red, or could be. */
  interface Plant {
    readonly name: string
    readonly file: string
    readonly before?: () => void
    readonly plant: () => void
    readonly options?: () => Options
    /** What the run after the plant says about the file, when it is not red. */
    readonly says?: string
  }
  /** A program that says its version, at a place below `tools/bin`. */
  const tool = (place: string, version: string) => {
    mkdirSync(path.join(dir, "tools/bin"), { recursive: true })
    writeFileSync(path.join(dir, place), `#!/bin/sh\necho '${version}'\n`, { mode: 0o755 })
  }
  const withTools = (): Options => ({ env: environment({ PATH: `${dir}/tools/bin:${process.env.PATH}`, ELAN_HOME: `${dir}/tools` }) })
  const LEAN_VERSION = (version: string) => `Lean (version ${version}, x86_64-unknown-linux-gnu, commit 0000000000000000000000000000000000000000, Release)`
  const plants: readonly Plant[] = [
    {
      name: "a source that is read only through a re-export",
      file: LEAF,
      before: () => put("packages/p/src/leaf.ts", 'export * from "./middle.ts"\nexport { deep as leaf } from "./middle.ts"\n') ?? put("packages/p/src/middle.ts", 'export * from "./deep.ts"\n'),
      plant: () => put("packages/p/src/deep.ts", "export const deep = 8\n"),
    },
    {
      name: "a file that is gone, of which only the presence was asked",
      file: LEAF,
      before: () => put("packages/p/src/mark", "") ?? test(LEAF, '  expect(fs.existsSync("packages/p/src/mark")).toBe(true)'),
      plant: () => rmSync(path.join(root, "packages/p/src/mark")),
    },
    {
      name: "a file that was not there and now is",
      file: LEAF,
      before: () => test(LEAF, '  expect(fs.existsSync("packages/p/src/mark")).toBe(false)'),
      plant: () => put("packages/p/src/mark", ""),
    },
    {
      name: "a deleted file of a folder that is listed",
      file: DATA,
      before: () => put("packages/p/test/fixtures/more.json", "7\n") ?? test(DATA, '  expect(fs.readdirSync("packages/p/test/fixtures")).toHaveLength(2)'),
      plant: () => rmSync(path.join(root, "packages/p/test/fixtures/more.json")),
    },
    {
      name: "a file that only a child of a child process reads",
      file: LEAF,
      before: () => put("packages/p/src/child.txt", "7") ?? test(LEAF, '  expect(execFileSync("sh", ["-c", "sh -c \'cat packages/p/src/child.txt\'"], { encoding: "utf8" })).toBe("7")'),
      plant: () => put("packages/p/src/child.txt", "8"),
    },
    {
      name: "a file outside the repository",
      file: LEAF,
      before: () => writeFileSync(path.join(dir, "outside"), "7") ?? test(LEAF, `  expect(fs.readFileSync(${JSON.stringify("../outside")}, "utf8")).toBe("7")`),
      plant: () => writeFileSync(path.join(dir, "outside"), "8"),
    },
    ...(["packages/p/tsconfig.json", "packages/p/base.json"] as const).map((name) => ({
      name: `useDefineForClassFields in ${name}`,
      file: LEAF,
      before: () => {
        put("packages/p/base.json", '{ "compilerOptions": { "target": "ES2022", "useDefineForClassFields": false } }\n')
        put("packages/p/tsconfig.json", '{ "extends": "./base.json", "compilerOptions": { "strict": true } }\n')
        put("packages/p/src/leaf.ts", "class A { constructor() { (this as unknown as { x: number }).x = 7 } }\nclass B extends A { declare y: number; x!: number }\nexport const leaf = new B().x\n")
      },
      plant: () => put(name, `{ ${name.endsWith("tsconfig.json") ? '"extends": "./base.json", ' : ""}"compilerOptions": { "target": "ES2022", "strict": true, "useDefineForClassFields": true } }\n`),
    })),
    {
      name: "the imports of a package.json",
      file: LEAF,
      before: () => {
        put("packages/p/package.json", '{ "type": "module", "imports": { "#leaf": "./src/deep.ts" } }')
        put("packages/p/src/eight.ts", "export const deep = 8\n")
        test(LEAF, "  expect(deep).toBe(7)", 'import { deep } from "#leaf"')
      },
      plant: () => put("packages/p/package.json", '{ "type": "module", "imports": { "#leaf": "./src/eight.ts" } }'),
    },
    {
      name: "the exports of a package of the workspace",
      file: LEAF,
      before: () => {
        put("packages/w/package.json", '{ "name": "w", "type": "module", "exports": "./seven.ts" }')
        put("packages/w/seven.ts", "export const deep = 7\n")
        put("packages/w/eight.ts", "export const deep = 8\n")
        mkdirSync(path.join(root, "packages/p/node_modules"), { recursive: true })
        symlinkSync("../../w", path.join(root, "packages/p/node_modules/w"))
        test(LEAF, "  expect(deep).toBe(7)", 'import { deep } from "w"')
      },
      plant: () => put("packages/w/package.json", '{ "name": "w", "type": "module", "exports": "./eight.ts" }'),
    },
    {
      name: "a new file that wins an import over the index of a folder",
      file: LEAF,
      before: () => put("packages/p/src/m/index.ts", "export const deep = 7\n") ?? test(LEAF, "  expect(deep).toBe(7)", 'import { deep } from "../src/m"'),
      plant: () => put("packages/p/src/m.ts", "export const deep = 8\n"),
    },
    {
      name: "a new file that import.meta.glob finds",
      file: LEAF,
      before: () => put("packages/p/src/some/a.ts", "export {}\n") ?? test(LEAF, '  expect(Object.keys((import.meta as unknown as { glob: (of: string) => object }).glob("../src/some/*.ts"))).toHaveLength(1)'),
      plant: () => put("packages/p/src/some/b.ts", "export {}\n"),
    },
    {
      name: "a new file that fs.globSync finds in a folder below",
      file: LEAF,
      before: () => put("packages/p/src/some/x/a.txt", "") ?? test(LEAF, '  expect(fs.globSync("packages/p/src/some/**/*.txt")).toHaveLength(1)'),
      plant: () => put("packages/p/src/some/x/b.txt", ""),
    },
    { name: "the version of Lean, for a test that starts none", file: LEAF, before: () => { tool("tools/bin/lake", ""); tool("tools/bin/lean", LEAN_VERSION("4.0.0")) }, plant: () => tool("tools/bin/lean", LEAN_VERSION("4.0.1")), options: withTools, says: "alone" },
    { name: "the version of Node on the path", file: LEAF, before: () => tool("tools/bin/node", '{"node":"1"}'), plant: () => tool("tools/bin/node", '{"node":"2"}'), options: withTools, says: "alone" },
    { name: "the program of an installed package, as tsgo is one", file: LEAF, before: () => put("node_modules/.pnpm/tsgo/lib/tsgo", "1"), plant: () => put("node_modules/.pnpm/tsgo/lib/tsgo", "2"), says: "alone" },
    { name: "the lockfile, although nobody installed it", file: LEAF, before: () => put("pnpm-lock.yaml", "a: 1\n"), plant: () => put("pnpm-lock.yaml", "a: 2\n"), says: "alone" },
    { name: "vitest.config.ts", file: LEAF, plant: () => put("vitest.config.ts", readFileSync(path.join(root, "vitest.config.ts"), "utf8").replace("testTimeout: 30000", "testTimeout: 30001")), says: "alone" },
    {
      name: "a file that vitest.config.ts imports",
      file: LEAF,
      before: () => put("settings.ts", "export const limit = 30000\n") ?? put("vitest.config.ts", `import { limit } from "./settings.ts"\n${readFileSync(path.join(root, "vitest.config.ts"), "utf8").replace("testTimeout: 30000", "testTimeout: limit")}`),
      // The process that decides has the module of before in its memory; the text counts.
      plant: () => put("settings.ts", "export const limit = 30001\n"),
      says: "alone",
    },
    { name: "a variable of the environment", file: LEAF, before: () => test(LEAF, "  expect(process.env.QADI_PIN).toBeUndefined()"), plant: () => {}, options: () => ({ env: environment({ QADI_PIN: "1" }) }) },
    { name: "the state of git", file: GIT, before: () => test(GIT, '  expect(execFileSync("git", ["log", "--oneline"], { encoding: "utf8" }).trim().split("\\n")).toHaveLength(2)'), plant: () => git("commit", "-q", "--allow-empty", "-m", "3"), options: () => ({ loadNow: () => 0 }), says: "RED after" },
  ]
  it.each(plants)("not reused after a change of $name", async ({ file, before, plant, options, says }) => {
    before?.()
    commit("before")
    const tools = options === withTools ? withTools() : {}
    const select = (each: string) => each === file
    const one = await start({ select, ...tools })
    expect(names(one.alone)).toEqual([file])
    // Without the plant the record counts, or this row shows nothing.
    if (file !== GIT) expect(names((await start({ select, ...tools })).reused)).toEqual([file])
    plant()
    const two = await start({ select, ...options?.() })
    expect(two.reused.size).toBe(0)
    if (says === "alone") expect(names(two.alone)).toEqual([file])
    else expect(out).toContainEqual(expect.stringContaining(` ${says === undefined ? ">" : "×"} |unit| ${file} ${says ?? "runs in vitest: it was red alone"}`))
  })
})

describe.runIf(linux)("a test file that builds in the Lean folder of the worktree (T-P6-760)", () => {
  const HELPER = "tests/support/shared-lean.mjs"
  const run = () => start({ select: (file) => file === LEAN || file === LEAF })

  it("is red and has no record until it loads the helper; a file that builds nothing is not", async () => {
    put(HELPER, "export {}\n")
    commit("helper")
    const one = await run()
    expect(names(one.alone)).toEqual([LEAF])
    expect(out).toContainEqual(expect.stringContaining(`${LEAN} RED: it builds in the Lean folder of the worktree without `))
    expect(await one.settle(new Map())).toEqual([`${LEAN} is red: it does not use ${HELPER}, see above`])
    // Red again, and not taken from a record.
    expect(names((await run()).reused)).toEqual([LEAF])
    expect(out).toContainEqual(expect.stringContaining(`${LEAN} RED: `))
    put(LEAN, `import "../../../${HELPER}"\n${readFileSync(path.join(root, LEAN), "utf8")}`)
    commit("used")
    const two = await run()
    expect(names(two.alone)).toEqual([LEAN])
    expect(await two.settle(new Map())).toEqual([])
  })
})
