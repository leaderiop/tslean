import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { COMPARED_RELEASES, digestOfCopy, filesOfEffect, INSTALLED_EFFECT_ID } from "../src/adapters/effect-release.ts"
import { extractTypeValid } from "../src/extract.ts"
import { probeNativeReads, type CheckerAdapter } from "../src/tsapi.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

const SAME = "has the code of the published release that our rows were written for, in every module that they reach"
const OTHER = "is not a copy that we compared with our rows"

/** T-P6-804: the rows rely on the copy of `effect` that is installed, and the report says which one that is. */

const PINNED = "4.0.0-rc.117"
const RELEASE = COMPARED_RELEASES.get(PINNED)!
const INSTALLED = realpathSync(join(import.meta.dirname, "../../../node_modules/effect"))

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})
const folder = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-effect-release-"))
  scratch.push(dir)
  return dir
}
const write = (dir: string, files: Readonly<Record<string, string>>): void => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
}

/** The installed package without its source maps, each file a copy. */
function copyOfInstalled(to = join(folder(), "effect")): string {
  for (const at of ["", ...RELEASE.folders]) {
    mkdirSync(join(to, at), { recursive: true })
    for (const entry of readdirSync(join(INSTALLED, at), { withFileTypes: true })) if (entry.isFile() && !entry.name.endsWith(".map")) copyFileSync(join(INSTALLED, at, entry.name), join(to, at, entry.name))
  }
  return to
}

