import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { admitsPackageVersion, LibraryRegistry } from "../src/registry/index.ts"
import { areaEntries, EFFECT_PACKAGE_RANGE } from "../src/registry/effect.ts"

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

type Install = { readonly packageJson: "none" } | { readonly packageJson: "named"; readonly name: string; readonly version: string | undefined }

/** A scratch project: the fixture's source, and its `effect` declarations under `node_modules/effect`. With no
 * `package.json` the bare specifiers resolve through `paths` to the same `dist/` files. */
function project(install: Install): string {
  const dir = mkdtempSync(join(tmpdir(), "tsl-t-p5-15-"))
  scratch.push(dir)
  const copy = (from: string, to: string): void => {
    mkdirSync(dirname(join(dir, to)), { recursive: true })
    writeFileSync(join(dir, to), readFileSync(join(FIXTURE, from), "utf8"))
  }
  copy("src/index.ts", "src/index.ts")
  for (const file of ["index.d.ts", "Effect.d.ts"]) copy(`effect/dist/${file}`, `node_modules/effect/dist/${file}`)
  const pkg = join(dir, "node_modules", "effect")
  const tsconfig = JSON.parse(readFileSync(join(FIXTURE, "tsconfig.template.json"), "utf8")) as { compilerOptions: Record<string, unknown> }
  if (install.packageJson === "named") {
    const manifest = JSON.parse(readFileSync(join(FIXTURE, "effect", "package.json.template"), "utf8")) as Record<string, unknown>
    manifest["name"] = install.name
    if (install.version === undefined) delete manifest["version"]
    else manifest["version"] = install.version
    writeFileSync(join(pkg, "package.json"), JSON.stringify(manifest, null, 2))
  } else {
    tsconfig.compilerOptions["paths"] = {
      "effect": ["./node_modules/effect/dist/index.d.ts"],
      "effect/Effect": ["./node_modules/effect/dist/Effect.d.ts"],
    }
  }
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify(tsconfig, null, 2))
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

  for (const version of ["4.0.0-rc.117", "4.1.0", "4.0.0"]) {
    it(`effect@${version} is inside the range: the same declarations are recognised and lower to the adapter rows`, async () => {
      const x = await extract({ packageJson: "named", name: "effect", version })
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

  it("the registry refuses a malformed range and a range on an entry that models no package", () => {
    expect(() => new LibraryRegistry([{ id: "pkg:effect/Effect#succeed", kind: "fn", status: "adapter", packageRange: ">=4" }])).toThrow(/malformed package range/)
    expect(() => new LibraryRegistry([{ id: "lib:ts/never#type", kind: "type", status: "adapter", packageRange: "4.x" }])).toThrow(/only on a pkg: entry/)
    expect(() => new LibraryRegistry([{ id: "pkg:effect/Effect#succeed", kind: "fn", status: "adapter", packageRange: "4.x" }])).not.toThrow()
  })
})
