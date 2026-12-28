import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { LibraryRegistry } from "../src/registry/index.ts"
import { extractCached, frozen, writtenFiles } from "./support/extract-cache.ts"
import { closeKeptChecker, counts, onKeptChecker, onKeptCheckerSync } from "./support/kept-checker.ts"
import { withProject } from "../src/project.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-393: the tests of a worker share an extraction (`extractCached`) and a checker process (`onKeptChecker`, whose own tests are in
 * `sweep-program-reuse.test.ts`). Shared is the same object, extracted anew is another one, so identity tells the two apart. */
const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURES = join(REPO, "packages/front/test/fixtures")

let dir = ""
let config = ""
const write = (name: string, text: string): void => writeFileSync(join(dir, name), text)
beforeEach(() => {
  // A run without reuse tests the reuse too: these tests say themselves whether there is any.
  vi.stubEnv("TSL_TEST_FRESH", "")
  dir = mkdtempSync(join(tmpdir(), "tslean-extract-cache-"))
  config = join(dir, "tsconfig.json")
  write("tsconfig.json", programConfig({ compilerOptions: { strict: true, noEmit: true, types: [] }, include: ["*.ts"] }))
  write("a.ts", "export function f(x: number): number { return x }\n")
})
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})
afterAll(closeKeptChecker)

const names = async (extraction: ReturnType<typeof extractCached>): Promise<readonly string[]> =>
  (await extraction).outcomes.map((outcome) => outcome.decl.slice(outcome.decl.indexOf("#") + 1)).sort()

describe("which extractions are one", () => {
  it("the same project with the same options, in any order, given as `undefined` or not at all", async () => {
    const plain = await extractCached(config, dir)
    expect(await extractCached(config, dir)).toBe(plain)
    expect(await extractCached(config, dir, {})).toBe(plain)
    expect(await extractCached(config, dir, { onlyModule: undefined } as never)).toBe(plain)
    const both = await extractCached(config, dir, { keepReceiverMutation: true, reportOwnershipOnly: true })
    expect(await extractCached(config, dir, { reportOwnershipOnly: true, keepReceiverMutation: true })).toBe(both)
  })

  it("every option that is keyed makes another one, which is what `extractProgram` gives with it", async () => {
    write("b.ts", "export const g = (x: number): number => x\n")
    const seen = new Set([await extractCached(config, dir)])
    const all = [
      { numberInputs: { mode: "off" } },
      { numberInputs: { mode: "perFunction" } },
      { onlyModule: "a.ts" },
      { onlyModule: "b.ts" },
      { keepReceiverMutation: true },
      { reportOwnershipOnly: true },
      { keepReceiverMutation: true, reportOwnershipOnly: true },
    ] as const
    for (const options of all) {
      const shared = await extractCached(config, dir, options)
      expect(seen.has(shared), JSON.stringify(options)).toBe(false)
      seen.add(shared)
      expect(shared, JSON.stringify(options)).toEqual(await extractProgram(config, { ...options, repoRoot: dir }))
    }
    expect(await names(extractCached(config, dir, { onlyModule: "a.ts" }))).toEqual(["f"])
    expect(await names(extractCached(config, dir, { onlyModule: "b.ts" }))).toEqual(["g"])
  }, 60_000)

  it("another repository root makes another one", async () => {
    // Both projects are of the repository: no file that a test wrote tells them apart.
    const read = (root: string): ReturnType<typeof extractCached> => extractCached(join(FIXTURES, "anonymous-outcome-id/tsconfig.json"), root)
    const [repo, fixtures] = [await read(REPO), await read(FIXTURES)]
    expect(repo.program.modules.map((module) => module.path)).toEqual(fixtures.program.modules.map((module) => `packages/front/test/fixtures/${module.path}`))
  })

  it("another configuration makes another one", async () => {
    const read = (name: string): ReturnType<typeof extractCached> => extractCached(`packages/front/test/fixtures/${name}/tsconfig.json`, REPO)
    const [one, other] = [await read("anonymous-outcome-id"), await read("identity")]
    expect(other.program.modules.map((module) => module.path)).not.toEqual(one.program.modules.map((module) => module.path))
  })

  it.each([
    ["onLoaded", () => undefined],
    ["registry", new LibraryRegistry([])],
    ["anOptionOfTomorrow", true],
    ["toString", true],
  ])("the option `%s` is refused, and nothing is extracted", (name, value) => {
    expect(() => extractCached(join(dir, "none.json"), dir, { [name]: value } as never)).toThrow(`\`${name}\` is not an option that tells two extractions apart`)
  })
})

