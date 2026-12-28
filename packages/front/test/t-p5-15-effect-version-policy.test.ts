import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { declarationPackage } from "../src/origin.ts"
import type { CheckerAdapter } from "../src/tsapi.ts"
import { admitsPackageVersion, LibraryRegistry, packageRangeOf, type LibraryModelEntry } from "../src/registry/index.ts"
import { areaEntries, EFFECT_PACKAGE_RANGE } from "../src/registry/effect.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P5-15 — the Effect version policy in the new pipeline (ADR-EL-016, EL-COMP-001 pin policy, EL-COMP-011 §1,
 * BEH-EL-026, INV-EL-022). The adapter recognises a declaration of the `effect` package only when the package's own
 * `package.json` records a version inside the governed range of the registry entries (`4.x`, its prereleases included);
 * any other version, a `package.json` with no version and an `effect` directory with no `package.json` are refused
 * `TSL-E408`, located, and nothing of the declaration lowers as an adapter row (no `libCall` of an Effect model, no
 * external). The fixture (`fixtures/t-p5-15-effect-versions/`) is one declaration surface with the pinned major-4 module
 * and export names (`dist/Effect.d.ts`: `Effect`, `succeed`, `map`, `gen`), installed in a scratch project under the OS
 * temp dir with the version under test written into its `package.json`, so only the version differs. */

const FIXTURE = new URL("./fixtures/t-p5-15-effect-versions/", import.meta.url).pathname
const MODULE = "src/index.ts"
const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** Where the package ships its declarations, relative to its root: `dist/` (the major-4 layout, the default), `dist/dts/`
 * (the layout effect 3.x ships) or the root itself. */
type Layout = "dist" | "dist/dts" | "root"

type Install = ({ readonly packageJson: "none" } | { readonly packageJson: "named"; readonly name: string; readonly version: string | undefined }) & {
  readonly layout?: Layout
  /** The directory under `node_modules` the package is installed in (an npm alias installs `effect` under another name). */
  readonly installedAs?: string
  /** A second module written beside the fixture's (`src/extra.ts`). */
  readonly extra?: string
}

/** A scratch project: the fixture's source, and its `effect` declarations under `node_modules/<installedAs>` in the
 * chosen layout. With no `package.json` the bare specifiers resolve through `paths` to the same files. */
function project(install: Install): string {
  const dir = mkdtempSync(join(tmpdir(), "tsl-t-p5-15-"))
  scratch.push(dir)
  const copy = (from: string, to: string): void => {
    mkdirSync(dirname(join(dir, to)), { recursive: true })
    writeFileSync(join(dir, to), readFileSync(join(FIXTURE, from), "utf8"))
  }
  const layout = install.layout ?? "dist"
  const installedAs = install.installedAs ?? "effect"
  const prefix = layout === "root" ? "" : `${layout}/`
  copy("src/index.ts", "src/index.ts")
  if (install.extra !== undefined) writeFileSync(join(dir, "src", "extra.ts"), install.extra)
  for (const file of ["index.d.ts", "Effect.d.ts"]) copy(`effect/dist/${file}`, `node_modules/${installedAs}/${prefix}${file}`)
  const pkg = join(dir, "node_modules", installedAs)
  const tsconfig = JSON.parse(readFileSync(join(FIXTURE, "tsconfig.template.json"), "utf8")) as { compilerOptions: Record<string, unknown> }
  if (install.packageJson === "named") {
    const template = readFileSync(join(FIXTURE, "effect", "package.json.template"), "utf8").replaceAll("./dist/", `./${prefix}`)
    const manifest = JSON.parse(template) as Record<string, unknown>
    manifest["name"] = install.name
    if (install.version === undefined) delete manifest["version"]
    else manifest["version"] = install.version
    writeFileSync(join(pkg, "package.json"), JSON.stringify(manifest, null, 2))
  }
  if (install.packageJson === "none" || installedAs !== "effect") {
    tsconfig.compilerOptions["paths"] = {
      "effect": [`./node_modules/${installedAs}/${prefix}index.d.ts`],
      "effect/Effect": [`./node_modules/${installedAs}/${prefix}Effect.d.ts`],
    }
  }
  writeFileSync(join(dir, "tsconfig.json"), programConfig(tsconfig))
  return dir
}

async function extract(install: Install) {
  const dir = project(install)
  return extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
}

type Extraction = Awaited<ReturnType<typeof extract>>

/** Every object node of a value, depth-first. */
function nodes(value: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(value)) for (const item of value) nodes(item, out)
  else if (value !== null && typeof value === "object") {
    out.push(value as Record<string, unknown>)
    for (const item of Object.values(value)) nodes(item, out)
  }
  return out
}

