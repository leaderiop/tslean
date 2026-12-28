// T-TRK-15 (T16): the `//@` spec pass works in a scratch directory under os.tmpdir() and never writes in the
// project root, not even transiently; the spec project still resolves what the user's tsconfig names.
// It starts no process: the pass is synchronous, so its file-system calls are observed from inside.

import * as fs from "node:fs"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import * as crypto from "node:crypto"
import * as nodeModule from "node:module"
import * as os from "node:os"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import type { TsirFunction, TsirProgram } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { sweepStaleSpecDirs } from "../src/specs.ts"
import { programConfig } from "./support/program-config.ts"

/** Called with the path of every file the code under test has just written. The builtin itself is wrapped (its ESM
 * exports are live bindings), not mocked with `vi.mock`: test files share a worker's module cache, so a mock would
 * miss a `specs.ts` that an earlier file has loaded. */
let written = (_path: string): void => {}
const builtinFs = (fs as unknown as { readonly default: { writeFileSync: (path: string, ...rest: readonly unknown[]) => void } }).default
const realWriteFileSync = builtinFs.writeFileSync
const { syncBuiltinESMExports } = nodeModule as unknown as { syncBuiltinESMExports(): void }

const nodeFs = fs as unknown as { symlinkSync(target: string, path: string): void; readlinkSync(path: string): string }
const env = (globalThis as unknown as { readonly process: { readonly env: Record<string, string | undefined> } }).process.env
const outerTmpdir = env["TMPDIR"]

const OPTIONS = { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }
const SOURCE = "//@ ensures __result > 0\nexport function g(n: number): number {\n  return n + 1\n}\n"

/** Holds one test's projects (`work/projects`) and its own OS temp directory (`work/tmp`), side by side. */
let work = ""
beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "tslean-specs-scratch-"))
  mkdirSync(join(work, "tmp"))
  env["TMPDIR"] = join(work, "tmp")
  builtinFs.writeFileSync = (path, ...rest) => {
    realWriteFileSync(path, ...rest)
    written(path)
  }
  syncBuiltinESMExports()
})
afterEach(() => {
  written = () => {}
  builtinFs.writeFileSync = realWriteFileSync
  syncBuiltinESMExports()
  if (outerTmpdir === undefined) delete env["TMPDIR"]
  else env["TMPDIR"] = outerTmpdir
  rmSync(work, { recursive: true, force: true })
})

/** Write `files` (relative path to text) under `work/projects` and return that directory. */
function tree(files: Readonly<Record<string, string>>): string {
  const base = join(work, "projects")
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(base, file)), { recursive: true })
    writeFileSync(join(base, file), text)
  }
  return base
}

const tsconfig = (compilerOptions: Readonly<Record<string, unknown>>, rest: Readonly<Record<string, unknown>> = {}): string =>
  programConfig({ compilerOptions, include: ["./**/*.ts"], exclude: ["node_modules"], ...rest })

async function extract(root: string): Promise<TsirProgram> {
  return (await extractProgram(join(root, "tsconfig.json"), { repoRoot: root })).program
}

function expectAttached(program: TsirProgram): void {
  expect(program.diagnostics.map((d) => `${d.code} ${d.message}`)).toEqual([])
  const g = program.modules.flatMap((m): readonly TsirFunction[] => m.functions).find((f) => f.name === "g")
  expect(g?.specs?.ensures).toHaveLength(1)
}

describe("the spec pass writes under os.tmpdir(), never in the project root (T-TRK-15)", () => {
  it("the root lists the same before, during and after the pass; the scratch directory is under os.tmpdir() and is removed", async () => {
    const root = tree({ "tsconfig.json": tsconfig(OPTIONS), "index.ts": SOURCE })
    const before = readdirSync(root)
    const seen: { readonly path: string; readonly root: readonly string[]; readonly tmp: readonly string[] }[] = []
    written = (path) => { seen.push({ path, root: readdirSync(root), tmp: readdirSync(tmpdir()) }) }
    expectAttached(await extract(root))
    expect(seen.map(({ path }) => path.split("/").pop())).toEqual(["specs.ts", "package.json", "tsconfig.json"])
    for (const { path, root: during, tmp } of seen) {
      expect(during).toEqual(before)
      expect(tmp).toHaveLength(1)
      expect(tmp[0]).toMatch(/^\.ts-lean-specs-[0-9a-f]{64}-/)
      expect(path.startsWith(join(tmpdir(), tmp[0]!))).toBe(true)
    }
    expect(readdirSync(root)).toEqual(before)
    expect(readdirSync(tmpdir())).toEqual([])
  }, 60_000)
})