describe("a project that a test writes", () => {
  it("is extracted again after a file was changed, added, or removed, and not after a write of the same text", async () => {
    const first = await extractCached(config, dir)
    write("a.ts", "export function f(x: number): number { return x }\n")
    expect(await extractCached(config, dir)).toBe(first)
    write("a.ts", "export function h(x: number): number { return x }\n")
    expect(await names(extractCached(config, dir))).toEqual(["h"])
    write("b.ts", "export const k: number = 1\n")
    expect(await names(extractCached(config, dir))).toEqual(["h", "k"])
    rmSync(join(dir, "a.ts"), { force: true })
    expect(await names(extractCached(config, dir))).toEqual(["k"])
  })

  it("is extracted again when only the repository root is below the temporary directory, or only the configuration", async () => {
    const outside = join(FIXTURES, "anonymous-outcome-id/tsconfig.json")
    const root = await extractCached(outside, dir)
    expect(await extractCached(outside, dir)).toBe(root)
    write("c.ts", "export const c = 1\n")
    expect(await extractCached(outside, dir)).not.toBe(root)
    const project = await extractCached(config, REPO)
    write("c.ts", "export const d = 1\n")
    expect(await extractCached(config, REPO)).not.toBe(project)
  })
})

describe("what is read to tell two extractions apart", () => {
  it("nothing for a project of the repository, and of a written one its own files only, not what it links to in the repository", () => {
    expect(writtenFiles(join(FIXTURES, "identity/tsconfig.json"), REPO)).toEqual([])
    symlinkSync(FIXTURES, join(dir, "linked"))
    const names = writtenFiles(config, REPO).map(([path]) => path)
    const own = realpathSync(dir)
    // A file is there twice: where it was found, and with its text.
    expect(names).toEqual([own, ...["a.ts", "linked", "tsconfig.json"].flatMap((name) => (name === "linked" ? [join(own, name)] : [join(own, name), join(own, name)]))])
  })
})

describe("a project that reads files beside it", () => {
  /** The project `dir/project`, whose one file is `path`. */
  const project = (path: string): string => {
    mkdirSync(join(dir, "project"), { recursive: true })
    write("project/tsconfig.json", programConfig({ compilerOptions: { strict: true, noEmit: true, types: [] }, files: [path] }))
    return join(dir, "project/tsconfig.json")
  }

  it("is extracted again after a file of the same temporary directory was changed", async () => {
    const path = project("../a.ts")
    expect(await names(extractCached(path, dir))).toEqual(["f"])
    write("a.ts", "export const n: number = 1\n")
    expect(await names(extractCached(path, dir))).toEqual(["n"])
  })

  it("is extracted again after what a link names was changed, in this directory or in another one, also when a link leads back", async () => {
    const other = mkdtempSync(join(tmpdir(), "tslean-extract-cache-"))
    try {
      const path = project("linked/b.ts")
      symlinkSync(other, join(dir, "project/linked"))
      symlinkSync(dir, join(other, "back"))
      writeFileSync(join(other, "b.ts"), "export const p: number = 1\n")
      const outcomes = async (): Promise<string> => (await names(extractCached(path, tmpdir()))).join()
      expect(await outcomes()).toBe("p")
      writeFileSync(join(other, "b.ts"), "export const q: number = 1\n")
      expect(await outcomes()).toBe("q")
      rmSync(join(dir, "project/linked"), { force: true })
      mkdirSync(join(dir, "elsewhere"))
      write("elsewhere/b.ts", "export const r: number = 1\n")
      symlinkSync(join(dir, "elsewhere"), join(dir, "project/linked"))
      expect(await outcomes()).toBe("r")
    } finally {
      rmSync(other, { recursive: true, force: true })
    }
  })
})