describe("the comparison of a copy with the release", () => {
  const same = (root: string): boolean => digestOfCopy(root, RELEASE.folders) === RELEASE.sha256

  it("the installed package is the release, and so is a copy without what does not run", () => {
    expect(same(INSTALLED)).toBe(true)
    const copy = copyOfInstalled()
    expect(same(copy)).toBe(true)
    write(copy, { "dist/Effect.d.ts": "export {}", "dist/Effect.js.map": "{}", "README.md": "other" })
    expect(same(copy)).toBe(true)
  })

  it("every other change makes it another copy", () => {
    const copy = copyOfInstalled()
    /** The verdict under a change, which is taken back. */
    const under = (file: string, change: (path: string) => void): boolean => {
      const path = join(copy, file)
      const before = readdirSync(dirname(path)).includes(path.slice(path.lastIndexOf("/") + 1)) ? readFileSync(path) : undefined
      change(path)
      const verdict = same(copy)
      rmSync(path, { force: true })
      if (before !== undefined) writeFileSync(path, before)
      return verdict
    }
    const append = (path: string): void => writeFileSync(path, `${readFileSync(path, "utf8")}\n`)
    for (const at of RELEASE.folders) for (const name of readdirSync(join(copy, at)).filter((each) => each.endsWith(".js")).slice(0, 2)) expect(under(`${at}/${name}`, append), `${at}/${name}`).toBe(false)
    expect(under("package.json", append)).toBe(false)
    expect(under("dist/Effect.js", (path) => rmSync(path))).toBe(false)
    expect(under("dist/Added.js", (path) => writeFileSync(path, ""))).toBe(false)
    // Node reads the files of this folder as CommonJS then.
    expect(under("dist/unstable/package.json", (path) => writeFileSync(path, "{}"))).toBe(false)
    expect(same(copy)).toBe(true)
    // Two files that change their places: the contents are the same ones.
    renameSync(join(copy, "dist/Option.js"), join(copy, "dist/kept"))
    renameSync(join(copy, "dist/Result.js"), join(copy, "dist/Option.js"))
    renameSync(join(copy, "dist/kept"), join(copy, "dist/Result.js"))
    expect(same(copy)).toBe(false)
    rmSync(join(copy, "dist/internal"), { recursive: true })
    expect(digestOfCopy(copy, RELEASE.folders)).toBeUndefined()
  })

  it("the folders have all the code behind `index.js`, and every module that a row can be in", () => {
    const reached = new Set<string>()
    const filesIn = (dir: string): readonly string[] =>
      readdirSync(dir, { withFileTypes: true }).filter(({ name }) => name !== "node_modules").flatMap((entry) => (entry.isDirectory() ? filesIn(join(dir, entry.name)) : [join(dir, entry.name)]))
    const declared = filesIn(INSTALLED).filter((file) => file.endsWith(".d.ts"))
    // The recogniser reads the disk, and has the adapter only to read a folder once.
    const ofRows = [...filesOfEffect({} as CheckerAdapter, declared)].map((file) => `${file.slice(INSTALLED.length + 1, -".d.ts".length)}.js`)
    expect(ofRows).toContain("dist/Effect.js")
    const open = ["dist/index.js", ...ofRows]
    for (let file = open.pop(); file !== undefined; file = open.pop()) {
      if (reached.has(file)) continue
      reached.add(file)
      for (const [, from] of readFileSync(join(INSTALLED, file), "utf8").matchAll(/^(?:import|export)\b[^"';]*?["'](\.[^"']+)["']/gm)) open.push(join(dirname(file), from!))
    }
    expect([...new Set([...reached].map((file) => dirname(file)))].filter((at) => !RELEASE.folders.includes(at))).toEqual([])
    expect(reached.size).toBe(207)
  })
})

const TWO = `import { Effect } from "effect"\nexport const two = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x) => x + 1)\n`
const PLAIN = "export const plain = (n: number): number => n + 1\n"

/** A package with the name `effect` whose `map` ignores its function. */
const fork = (version: string): Readonly<Record<string, string>> => ({
  "package.json": JSON.stringify({ name: "effect", version, type: "module", exports: { ".": { types: "./dist/index.d.ts", default: "./dist/index.js" } } }),
  "dist/index.d.ts": `export * as Effect from "./Effect.js"\n`,
  "dist/index.js": `export * as Effect from "./Effect.js"\n`,
  "dist/Effect.d.ts": `export interface Effect<out A, out E = never, out R = never> { readonly "~effect/Effect": { readonly _A: A; readonly _E: E; readonly _R: R } }
export declare const succeed: <A>(value: A) => Effect<A>
export declare const map: <A, E, R, B>(self: Effect<A, E, R>, f: (a: A) => B) => Effect<B, E, R>
export declare const fork: <A, E, R>(self: Effect<A, E, R>) => Effect<A, E, R>
`,
  "dist/Effect.js": "export const succeed = (v) => ({ v })\nexport const map = (self) => self\nexport const fork = (self) => self\n",
})

interface Program {
  readonly files: Readonly<Record<string, string>>
  /** By the folder below `node_modules`: the files of the package, or the folder that a link leads to. */
  readonly packages?: Readonly<Record<string, Readonly<Record<string, string>> | string>>
  /** Files that the project does not list. */
  readonly beside?: Readonly<Record<string, string>>
  readonly paths?: Readonly<Record<string, readonly string[]>>
  /** The packages of types that the options name. */
  readonly types?: readonly string[]
}
function projectOf({ files, packages = {}, beside = {}, paths = {}, types = [] }: Program): string {
  const dir = folder()
  mkdirSync(join(dir, "node_modules"))
  const compilerOptions = { target: "ESNext", strict: true, module: "nodenext", moduleResolution: "nodenext", allowImportingTsExtensions: true, noEmit: true, types, paths }
  write(dir, { "package.json": '{"type":"module"}', "tsconfig.json": programConfig({ compilerOptions, files: Object.keys(files) }), ...files, ...beside })
  for (const [name, given] of Object.entries(packages)) {
    if (typeof given === "string") symlinkSync(given, join(dir, "node_modules", name))
    else write(join(dir, "node_modules", name), given)
  }
  return dir
}
async function judged(dir: string) {
  const { program, outcomes, installedEffect } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  return {
    outcomes: Object.fromEntries(outcomes.map(({ decl, status }) => [decl.slice(decl.indexOf("#") + 1), status])),
    installedEffect,
    entries: program.modules.map(({ assumptions }) => assumptions.filter(({ id }) => id === INSTALLED_EFFECT_ID).length),
    program,
  }
}

describe("a program names the copy of Effect that its rows rely on", () => {
  it("a fork whose `map` ignores its function is extracted with the rows, and is no copy that was compared", async () => {
    const dir = projectOf({ files: { "a.ts": TWO }, packages: { effect: fork("4.9.9") } })
    const { program, ...rest } = await judged(dir)
    expect(rest).toEqual({ outcomes: { two: "extracted" }, installedEffect: [{ version: "4.9.9", says: OTHER }], entries: [1] })
    expect(JSON.stringify(program.modules)).toContain("pkg:effect/Effect#map")
    // What the row says is 2.
    const { two } = (await import(pathToFileURL(join(dir, "a.ts")).href)) as { readonly two: (n: number) => unknown }
    expect(two(1)).toEqual({ v: 1 })
  })

  it("the version alone says nothing", async () => {
    // 4.1.2 and 4.2.3 are not installed here: what their own copies say was seen by hand (T-P6-805, T-P6-819).
    expect([...COMPARED_RELEASES].map(([version, { says }]) => [version, says])).toEqual([[PINNED, SAME], ["4.1.2", "was compared with our rows on 2027-01-01"], ["4.2.3", "was compared with our rows on 2027-01-01"]])
    for (const version of COMPARED_RELEASES.keys()) {
      expect(await judged(projectOf({ files: { "a.ts": TWO }, packages: { effect: fork(version) } }))).toMatchObject({ installedEffect: [{ version, says: OTHER }], entries: [1] })
    }
  })

  it("the release, in a folder of its name or of another one", async () => {
    const compared = { outcomes: { two: "extracted" }, installedEffect: [{ version: PINNED, says: SAME }], entries: [1] }
    expect(await judged(projectOf({ files: { "a.ts": TWO }, packages: { effect: INSTALLED } }))).toMatchObject(compared)
    expect(await judged(projectOf({ files: { "a.ts": TWO.replace('"effect"', '"other"') }, packages: { other: INSTALLED } }))).toMatchObject(compared)
  })

  // What 4.2.3 does otherwise, and no row depends on (T-P6-805, T-P6-819). To accept one of these, a row has to tell the releases apart.
  it("a field that an object has from its prototype, and a number that is encoded to a text, are not relied on", async () => {
    const schema = 'import { Schema } from "effect"\n'
    const files = {
      // `{}` has `constructor` for 4.0.0-rc.117 and 4.1.2, and not for 4.2.3.
      "may.ts": `${schema}const S = Schema.Struct({ constructor: Schema.optionalKey(Schema.String), a: Schema.Number })\nexport const may = (s: typeof S.Type): number => s.a\n`,
      "is.ts": `${schema}const S = Schema.Struct({ constructor: Schema.String })\nexport const is = (u: unknown): boolean => Schema.is(S)(u)\n`,
      "method.ts": `${schema}const S = Schema.Struct({ toString: Schema.optionalKey(Schema.String), a: Schema.Number })\nexport const method = (u: unknown): number => Schema.decodeUnknownSync(S)(u).a\n`,
      // -0 is encoded to "0" by 4.0.0-rc.117 and 4.1.2, and to "-0" by 4.2.3.
      "encoded.ts": `${schema}export const encoded = (n: number): string => Schema.encodeSync(Schema.NumberFromString)(n)\n`,
    }
    const { outcomes } = await judged(projectOf({ files, packages: { effect: INSTALLED } }))
    expect(outcomes).toEqual({ S: "typeOnly", may: "refused", is: "refused", method: "refused", encoded: "refused" })
  })

  it("a module of the package by its path", async () => {
    const files = { "a.ts": 'import * as Option from "effect/Option"\nexport const f = (o: Option.Option<number>): Option.Option<number> => o\n' }
    expect((await judged(projectOf({ files, packages: { effect: INSTALLED } }))).installedEffect).toEqual([{ version: PINNED, says: SAME }])
  })

  // The words say how far the comparison goes: no row reaches these modules.
  it("the release with a module that no row reaches changed, and the others of its kind removed", async () => {
    const dir = projectOf({ files: { "a.ts": TWO } })
    const copy = copyOfInstalled(join(dir, "node_modules", "effect"))
    write(copy, { "dist/unstable/cli/Argument.js": 'throw new Error("changed")\n' })
    expect(readdirSync(join(copy, "dist/unstable"))).not.toContain("ai")
    expect((await judged(dir)).installedEffect).toEqual([{ version: PINNED, says: SAME }])
  })

  it("two copies are two", async () => {
    const files = { "a.ts": TWO, "b.ts": TWO.replace('"effect"', '"other"') }
    expect(await judged(projectOf({ files, packages: { effect: INSTALLED, other: fork("4.9.9") } }))).toMatchObject({
      installedEffect: [{ version: PINNED, says: SAME }, { version: "4.9.9", says: OTHER }],
      entries: [1, 1],
    })
    // The same copy twice is one.
    expect((await judged(projectOf({ files, packages: { effect: fork("4.9.9"), other: fork("4.9.9") } }))).installedEffect).toEqual([{ version: "4.9.9", says: OTHER }])
  })

  // TypeScript reads one of them for both, the one that it meets first, and the other is in no file of the program.
  it("a fork with the version of the release, beside the release", async () => {
    const both = [{ version: PINNED, says: SAME }, { version: PINNED, says: OTHER }]
    const release = { effect: INSTALLED }
    const other = TWO.replace('"effect"', '"other"')
    for (const files of [{ "a.ts": TWO, "b.ts": other }, { "b.ts": other, "a.ts": TWO }]) {
      expect((await judged(projectOf({ files, packages: { ...release, other: fork(PINNED) } }))).installedEffect).toEqual(both)
    }
    const scoped = { "a.ts": TWO, "b.ts": TWO.replace('"effect"', '"@s/other/Effect"').replace("{ Effect }", "* as Effect") }
    const exported = JSON.stringify({ name: "effect", version: PINNED, type: "module", exports: { "./*": { types: "./dist/*.d.ts", default: "./dist/*.js" } } })
    expect((await judged(projectOf({ files: scoped, packages: { ...release, "@s/other": { ...fork(PINNED), "package.json": exported } } }))).installedEffect).toEqual(both)
    // In a folder of its own module.
    const nested = Object.fromEntries(Object.entries(fork(PINNED)).map(([name, text]) => [`sub/node_modules/effect/${name}`, text]))
    const dir = projectOf({ files: { "a.ts": TWO, "sub/b.ts": TWO }, packages: release })
    write(dir, nested)
    expect((await judged(dir)).installedEffect).toEqual(both)
    // In a package that hands it on.
    const pkg = {
      "package.json": JSON.stringify({ name: "pkg", version: "1.0.0", type: "module", exports: { ".": { types: "./index.d.ts", default: "./index.js" } } }),
      "index.d.ts": 'export { Effect } from "effect"\n',
      "index.js": 'export { Effect } from "effect"\n',
      ...Object.fromEntries(Object.entries(fork(PINNED)).map(([name, text]) => [`node_modules/effect/${name}`, text])),
    }
    const handed = { "a.ts": TWO, "b.ts": TWO.replace('"effect"', '"pkg"') }
    expect((await judged(projectOf({ files: handed, packages: { ...release, pkg } }))).installedEffect).toEqual(both)
    // One that no file of the program finds is not one of its copies.
    const beside = projectOf({ files: { "a.ts": TWO }, packages: release })
    write(beside, nested)
    expect((await judged(beside)).installedEffect).toEqual([{ version: PINNED, says: SAME }])
    // Nor is one of another version, which would have been recognised if a result used it.
    const unused = projectOf({ files: { "a.ts": TWO, "sub/b.ts": PLAIN }, packages: release })
    write(join(unused, "sub/node_modules/effect"), fork("4.9.9"))
    expect((await judged(unused)).installedEffect).toEqual([{ version: PINNED, says: SAME }])
  })

  it("the modules with a result that leads to Effect have the entry, and no other", async () => {
    const files = {
      "a.ts": TWO, "b.ts": `import { two } from "./a.ts"\nexport const three = (n: number) => two(n + 1)\n`, "c.ts": PLAIN,
      "d.ts": `import { again } from "./g.ts"\nexport const four = (n: number) => again(n)\n`, "g.ts": `export { three as again } from "./b.ts"\n`, "e.ts": `import type { two } from "./a.ts"\nexport type Two = typeof two\nexport const five = (g: Two): Two => g\n`,
      // It imports one of them, and no result of it leads there.
      "f.ts": `import { two } from "./a.ts"\nimport { plain } from "./c.ts"\nexport const six = (n: number): number => plain(n)\n`,
    }
    const { program, outcomes } = await judged(projectOf({ files, packages: { effect: fork("4.9.9") } }))
    expect(outcomes).toMatchObject({ two: "extracted", three: "extracted", plain: "extracted", four: "extracted", five: "extracted", six: "extracted" })
    expect(program.modules.filter(({ assumptions }) => assumptions.some(({ id }) => id === INSTALLED_EFFECT_ID)).map(({ path }) => path)).toEqual(["a.ts", "b.ts", "d.ts", "e.ts"])
  })

  it("a program of which no result uses Effect has none", async () => {
    const none = { installedEffect: undefined, entries: [0] }
    expect(await judged(projectOf({ files: { "a.ts": PLAIN }, packages: { effect: fork("4.9.9") } }))).toMatchObject(none)
    expect(await judged(projectOf({ files: { "a.ts": `import { Effect } from "effect"\n${PLAIN}` }, packages: { effect: fork("4.9.9") } }))).toMatchObject(none)
    // The published package adds to the global scope wherever it is loaded.
    expect(await judged(projectOf({ files: { "a.ts": `import { Effect } from "effect"\n${PLAIN}` }, packages: { effect: INSTALLED } }))).toMatchObject(none)
    const refused = `import { Effect } from "effect"\nexport const started = (e: Effect.Effect<number>): Effect.Effect<number> => Effect.fork(e)\n${PLAIN}`
    expect(await judged(projectOf({ files: { "a.ts": refused }, packages: { effect: fork("4.9.9") } }))).toMatchObject({ outcomes: { started: "refused", plain: "extracted" }, ...none })
    // A module that no row is in, and a version that the rows are not for: their declarations alone are believed.
    const thing = { "dist/unstable/thing.d.ts": "export type Thing = number\n", "dist/unstable/thing.js": "export {}\n" }
    const manifest = JSON.stringify({ name: "effect", version: "4.9.9", type: "module", exports: { "./*": { types: "./dist/*.d.ts", default: "./dist/*.js" } } })
    const ofThing = `import type { Thing } from "effect/unstable/thing"\nexport const f = (n: Thing): Thing => n\n`
    expect(await judged(projectOf({ files: { "a.ts": ofThing }, packages: { effect: { "package.json": manifest, ...thing } } }))).toMatchObject({ outcomes: { f: "extracted" }, ...none })
    const old = { ...fork("3.10.0"), "dist/index.d.ts": `export * as Effect from "./Effect.js"\ndeclare global { interface Window2 { readonly n: 1 } }\n` }
    expect(await judged(projectOf({ files: { "a.ts": `import "effect"\n${PLAIN}` }, packages: { effect: old } }))).toMatchObject({ outcomes: { plain: "extracted" }, ...none })
    // A package of another name is a matter of its declarations alone.
    const other = { "package.json": JSON.stringify({ name: "pkg", version: "4.0.0", types: "./index.d.ts" }), "index.d.ts": "export type N = number\n" }
    expect(await judged(projectOf({ files: { "a.ts": `import type { N } from "pkg"\nexport const f = (n: N): N => n\n` }, packages: { pkg: other } }))).toMatchObject(none)
  })

  it("a copy is read once in a process", async () => {
    const dir = projectOf({ files: { "a.ts": TWO } })
    const copy = copyOfInstalled(join(dir, "node_modules", "effect"))
    const compared = [{ version: PINNED, says: SAME }]
    expect((await judged(dir)).installedEffect).toEqual(compared)
    writeFileSync(join(copy, "dist/Effect.js"), "")
    expect((await judged(dir)).installedEffect).toEqual(compared)
  })
})

/** T-P6-859: a package that hands on `effect` can load another copy than the one that TypeScript reads, in a folder of any name. */
describe("the copy that a package loads is found by its file", () => {
  const FX = 'export { Effect as Fx } from "fx"\n'
  const USES = `import { Effect } from "effect"
import { Fx } from "kit"
export const own = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x) => x + 1)
export const second = (n: number): Effect.Effect<number> => Fx.map(Fx.succeed(n), (x) => x + 1)
export const either = (n: number): Effect.Effect<number> => (n > 0 ? Effect.map(Effect.succeed(n), (x) => x + 1) : Fx.map(Fx.succeed(n), (x) => x + 1))
`
  /** A package with these declarations and this code, and packages below it. */
  const kit = (types: string, code: string, { name = "kit", more = {}, below = {} }: { readonly name?: string; readonly more?: object; readonly below?: Readonly<Record<string, Readonly<Record<string, string>>>> } = {}): Readonly<Record<string, string>> => ({
    "package.json": JSON.stringify({ name, version: "1.0.0", type: "module", main: "./index.js", types: "./index.d.ts", ...more }),
    "index.d.ts": types,
    "index.js": code,
    ...Object.fromEntries(Object.entries(below).flatMap(([folder, files]) => Object.entries(files).map(([file, text]) => [`node_modules/${folder}/${file}`, text]))),
  })
  const both = [{ version: PINNED, says: SAME }, { version: PINNED, says: OTHER }]
  const one = [{ version: PINNED, says: SAME }]
  const program = (packages: Program["packages"], source = USES): string => projectOf({ files: { "a.ts": source }, packages: { effect: INSTALLED, ...packages } })
  const copiesOf = async (dir: string): Promise<unknown> => {
    const { outcomes, installedEffect, entries } = await judged(dir)
    expect(Object.values(outcomes)).not.toContain("refused")
    expect(entries).toEqual([1])
    return installedEffect
  }

  it("in a folder of another name, and Node runs that copy", async () => {
    const dir = program({ kit: kit(FX, FX, { below: { fx: fork(PINNED) } }) })
    expect(await copiesOf(dir)).toEqual(both)
    const { second } = (await import(pathToFileURL(join(dir, "a.ts")).href)) as { readonly second: (n: number) => unknown }
    expect(second(1)).toEqual({ v: 1 })
  })

  it("an alias of npm beside the package, and a name that its own package.json gives", async () => {
    expect(await copiesOf(program({ kit: kit(FX, FX), fx: fork(PINNED) }))).toEqual(both)
    const mapped = FX.replace('"fx"', '"#fx"')
    expect(await copiesOf(program({ kit: kit(mapped, mapped, { more: { imports: { "#fx": "other" } } }), other: fork(PINNED) }))).toEqual(both)
    // Of a name with `#` only the file is known, and a package.json beside that file does not make it another package.
    const inner = { ...fork(PINNED), "dist/package.json": '{"name":"inner","type":"module"}' }
    expect(await copiesOf(program({ kit: kit(mapped, mapped, { more: { imports: { "#fx": "other" } } }), other: inner }))).toEqual(both)
  })

  it("a package that Node does not find by its name, and the code loads its file", async () => {
    const typesOnly = { ...fork(PINNED), "package.json": JSON.stringify({ name: "effect", version: PINNED, type: "module", exports: { ".": { types: "./dist/index.d.ts" } } }) }
    const code = 'export { Effect as Fx } from "./node_modules/fx/dist/index.js"\n'
    expect(await copiesOf(program({ kit: kit(FX, code, { below: { fx: typesOnly } }) }))).toEqual(both)
  })

  it("a link, to a folder of any name and place", async () => {
    for (const place of ["store/e", "node_modules/.store/e/node_modules/effect"]) {
      const dir = program({ kit: kit(FX, FX) })
      write(join(dir, place), fork(PINNED))
      symlinkSync(join(dir, place), join(dir, "node_modules/fx"))
      expect(await copiesOf(dir), place).toEqual(both)
    }
  })

  it("an unchanged second copy is the release, and a package.json inside a changed one hides nothing", async () => {
    const dir = program({ kit: kit(FX, FX) })
    const copy = copyOfInstalled(join(dir, "node_modules/kit/node_modules/fx"))
    expect(await copiesOf(dir)).toEqual(one)
    write(copy, { "dist/package.json": '{"name":"inner","type":"module"}' })
    const changed = program({ kit: kit(FX, FX) })
    renameSync(join(dir, "node_modules/kit/node_modules"), join(changed, "node_modules/kit/node_modules"))
    expect(await copiesOf(changed)).toEqual(both)
  })

  it("the code loads another copy than the declarations name, also through a further package", async () => {
    const types = 'export { Effect as Fx } from "effect"\n'
    expect(await copiesOf(program({ kit: kit(types, FX, { below: { fx: fork(PINNED) } }) }))).toEqual(both)
    // One of another version too: the declarations say that it is the one of the program.
    expect(await copiesOf(program({ kit: kit(types, FX, { below: { fx: fork("4.9.9") } }) }))).toEqual([...one, { version: "4.9.9", says: OTHER }])
    const core = { ...kit(types, 'export * from "./sub.js"\n', { name: "core", below: { fx: fork(PINNED) } }), "sub.js": FX }
    const from = 'export { Fx } from "core"\n'
    expect(await copiesOf(program({ kit: kit(from, from), core }))).toEqual(both)
    expect(await copiesOf(program({ kit: kit(from, FX, { below: { fx: fork(PINNED) } }), core: kit(types, types, { name: "core" }) }))).toEqual(both)
    expect(await copiesOf(program({ kit: kit(types, 'const { Effect } = require("fx")\nexports.Fx = Effect\n', { more: { type: "commonjs" }, below: { fx: fork(PINNED) } }) }))).toEqual(both)
  })

  it("one of two files of a package that the program imports loads it", async () => {
    const types = 'export { Effect as Fx } from "effect"\n'
    const two = kit(types, types, { more: { exports: { ".": "./index.js", "./sub": "./sub.js" } }, below: { fx: fork(PINNED) } })
    const first = `import { Fx as Sub } from "kit/sub"\n${USES}export const third = (n: number): Effect.Effect<number> => Sub.succeed(n)\n`
    expect(await copiesOf(program({ kit: { ...two, "sub.js": FX, "sub.d.ts": types } }, first))).toEqual(both)
  })

  it("the declarations of an import lie in another place than its code", async () => {
    const code = (more: object = {}): Readonly<Record<string, string>> => {
      const { "index.d.ts": _, ...files } = kit("", FX, { more: { types: undefined, ...more }, below: { fx: fork(PINNED) } })
      return files
    }
    const types = 'export { Effect as Fx } from "effect"\n'
    const runsOther = async (dir: string): Promise<void> => {
      const { second } = (await import(pathToFileURL(join(dir, "a.ts")).href)) as { readonly second: (n: number) => unknown }
      expect(second(1)).toEqual({ v: 1 })
      expect(await copiesOf(dir)).toEqual(both)
    }
    // A package of types.
    await runsOther(program({ kit: code(), "@types/kit": { "package.json": '{"name":"@types/kit","version":"1.0.0","type":"module","types":"./index.d.ts"}', "index.d.ts": types } }))
    // A module that the program declares.
    await runsOther(projectOf({ files: { "a.ts": USES, "shim.d.ts": `declare module "kit" {\n  ${types}}\n` }, packages: { effect: INSTALLED, kit: code() } }))
    // `paths`: to a file of the program, and to the declarations of Effect themselves.
    await runsOther(projectOf({ files: { "a.ts": USES }, packages: { effect: INSTALLED, kit: code() }, beside: { "types/kit.d.ts": types }, paths: { kit: ["./types/kit.d.ts"] } }))
    await runsOther(projectOf({ files: { "a.ts": USES.replace("{ Fx }", "{ Effect as Fx }") }, packages: { effect: INSTALLED, kit: { ...code(), "index.js": 'export { Effect } from "fx"\n' } }, paths: { kit: ["./node_modules/effect/dist/index.d.ts"] } }))
    // JavaScript of the program with its declarations beside it.
    await runsOther(projectOf({ files: { "a.ts": USES.replace('"kit"', '"./glue.js"') }, packages: { effect: INSTALLED, fx: fork(PINNED) }, beside: { "glue.d.ts": types, "glue.js": FX } }))
    // JavaScript of the program without any: the checker has no answer for the import.
    expect(await copiesOf(projectOf({ files: { "a.ts": `import "./side.js"\n${TWO}` }, packages: { effect: INSTALLED, fx: fork(PINNED) }, beside: { "side.js": FX } }))).toEqual(both)
    // Of a program with the name of Effect too, whose own code is then a copy that nobody compared.
    const named = projectOf({ files: { "a.ts": USES.replace('"kit"', '"./glue.js"') }, packages: { effect: INSTALLED, fx: fork(PINNED) }, beside: { "glue.d.ts": types, "glue.js": FX } })
    write(named, { "package.json": '{"name":"effect","version":"0.0.1","type":"module"}' })
    expect(JSON.stringify(await copiesOf(named))).toContain(OTHER)
  })

  it("the checker panics on the question what the imports are", async () => {
    const dir = program({ kit: kit('export { Effect as Fx } from "effect"\n', FX, { below: { fx: fork(PINNED) } }) })
    let panics = 0
    probeNativeReads(() => {
      if (!/effect-copies\.ts/.test(new Error().stack!)) return
      panics++
      throw new Error("injected checker panic")
    })
    try {
      expect(await copiesOf(dir)).toEqual(both)
    } finally {
      probeNativeReads(undefined)
    }
    // One question for all imports.
    expect(panics).toBe(1)
  })

  it("the declarations of a package have Effect from a name that every file sees", async () => {
    const copies = async (kitTypes: string, { more = {}, source = USES, files = {}, types = [] }: { readonly more?: Program["packages"]; readonly source?: string; readonly files?: Readonly<Record<string, string>>; readonly types?: readonly string[] }): Promise<void> => {
      const dir = projectOf({ files: { "a.ts": source, ...files }, packages: { effect: INSTALLED, kit: kit(kitTypes, FX, { below: { fx: fork(PINNED) } }), ...more }, types })
      const { second } = (await import(pathToFileURL(join(dir, "a.ts")).href)) as { readonly second: (n: number) => unknown }
      expect(second(1)).toEqual({ v: 1 })
      expect((await judged(dir)).outcomes).toMatchObject({ second: "extracted" })
      expect(await copiesOf(dir)).toEqual(both)
    }
    const typesOnly = (text: string): Readonly<Record<string, string>> => ({ "package.json": '{"name":"fxg","version":"1.0.0","type":"module","types":"./index.d.ts"}', "index.d.ts": text })
    const GLOBAL = 'import { Effect as E } from "effect"\ndeclare global {\n  const FxGlobal: typeof E\n}\nexport {}\n'
    const FROM_GLOBAL = "export declare const Fx: typeof FxGlobal\n"
    // By a reference, by `types` of the options, and by a file of the program.
    await copies(`/// <reference types="fxg" />\n${FROM_GLOBAL}`, { more: { fxg: typesOnly(GLOBAL) } })
    await copies(FROM_GLOBAL, { more: { fxg: typesOnly(GLOBAL) }, types: ["fxg"] })
    await copies(FROM_GLOBAL, { files: { "globals.d.ts": GLOBAL } })
    // A file that is no module, and the name that a module has for all.
    await copies(FROM_GLOBAL, { more: { fxg: typesOnly('declare const FxGlobal: typeof import("effect").Effect\n') }, types: ["fxg"] })
    await copies("export declare const Fx: typeof FxAll.Effect\n", { more: { fxg: typesOnly('export { Effect } from "effect"\nexport as namespace FxAll\n') }, types: ["fxg"] })
    // A member that another package adds to an interface.
    const reg = kit("export interface Reg { readonly n: number }\n", "export {}\n", { name: "reg" })
    const plug = kit('import { Effect as E } from "effect"\ndeclare module "reg" {\n  interface Reg { readonly fx: typeof E }\n}\nexport {}\n', "export {}\n", { name: "plug" })
    await copies('import type { Reg } from "reg"\nexport declare const Fx: Reg["fx"]\n', { more: { reg, plug }, source: `import "plug"\n${USES}` })
    // And a global of that type: nobody imports the package that has it.
    const regAll = kit("export interface Reg { readonly n: number }\ndeclare global {\n  const RegAll: Reg\n}\n", "export {}\n", { name: "reg" })
    await copies('export declare const Fx: (typeof RegAll)["fx"]\n', { more: { reg: regAll, plug }, types: ["reg", "plug"] })
  })

  it("no other copy runs", async () => {
    const types = 'export { Effect as Fx } from "effect"\n'
    expect(await copiesOf(program({ kit: kit(types, types, { below: { fx: fork(PINNED) } }) }))).toEqual(one)
    // A copy of another version would have been recognised if a result used it.
    const unused = projectOf({ files: { "a.ts": TWO, "b.ts": 'import { Effect } from "other"\nexport const f = (n: number): number => n\nexport { Effect }\n' }, packages: { effect: INSTALLED, other: fork("4.9.9") } })
    expect((await judged(unused)).installedEffect).toEqual(one)
    // The program itself has the name and the version.
    const named = projectOf({ files: { "a.ts": `${TWO}export { n } from "./b.ts"\n`, "b.ts": "export const n = 1\n" }, packages: { effect: INSTALLED } })
    write(named, { "package.json": JSON.stringify({ name: "effect", version: PINNED, type: "module" }) })
    expect((await judged(named)).installedEffect).toEqual(one)
    // A package that has nothing of Effect in its declarations.
    const plain = `import { n } from "kit"\n${TWO}export const m = (k: number): number => k\nexport type N = typeof n\n`
    expect(await copiesOf(program({ kit: kit("export declare const n: number\n", 'import "fx"\nexport const n = 1\n', { below: { fx: fork(PINNED) } }) }, plain))).toEqual(one)
    expect(await copiesOf(program({ kit: kit("export declare const n: number\n", 'import "fx"\nexport const n = 1\n', { below: { fx: fork(PINNED) } }) }, `${plain}export declare namespace Own { type N = number }\n`))).toEqual(one)
  })
})