describe("the spec project resolves what the user's tsconfig names (T-TRK-15)", () => {
  it("a tsconfig that extends a base with `types` and `paths`: from every node_modules above it, `@types` or not", async () => {
    const base = tree({
      "tsconfig.base.json": programConfig({ compilerOptions: { ...OPTIONS, types: ["near", "far", "pkg/globals"], paths: { "@lib/*": ["./lib/*"] } } }),
      "lib/limit.ts": "export const limit = 1\n",
      "node_modules/@types/far/index.d.ts": "declare const FAR: number\n",
      // Reached through its `exports` map only: `typeRoots` cannot name it.
      "node_modules/pkg/package.json": JSON.stringify({ name: "pkg", exports: { "./globals": { types: "./types/entry.d.ts" } } }),
      "node_modules/pkg/types/entry.d.ts": "declare const PKG: number\n",
      "app/node_modules/@types/near/index.d.ts": "declare const NEAR: number\n",
      "app/tsconfig.json": JSON.stringify({ extends: "../tsconfig.base.json", include: ["./**/*.ts"], exclude: ["node_modules"] }),
      "app/index.ts": SOURCE,
    })
    expectAttached(await extract(join(base, "app")))
    // The links are removed, not followed.
    expect(readFileSync(join(base, "app/node_modules/@types/near/index.d.ts"), "utf8")).toContain("NEAR")
    expect(readFileSync(join(base, "node_modules/@types/far/index.d.ts"), "utf8")).toContain("FAR")
  }, 60_000)

  it("the nearest node_modules wins, as it does for the user's own project", async () => {
    const base = tree({
      "node_modules/@types/dep/index.d.ts": "declare const DEP: string\n",
      "app/node_modules/@types/dep/index.d.ts": "declare const DEP: number\n",
      "app/tsconfig.json": tsconfig({ ...OPTIONS, types: ["dep"] }),
      "app/index.ts": SOURCE.replace("> 0", "> DEP"),
    })
    const messages = (await extract(join(base, "app"))).diagnostics.map((d) => d.message)
    // DEP: number type-checks and is refused by the lowering; DEP: string would not type-check.
    expect(messages).toHaveLength(1)
    expect(messages[0]).toContain("is refused")
    expect(messages[0]).toContain("identifier DEP names an ambient declaration")
  }, 60_000)

  it("a tsconfig below the repository root: from the tsconfig's directory upwards, not from the root", async () => {
    const root = tree({
      "app/node_modules/@types/dep/index.d.ts": "declare const DEP: number\n",
      "app/tsconfig.json": tsconfig({ ...OPTIONS, types: ["dep"] }),
      "app/index.ts": SOURCE,
    })
    expectAttached((await extractProgram("app/tsconfig.json", { repoRoot: root })).program)
  }, 60_000)

  it("an ES-module package under `nodenext` and `verbatimModuleSyntax`: the spec file is an ES module too", async () => {
    // Without its own package.json the spec file would take this one's kind (CommonJS) and fail TS1287.
    writeFileSync(join(tmpdir(), "package.json"), "{}")
    const root = tree({
      "package.json": JSON.stringify({ type: "module" }),
      "tsconfig.json": tsconfig({ ...OPTIONS, module: "nodenext", moduleResolution: "nodenext", verbatimModuleSyntax: true }),
      "index.ts": SOURCE,
    })
    expectAttached(await extract(root))
  }, 60_000)
})

describe("stale spec directories (T-TRK-15)", () => {
  const pidNamespace = ((): string => {
    try {
      return nodeFs.readlinkSync("/proc/self/ns/pid")
    } catch {
      return ""
    }
  })()
  const hostTag = (crypto as unknown as { createHash(algorithm: "sha256"): { update(data: string): { digest(encoding: "hex"): string } } })
    .createHash("sha256").update(`${(os as unknown as { hostname(): string }).hostname()}\0${pidNamespace}`).digest("hex")
  /** A spec directory name whose owner is dead (the pid is above every Linux pid). */
  const dead = (suffix: string): string => `.ts-lean-specs-${hostTag}-${String(2 ** 22 + 12345)}-0-${suffix}`

  it("an extraction sweeps os.tmpdir() and, for directories an earlier version left, the project root", async () => {
    const root = tree({ "tsconfig.json": tsconfig(OPTIONS), "index.ts": SOURCE })
    mkdirSync(join(root, dead("inroot")))
    mkdirSync(join(tmpdir(), dead("intmp1")))
    expectAttached(await extract(root))
    expect(readdirSync(root).sort()).toEqual(["index.ts", "tsconfig.json"])
    expect(readdirSync(tmpdir())).toEqual([])
  }, 60_000)

  it("a killed pass's node_modules links are swept without being followed; anything the pass does not write keeps the directory", () => {
    const modules = join(tree({ "node_modules/dep/index.d.ts": "export {}\n" }), "node_modules")
    const make = (suffix: string, fill: (dir: string) => void): string => {
      const dir = join(tmpdir(), dead(suffix))
      mkdirSync(join(dir, "nested"), { recursive: true })
      nodeFs.symlinkSync(modules, join(dir, "node_modules"))
      nodeFs.symlinkSync(modules, join(dir, "nested", "node_modules"))
      for (const file of ["specs.ts", "package.json", "tsconfig.json"]) writeFileSync(join(dir, "nested", file), "")
      fill(dir)
      return dead(suffix)
    }
    const stale = make("stale1", () => {})
    const kept = [
      make("userfl", (dir) => { writeFileSync(join(dir, "nested", "notes.txt"), "mine") }),
      make("realnm", (dir) => {
        rmSync(join(dir, "nested", "node_modules"))
        mkdirSync(join(dir, "nested", "node_modules"))
      }),
      make("linked", (dir) => {
        rmSync(join(dir, "nested"), { recursive: true })
        nodeFs.symlinkSync(join(tmpdir(), stale, "nested"), join(dir, "nested"))
      }),
    ]
    expect(sweepStaleSpecDirs(tmpdir())).toEqual([stale])
    expect(readdirSync(tmpdir()).sort()).toEqual([...kept].sort())
    expect(readFileSync(join(modules, "dep/index.d.ts"), "utf8")).toBe("export {}\n")
  })
})