describe("a project whose key would not say what it read is refused", () => {
  const beside = (use: (other: string) => Promise<void>) => async (): Promise<void> => {
    const other = mkdtempSync(join(tmpdir(), "tslean-extract-cache-"))
    try {
      await use(other)
    } finally {
      rmSync(other, { recursive: true, force: true })
    }
  }

  it("one that names a file of another temporary directory by its path", beside(async (other) => {
    writeFileSync(join(other, "b.ts"), "export const p: number = 1\n")
    write("tsconfig.json", programConfig({ compilerOptions: { strict: true, noEmit: true, types: [] }, files: [join(other, "b.ts")] }))
    await expect(extractCached(config, tmpdir())).rejects.toThrow(/b\.ts, outside its own temporary directory/)
  }))

  it.each([["a path", (base: string) => base], ["a path from here", (base: string) => `../${base.split("/").slice(-2).join("/")}`], ["a list", (base: string) => ["./own.json", base]]])("one that extends a configuration of another one, given as %s", (_, given) => beside(async (other) => {
    write("own.json", "{}")
    writeFileSync(join(other, "base.json"), programConfig({ compilerOptions: { strict: true, noEmit: true, types: [] } }))
    write("tsconfig.json", JSON.stringify({ extends: given(join(other, "base.json")), include: ["*.ts"] }))
    await expect(extractCached(config, dir)).rejects.toThrow(/tsconfig\.json extends, outside its own temporary directory/)
    write("tsconfig.json", programConfig({ extends: "./own.json", compilerOptions: { strict: true, noEmit: true, types: [] }, include: ["*.ts"] }))
    expect(await names(extractCached(config, dir))).toEqual(["f"])
  })())

  it("one that was changed before it was read, and it is not kept", async () => {
    const early = extractCached(config, dir)
    write("a.ts", "export function h(x: number): number { return x }\n")
    await expect(early).rejects.toThrow(/changed while it was extracted/)
    write("a.ts", "export function f(x: number): number { return x }\n")
    expect(await names(extractCached(config, dir))).toEqual(["f"])
  })
})

describe("a shared extraction cannot be changed", () => {
  it("neither the lists nor the program, at any depth", async () => {
    const { program, outcomes } = await extractCached(config, dir)
    const fn = program.modules[0]!.functions[0]! as unknown as { name: string; body: unknown[]; params: { name: string }[] }
    expect(() => (outcomes as unknown[]).pop()).toThrow(TypeError)
    expect(() => fn.body.push(1)).toThrow(TypeError)
    expect(() => { fn.params[0]!.name = "y" }).toThrow(TypeError)
    expect(() => { (program as { extra?: number }).extra = 1 }).toThrow(TypeError)
  })

  it("`frozen` goes below what is frozen already, and through a cycle", () => {
    const inner = { list: [{ n: 1 }] }
    const cycle: { self?: unknown; inner: unknown } = { inner: Object.freeze({ inner }) }
    cycle.self = cycle
    frozen(cycle)
    expect([cycle, inner, inner.list, inner.list[0]].every((value) => Object.isFrozen(value))).toBe(true)
  })

  it.each([["a map", new Map()], ["a set", new Set()], ["a class", new LibraryRegistry([])], ["a function", () => undefined], ["a getter", { get n() { return {} } }]])("`frozen` refuses %s, which freezing does not protect", (_, value) => {
    expect(() => frozen({ list: [value] })).toThrow(/is not plain data/)
  })
})

describe("TSL_TEST_FRESH=1: nothing is reused", () => {
  const open = (): string => withProject({ repoRoot: dir, tsconfig: config }, ({ sourceFiles }) => sourceFiles.map((file) => file.text).join())

  it("every caller of `extractCached` gets an extraction of its own, equal and frozen", async () => {
    const shared = await extractCached(config, dir)
    vi.stubEnv("TSL_TEST_FRESH", "1")
    const own = await extractCached(config, dir)
    expect(own).not.toBe(shared)
    expect(await extractCached(config, dir)).not.toBe(own)
    expect(own).toEqual(shared)
    expect(Object.isFrozen(own.program)).toBe(true)
    vi.stubEnv("TSL_TEST_FRESH", "0")
    expect(await extractCached(config, dir)).toBe(shared)
  })

  it("no program is opened in the kept checker", async () => {
    vi.stubEnv("TSL_TEST_FRESH", "1")
    const before = { ...counts }
    expect(onKeptCheckerSync(open)).toContain("function f")
    expect(await onKeptChecker(open)).toContain("function f")
    expect(counts).toEqual(before)
    vi.stubEnv("TSL_TEST_FRESH", "")
    onKeptCheckerSync(open)
    expect(counts.opened).toBe(before.opened + 1)
  })
})