const functionNames = (x: Extraction): string[] => (x.program.modules.find((m) => m.path === MODULE)?.functions ?? []).map((f) => f.name).sort()
const effectModels = (x: Extraction): string[] =>
  nodes(x.program.modules).flatMap((node) => (typeof node["model"] === "string" && node["model"].startsWith("pkg:effect/") ? [node["model"]] : []))
const effectExternals = (x: Extraction): string[] => nodes(x.program.modules).flatMap((node) => (typeof node["id"] === "string" && node["id"].startsWith("x:effect") ? [node["id"]] : []))
const refusals = (x: Extraction, code: string) => x.program.diagnostics.filter((d) => d.code === code)

const ADAPTED = ["block", "named", "one", "read", "twice"]

const UNGOVERNED: ReadonlyArray<readonly [string, Install, string]> = [
  ["a 3.x effect", { packageJson: "named", name: "effect", version: "3.10.0" }, "effect@3.10.0"],
  ["a 5.x effect", { packageJson: "named", name: "effect", version: "5.0.0" }, "effect@5.0.0"],
  ["a 5.x prerelease", { packageJson: "named", name: "effect", version: "5.0.0-rc.1" }, "effect@5.0.0-rc.1"],
  ["a version that is no semantic version", { packageJson: "named", name: "effect", version: "4" }, "effect@4"],
  ["a package.json with no version", { packageJson: "named", name: "effect", version: undefined }, "an `effect` package that records no version"],
  ["no package.json", { packageJson: "none" }, "an `effect` package directory with no package.json"],
  ["a package.json naming another package", { packageJson: "named", name: "not-effect", version: "4.0.0-rc.117" }, 'a package named "not-effect"'],
  // The package root decides membership, not the major-4 `dist/<Module>.d.ts` shape (review F1).
  ["a 3.x effect in the layout 3.x ships (dist/dts/)", { packageJson: "named", name: "effect", version: "3.10.0", layout: "dist/dts" }, "effect@3.10.0"],
  ["a 5.x effect with its declarations at the package root", { packageJson: "named", name: "effect", version: "5.0.0", layout: "root" }, "effect@5.0.0"],
  ["a 3.x effect installed under an npm alias", { packageJson: "named", name: "effect", version: "3.10.0", installedAs: "effect3" }, "effect@3.10.0"],
  ["no package.json, declarations at the package root", { packageJson: "none", layout: "root" }, "an `effect` package directory with no package.json"],
]

