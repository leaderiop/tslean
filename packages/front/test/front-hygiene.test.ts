import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { withProject } from "../src/project.ts"
// @ts-expect-error The gate is a plain ES module with no declarations.
import { checkFrontHygiene } from "../../../scripts/check-front-hygiene.mjs"

/** The front-end hygiene gate's checker-adapter rules and the test-seam rule (D-09 enforcement ii), and the compile-time half of the seam (D-09 enforcement i). */

const hygiene = checkFrontHygiene as (root?: string) => string[]
const repositoryRoot = path.resolve(import.meta.dirname, "../../..")

const PLANTED = "packages/front/src/planted.ts"
/** The deleted bridge's name, spelled from parts so that the repository holds no mention of it. */
const BRIDGE = ["raw", "Checker"].join("")

/** One planted source per rule: each MUST trip its own rule. */
const VIOLATIONS: ReadonlyArray<readonly [rule: string, source: string]> = [
  ["ts-import", 'import { API } from "typescript/unstable/sync"\nexport const api = API\n'],
  ["checker", "export const read = (ctx: { checker: unknown }) => ctx.checker\n"],
  ["checker", "export const read = (checker: { getTypeAtLocation(n: number): number }) => checker.getTypeAtLocation(1)\n"],
  ["api-view", "export const read = (type: unknown) => (type as unknown as { intrinsicName?: string }).intrinsicName\n"],
  ["flag-enum", "export const read = () => SymbolFlags.Alias\n"],
  ["flag-enum", "export const read = () => NodeFlags.Const\n"],
  ["flag-mask", "export const read = (list: { flags: number }) => (list.flags & 2) !== 0\n"],
  ["flag-mask", "export const read = () => 1 << 5\n"],
  ["bridge", `export const read = (adapter: unknown) => ${BRIDGE}(adapter)\n`],
  ["test-seam", 'import { probeNativeReads } from "./tsapi.ts"\nprobeNativeReads(undefined)\n'],
]

describe("front hygiene: checker-adapter rules and the test-seam rule", () => {
  const roots: string[] = []
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
  })

  function rootWith(files: Readonly<Record<string, string>>): string {
    const root = mkdtempSync(path.join(tmpdir(), "front-hygiene-"))
    roots.push(root)
    for (const [file, source] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      writeFileSync(path.join(root, file), source)
    }
    return root
  }

  it("the committed tree passes", () => {
    expect(hygiene(repositoryRoot)).toEqual([])
  })

  it("every rule of the gate has a planted case in this list (no rule is untested)", () => {
    const ruleNames = new Set(VIOLATIONS.map(([rule]) => rule))
    for (const rule of ["ts-import", "checker", "api-view", "flag-enum", "flag-mask", "bridge", "test-seam"]) expect(ruleNames.has(rule)).toBe(true)
  })

  for (const [rule, source] of VIOLATIONS) {
    it(`rule ${rule} fires on a planted violation and only on it`, () => {
      const root = rootWith({ [PLANTED]: source })
      const failures = hygiene(root)
      expect(failures.length).toBeGreaterThan(0)
      expect(failures.every((failure) => failure.startsWith(`${PLANTED}:`))).toBe(true)
      expect(failures.some((failure) => failure.includes(`: ${rule}: `))).toBe(true)
    })

    if (rule !== "test-seam") {
      it(`no file is exempt from ${rule}: it fires in the former ratchet file lower/context.ts too`, () => {
        const root = rootWith({ "packages/front/src/lower/context.ts": source })
        expect(hygiene(root).some((failure) => failure.includes(`: ${rule}: `))).toBe(true)
      })
    }
  }

  it("the adapter file itself is never checked by the adapter rules", () => {
    const root = rootWith({
      "packages/front/src/tsapi.ts": 'import { API } from "typescript/unstable/sync"\nexport const read = () => SymbolFlags.Alias | (1 << 5)\nexport const c = (ctx: { checker: unknown }) => ctx.checker\n',
      "packages/front/src/tsapi/more.ts": 'import { API } from "typescript/unstable/sync"\nexport const x = API\n',
    })
    expect(hygiene(root)).toEqual([])
  })

  describe("test-seam: probeNativeReads stays in tests", () => {
    const seam = 'import { probeNativeReads } from "./tsapi.ts"\nprobeNativeReads(undefined)\n'

    it("a planted production import fails, in the front end and in any other package", () => {
      for (const file of [PLANTED, "packages/front/src/lower/planted.ts", "packages/cli/src/planted.ts", "packages/tsir/src/planted.ts"]) {
        const failures = hygiene(rootWith({ [file]: seam }))
        expect(failures.length, file).toBe(2)
        expect(failures.every((failure) => failure.startsWith(`${file}:`) && failure.includes(": test-seam: probeNativeReads"))).toBe(true)
      }
    })

    it("tsapi.ts (where it is defined) and a test file do not fail", () => {
      const root = rootWith({
        "packages/front/src/tsapi.ts": "export function probeNativeReads(probe: (() => void) | undefined): void { void probe }\n",
        "packages/front/test/lower-panic.test.ts": seam,
        "packages/cli/test/planted.test.ts": seam,
      })
      expect(hygiene(root)).toEqual([])
    })

    it("a look-alike identifier does not fire (the rule matches the whole word)", () => {
      expect(hygiene(rootWith({ [PLANTED]: "export const probeNativeReadsAll = 1\n" }))).toEqual([])
    })

    it("a re-export from a lower file fires too", () => {
      // Not only a call: a bare re-export of the seam is a use.
      const root = rootWith({ "packages/front/src/lower/expr.ts": 'export { probeNativeReads } from "../tsapi.ts"\n' })
      expect(hygiene(root).some((failure) => failure.includes(": test-seam: "))).toBe(true)
    })
  })
})