describe("T-P5-15: an effect declaration outside the governed range is refused, never recognised", () => {
  for (const [label, install, found] of UNGOVERNED) {
    it(`${label}: TSL-E408, located, naming the version and the range; nothing lowers as an adapter row`, async () => {
      const x = await extract(install)
      const e408 = refusals(x, "TSL-E408")
      // Every declaration that reaches the effect package is refused with the new code, located in the module.
      expect(new Set(e408.map((d) => d.span.line)).size).toBeGreaterThanOrEqual(ADAPTED.length)
      for (const d of e408) {
        expect(d.span.file).toBe(MODULE)
        expect(d.span.line).toBeGreaterThan(0)
        expect(d.span.column).toBeGreaterThan(0)
        expect(d.message).toContain(found)
        expect(d.message).toContain(`governed Effect range ${EFFECT_PACKAGE_RANGE}`)
      }
      // The refused declarations are gone; the plain one stays.
      expect(functionNames(x)).toEqual(["plain"])
      for (const name of ADAPTED) {
        const outcome = x.outcomes.find((o) => o.decl === `v:${MODULE}#${name}`)
        expect(outcome, name).toBeDefined()
        expect(JSON.stringify(outcome), name).toContain("TSL-E408")
      }
      // No Effect model anywhere in the program, and no external of the package.
      expect(effectModels(x)).toEqual([])
      expect(effectExternals(x)).toEqual([])
      // No other adapter code stands in for the version refusal.
      expect(x.program.diagnostics.filter((d) => /^TSL-E40[0-7]$/.test(d.code))).toEqual([])
    })
  }

  it("each refusal is at its own site: the call, the named import's call, the type, the block owner, the value read", async () => {
    const x = await extract({ packageJson: "named", name: "effect", version: "3.10.0" })
    const source = readFileSync(join(FIXTURE, "src", "index.ts"), "utf8").split("\n")
    const at = (needle: string): number => source.findIndex((line) => line.includes(needle)) + 1
    const sites = refusals(x, "TSL-E408").map((d) => [d.span.line, d.message.replace(/^.*?: (.*) is declared in .*$/, "$1")])
    expect(sites).toEqual([
      [at("return Effect.succeed(1)"), "Effect.succeed"],
      [at("return succeed(2)"), "succeed"],
      [at("export function twice(e: Effect.Effect<number>)"), "the type Effect"],
      [at("return Effect.gen("), "Effect.gen"],
      [at("const f = Effect.succeed"), "Effect.succeed"],
    ])
  })

  const GOVERNED: ReadonlyArray<readonly [string, Install]> = [
    ...["4.0.0-rc.117", "4.1.0", "4.0.0"].map((version): readonly [string, Install] => [`effect@${version}`, { packageJson: "named", name: "effect", version }]),
    // A governed package is recognised by its root too, whatever its layout or install directory.
    ["effect@4.0.0-rc.117 with its declarations at the package root", { packageJson: "named", name: "effect", version: "4.0.0-rc.117", layout: "root" }],
    ["effect@4.0.0-rc.117 installed under an npm alias", { packageJson: "named", name: "effect", version: "4.0.0-rc.117", installedAs: "effect4" }],
    // The package root is the named `package.json`'s directory, here below the installed directory `node_modules/vendor`.
    ["effect@4.0.0-rc.117 whose package root lies below its install directory", { packageJson: "named", name: "effect", version: "4.0.0-rc.117", installedAs: "vendor/effect" }],
  ]
  for (const [label, install] of GOVERNED) {
    it(`${label} is inside the range: the same declarations are recognised and lower to the adapter rows`, async () => {
      const x = await extract(install)
      expect(refusals(x, "TSL-E408")).toEqual([])
      // The Effect value read keeps its major-4 refusal (TSL-E401: not a row); every other declaration extracts.
      expect(functionNames(x)).toEqual(["block", "named", "one", "plain", "twice"])
      const models = new Set(effectModels(x))
      expect(models.has("pkg:effect/Effect#succeed")).toBe(true)
      expect(models.has("pkg:effect/Effect#map")).toBe(true)
      expect(models.has("pkg:effect/Effect#gen")).toBe(true)
      expect(models.has("pkg:effect/Effect#Effect")).toBe(true)
      expect(effectExternals(x)).toEqual([])
    })
  }

  it("a governed package's declaration in a nested directory (dist/dts/ at 4.x) is no Effect module's: no row, no version refusal, no adapter refusal", async () => {
    // `src/extra.ts` calls the export in a function whose signature names no Effect type, so the call itself is judged.
    const extra = 'import { Effect } from "effect"\n\nexport function call(): number {\n  Effect.succeed(1)\n  return 1\n}\n'
    const x = await extract({ packageJson: "named", name: "effect", version: "4.0.0-rc.117", layout: "dist/dts", extra })
    expect(refusals(x, "TSL-E408")).toEqual([])
    expect(x.program.diagnostics.filter((d) => /^TSL-E40[0-7]$/.test(d.code))).toEqual([])
    expect(effectModels(x)).toEqual([])
    // The call is judged by the generic rules: no adapter row and no version refusal stands in for them.
    // (Here the generic type rule refuses the call's `never` channel, TSL-E116, located at the call; the lowering never fails.)
    expect(x.program.diagnostics.filter((d) => d.code === "TSL-E241")).toEqual([])
    expect(x.program.diagnostics.filter((d) => d.span.file === "src/extra.ts").map((d) => [d.code, d.span.line])).toEqual([["TSL-E116", 4]])
  })
})