/** The compile-time half (D-09 enforcement i): a caller outside `tsapi.ts` cannot name a raw checker type, a flag enum or a handle member. Planted files are type-checked through the front end's own TypeScript API (`withProject`) against the real `tsapi.ts`. */
describe("the raw checker types are not exported by tsapi.ts", () => {
  const adapterModule = path.join(repositoryRoot, "packages/front/src/tsapi.ts")
  const roots: string[] = []
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
  })

  function compileErrors(source: string): string[] {
    const root = mkdtempSync(path.join(tmpdir(), "front-seam-"))
    roots.push(root)
    writeFileSync(path.join(root, "package.json"), '{ "type": "module" }\n')
    writeFileSync(
      path.join(root, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: { strict: true, noEmit: true, allowImportingTsExtensions: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", skipLibCheck: true, types: [] },
        files: ["planted.ts"],
      }),
    )
    writeFileSync(path.join(root, "planted.ts"), source.replaceAll("<tsapi>", adapterModule))
    // The planted file imports the real `tsapi.ts` from outside its temporary root, which the loader refuses as a
    // project (TSL-E005, T-CHK-12; project-outside-root.test.ts). This test is about the checker's type errors, so
    // that one refusal is not one of them.
    return withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ errors }) => errors.filter((error) => error.code !== "TSL-E005").map((error) => error.message))
  }

  it("a planted file that uses only the adapter surface compiles (positive control)", () => {
    expect(
      compileErrors(
        'import type { CheckerAdapter, Node, TypeRef } from "<tsapi>"\nexport const read = (adapter: CheckerAdapter, node: Node): TypeRef | undefined => adapter.typeAt(node)\n',
      ),
    ).toEqual([])
  })

  for (const name of ["Checker", "Type", "Symbol", "Signature", "SignatureFlags"]) {
    it(`a planted \`import type { ${name} }\` does not compile`, () => {
      const errors = compileErrors(`import type { ${name} } from "<tsapi>"\nexport type Planted = ${name}\n`)
      expect(errors.some((message) => message.includes(name) && /TS2305|TS2459|TS2724/.test(message)), errors.join("\n")).toBe(true)
    })
  }

  for (const name of ["TypeFlags", "SymbolFlags", "ObjectFlags", "ElementFlags", "SignatureKind", "NodeFlags", BRIDGE]) {
    it(`a planted \`import { ${name} }\` does not compile`, () => {
      const errors = compileErrors(`import { ${name} } from "<tsapi>"\nexport const planted = ${name}\n`)
      expect(errors.some((message) => message.includes(name) && /TS2305|TS2459|TS2724/.test(message)), errors.join("\n")).toBe(true)
    })
  }

  it("a handle member of a ref cannot be read", () => {
    const errors = compileErrors(
      'import type { SymbolRef, TypeRef, SignatureRef } from "<tsapi>"\nexport const read = (t: TypeRef, s: SymbolRef, g: SignatureRef) => [t.id, t.flags, s.name, s.flags, g.parameters]\n',
    )
    expect(errors.length).toBeGreaterThanOrEqual(5)
    expect(errors.every((message) => /does not exist on type/.test(message))).toBe(true)
  })

  it("a raw handle is not assignable to a ref, nor a ref to another kind of ref", () => {
    const errors = compileErrors(
      'import type { SymbolRef, TypeRef } from "<tsapi>"\nexport const a = (t: TypeRef): SymbolRef => t\nexport const b = (t: { id: number }): TypeRef => t\n',
    )
    expect(errors).toHaveLength(2)
  })
})