describe("T-P5-15: the governed range lives on the registry entries", () => {
  it("every pkg:effect entry carries the one range; the never type, no package's, carries none", () => {
    for (const entry of areaEntries) {
      if (entry.id.startsWith("pkg:effect/")) expect(entry.packageRange, entry.id).toBe(EFFECT_PACKAGE_RANGE)
      else expect(entry.packageRange, entry.id).toBeUndefined()
    }
    expect(EFFECT_PACKAGE_RANGE).toBe("4.x")
  })

  it("admitsPackageVersion: the major of a semantic version, prereleases included; anything else is outside", () => {
    for (const v of ["4.0.0", "4.0.0-rc.117", "4.1.0", "4.12.3+build.7", "4.0.0-0"]) expect(admitsPackageVersion("4.x", v), v).toBe(true)
    for (const v of [undefined, "", "3.10.0", "5.0.0", "5.0.0-rc.1", "40.0.0", "14.0.0", "4", "4.0", "v4.0.0", "04.0.0", "4.0.0 ", "4.x", "^4.0.0"]) {
      expect(admitsPackageVersion("4.x", v), String(v)).toBe(false)
    }
    expect(admitsPackageVersion("0.x", "0.3.1")).toBe(true)
    expect(() => admitsPackageVersion("^4.0.0", "4.0.0")).toThrow(/malformed package range/)
    expect(() => admitsPackageVersion("4", "4.0.0")).toThrow(/malformed package range/)
  })

  it("packageRangeOf reads the one range of a package from its entries; entries that disagree are a registry error", () => {
    expect(packageRangeOf(areaEntries, "effect")).toBe(EFFECT_PACKAGE_RANGE)
    expect(packageRangeOf(areaEntries, "eff")).toBeUndefined()
    expect(packageRangeOf([{ id: "pkg:@s/p/M#x", kind: "fn", status: "adapter", packageRange: "1.x" }], "@s/p")).toBe("1.x")
    const fn = (id: `pkg:${string}`, packageRange?: string): LibraryModelEntry => ({ id, kind: "fn", status: "adapter", ...(packageRange === undefined ? {} : { packageRange }) })
    expect(() => packageRangeOf([fn("pkg:effect/Effect#succeed", "4.x"), fn("pkg:effect/Effect#map", "5.x")], "effect")).toThrow(/disagree/)
    expect(() => packageRangeOf([fn("pkg:effect/Effect#succeed", "4.x"), fn("pkg:effect/Effect#map")], "effect")).toThrow(/disagree/)
    expect(() => new LibraryRegistry([fn("pkg:effect/Effect#succeed", "4.x"), fn("pkg:effect/Effect#map")])).toThrow(/disagree/)
    expect(() => new LibraryRegistry([fn("pkg:@s/p/M#x", "4.x"), fn("pkg:@s/p/N#y", "3.x")])).toThrow(/package @s\/p/)
    // Different packages may govern different ranges.
    expect(() => new LibraryRegistry([fn("pkg:effect/Effect#succeed", "4.x"), fn("pkg:other/M#x", "1.x"), fn("pkg:third/M#x")])).not.toThrow()
  })

  it("the registry refuses a malformed range and a range on an entry that models no package", () => {
    expect(() => new LibraryRegistry([{ id: "pkg:effect/Effect#succeed", kind: "fn", status: "adapter", packageRange: ">=4" }])).toThrow(/malformed package range/)
    expect(() => new LibraryRegistry([{ id: "lib:ts/never#type", kind: "type", status: "adapter", packageRange: "4.x" }])).toThrow(/only on a pkg: entry/)
    expect(() => new LibraryRegistry([{ id: "pkg:effect/Effect#succeed", kind: "fn", status: "adapter", packageRange: "4.x" }])).not.toThrow()
  })
})

describe("T-P5-15: a declaration's package is its installed package root, whatever the layout", () => {
  it("declarationPackage: the innermost node_modules/<name> (scoped too), and the nearest named package.json up to it and no further", () => {
    const root = mkdtempSync(join(tmpdir(), "tsl-t-p5-15-pkg-"))
    scratch.push(root)
    const write = (path: string, text: string): void => {
      mkdirSync(dirname(join(root, path)), { recursive: true })
      writeFileSync(join(root, path), text)
    }
    write("package.json", JSON.stringify({ name: "the-project", version: "1.0.0" }))
    write("node_modules/effect/package.json", JSON.stringify({ name: "effect", version: "3.10.0" }))
    write("node_modules/effect/dist/cjs/package.json", JSON.stringify({ type: "commonjs" }))
    write("node_modules/@s/p/package.json", JSON.stringify({ name: "@s/p", version: "2.0.0" }))
    write("node_modules/@s/package.json", JSON.stringify({ name: "not-the-scope-package" }))
    write("node_modules/bare/x.d.ts", "")
    write("node_modules/effect/node_modules/inner/package.json", JSON.stringify({ name: "inner" }))
    const adapter = {} as CheckerAdapter
    const at = (path: string) => declarationPackage(adapter, join(root, path))
    const slashed = root.replaceAll("\\", "/")
    expect(at("src/index.ts")).toBeUndefined()
    expect(at("node_modules/x.d.ts")).toBeUndefined()
    expect(at("node_modules/effect/dist/dts/Effect.d.ts")).toEqual({
      directory: `${slashed}/node_modules/effect`,
      installedAs: "effect",
      manifest: { root: `${slashed}/node_modules/effect`, name: "effect", version: "3.10.0" },
    })
    // A nameless package.json (`{"type": "commonjs"}`) is no package root.
    expect(at("node_modules/effect/dist/cjs/Effect.d.ts")?.manifest?.name).toBe("effect")
    expect(at("node_modules/@s/p/dist/M.d.ts")).toMatchObject({ installedAs: "@s/p", manifest: { name: "@s/p", version: "2.0.0" } })
    // No package.json in the installed directory: the enclosing project's is not the package's.
    expect(at("node_modules/bare/x.d.ts")).toEqual({ directory: `${slashed}/node_modules/bare`, installedAs: "bare", manifest: undefined })
    expect(at("node_modules/effect/node_modules/inner/I.d.ts")).toMatchObject({ installedAs: "inner", manifest: { name: "inner" } })
  })
})
