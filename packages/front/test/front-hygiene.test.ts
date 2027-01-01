import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, describe, expect, it } from "vitest"

import { withProject } from "../src/project.ts"
// @ts-expect-error The gate is a plain ES module with no declarations.
import * as gate from "../../../scripts/check-front-hygiene.mjs"
import { programConfig } from "./support/program-config.ts"

/** The front-end hygiene gate: the checker-adapter rules, the adapter-file rules and the test-seam rules (D-09 enforcement ii), and the compile-time half of the seam (D-09 enforcement i). */

type RuleTable = ReadonlyArray<readonly [rule: string, expression: RegExp, ...rest: unknown[]]>
interface Gate {
  readonly checkFrontHygiene: (root?: string) => string[]
  readonly ruleNames: () => string[]
  readonly RULE_TABLES: Readonly<Record<string, RuleTable>>
}
const loadedGate = gate as unknown as Gate
const hygiene = loadedGate.checkFrontHygiene
const repositoryRoot = path.resolve(import.meta.dirname, "../../..")

const PLANTED = "packages/front/src/planted.ts"
const ADAPTER = "packages/front/src/tsapi.ts"
/** The deleted bridge's name, spelled from parts so that the repository holds no mention of it. */
const BRIDGE = ["raw", "Checker"].join("")

interface Violation {
  readonly rule: string
  readonly source: string
  /** The planted file; `PLANTED` unless the rule is about another place. */
  readonly file?: string
}
const planted = (rule: string, source: string, file?: string): Violation => ({ rule, source, ...(file === undefined ? {} : { file }) })

/** One planted source per way past each rule: each MUST trip its own rule. Keyed by the rule's name in the script. */
const VIOLATIONS: ReadonlyArray<Violation> = [
  // ts-import: every syntax that names the package
  planted("ts-import", 'import { API } from "typescript/unstable/sync"\nexport const api = API\n'),
  planted("ts-import", 'export type Checker = import("typescript/unstable/sync").Checker\n'),
  planted("ts-import", 'export type Whole = typeof import("typescript")\n'),
  planted("ts-import", 'export const load = async () => await import("typescript")\n'),
  planted("ts-import", 'import { createRequire } from "node:module"\nexport const ts = createRequire(import.meta.url)("typescript")\nexport const again = require("typescript")\n'),
  planted("ts-import", 'import ts = require("typescript/unstable/sync")\nexport { ts }\n'),
  planted("ts-import", 'import "typescript"\n'),
  planted("ts-import", "export const load = () => import(`typescript`)\n"),
  planted("ts-import", 'export * from "typescript/unstable/ast"\n'),
  planted("ts-import", 'export { API } from "typescript/unstable/sync"\n'),
  planted("ts-import", '/// <reference types="typescript" />\nexport {}\n'),
  // dynamic-import: a specifier assembled at the call
  planted("dynamic-import", 'export const load = () => import("type" + "script")\n'),
  planted("dynamic-import", "export const load = (name: string) => import(`${name}`)\n"),
  planted("dynamic-import", 'export const load = () => require("type" + "script")\n'),
  planted("ts-import", 'import { createRequire } from "node:module"\nexport const load = () => createRequire(import.meta.url).resolve("typescript")\n'),
  planted("ts-import", 'export const name = "typescript/unstable/sync"\n'),
  planted("ts-import", 'export const name = "@typescript/native-preview"\n'),
  planted("dynamic-import", "export const load = (url: string) => import(url)\n"),
  planted("dynamic-import", 'export const load = () => import(["type", "script"].join(""))\n'),
  planted("dynamic-import", "export const load = (name: string) => require(name)\n"),
  planted("dynamic-import", "export const load = (name: string) => import(buildSpecifier(name))\n"),
  planted("dynamic-import", "export const load = (file: string) => import(pathToFileURL(file).href + suffix)\n"),
  planted("dynamic-code", 'import { createRequire } from "node:module"\nexport const r = createRequire(import.meta.url)\n'),
  planted("dynamic-code", 'export const r = new Function("return process.mainModule")()\n'),
  planted("dynamic-code", 'export const r = Function("return require")()\n'),
  planted("dynamic-code", "export const r = process.binding(\"natives\")\n"),
  planted("dynamic-code", "export const r = import.meta.resolve\n"),
  // checker: a member, a call, a bracket, a destructure
  planted("checker", "export const read = (ctx: { checker: unknown }) => ctx.checker\n"),
  planted("checker", "export const read = (checker: { getTypeAtLocation(n: number): number }) => checker.getTypeAtLocation(1)\n"),
  planted("checker", 'export const read = (project: Record<string, unknown>) => project["checker"]\n'),
  planted("checker", "export const read = (project: { checker: unknown }) => { const { checker: c } = project; return c }\n"),
  planted("checker", "export const read = (project: { checker: unknown }) => { const { program, checker } = project as never; return [program, checker] }\n"),
  planted("checker", "export const read = ({ checker }: { checker: unknown }) => checker\n"),
  planted("checker", "export const read = (project: unknown) => (project as never as { checker: unknown })?.checker\n"),
  // api-view: a cast view of a handle or of an API object
  planted("api-view", "export const read = (type: unknown) => (type as unknown as { intrinsicName?: string }).intrinsicName\n"),
  planted("api-view", "export const read = (ref: unknown) => (ref as any).flags\n"),
  planted("api-view", "export const read = (ref: unknown) => (<any>ref).flags\n"),
  planted("api-view", "export const read = (ref: unknown) => (ref as any as { flags: number }).flags\n"),
  planted("api-view", "export const read = (ref: unknown) => (ref as unknown as Record<string, number>)[\"flags\"]\n"),
  planted("api-view", "export const read = (ref: unknown) => (ref as unknown as Readonly<Record<string, number>>).flags\n"),
  planted("api-view", "export const read = (ref: unknown) => (ref as unknown as { [key: string]: number }).flags\n"),
  planted("api-view", "export const read = (ref: unknown) => (ref as unknown as { readonly [key: string]: number }).flags\n"),
  planted("flag-enum", "export const read = () => SymbolFlags.Alias\n"),
  planted("flag-enum", "export const read = () => NodeFlags.Const\n"),
  planted("flag-enum", "export const read = () => SignatureFlags.HasRestParameter\n"),
  planted("flag-mask", "export const read = (list: { flags: number }) => (list.flags & 2) !== 0\n"),
  planted("flag-mask", "export const read = () => 1 << 5\n"),
  planted("bridge", `export const read = (adapter: unknown) => ${BRIDGE}(adapter)\n`),
  // augmentation: a module augmentation re-exporting a raw type, and a global one
  planted("augmentation", 'declare module "../tsapi.ts" {\n  export type Checker = unknown\n}\nexport {}\n'),
  planted("augmentation", 'declare module "typescript/unstable/sync" {\n  interface Checker { extra: 1 }\n}\nexport {}\n'),
  planted("augmentation", "declare global {\n  interface Checker { extra: 1 }\n}\nexport {}\n"),
  planted("augmentation", "declare namespace ts { type Checker = unknown }\n"),
  // test-seam: the seam's name, in a file anywhere under packages/** that is not a test
  planted("test-seam", 'import { probeNativeReads } from "./tsapi.ts"\nprobeNativeReads(undefined)\n'),
  planted("test-seam", 'import { startCheckersWith } from "./tsapi.ts"\nstartCheckersWith(undefined)\n'),
  // computed-seam: the seam reached without writing its name
  planted("computed-seam", 'export const reach = (t: Record<string, unknown>) => t["probe" + "NativeReads"]\n'),
  planted("computed-seam", "export const reach = (t: Record<string, unknown>) => t[`probe${\"Native\"}Reads`]\n"),
  planted("computed-seam", 'export const reach = (t: Record<string, unknown>, tail: string) => t[tail + "NativeReads"]\n'),
  planted("computed-seam", 'export const reach = (t: Record<string, unknown>) => t[["probe", "NativeReads"].join("")]\n'),
  planted("computed-seam", 'export const reach = (t: object) => Reflect.get(t, "probe" + "NativeReads")\n'),
  planted("computed-seam", 'export const reach = (t: object) => Object.getOwnPropertyDescriptor(t, "probe" + "NativeReads")\n'),
  // tsapi-namespace: the object that carries the seam
  planted("tsapi-namespace", 'import * as adapter from "./tsapi.ts"\nexport const keys = Object.keys(adapter)\n'),
  planted("tsapi-namespace", 'export * from "./tsapi.ts"\n'),
  planted("tsapi-namespace", 'export * as adapter from "../tsapi.ts"\n'),
  planted("tsapi-namespace", 'import adapter = require("./tsapi.ts")\nexport { adapter }\n'),
  planted("tsapi-namespace", 'export const load = () => import("./tsapi.ts")\n'),
  // brand-closed: the adapter file's three refs
  planted("brand-closed", 'declare const typeBrand: unique symbol\nexport type TypeRef = { readonly [typeBrand]?: "TypeRef" }\n', ADAPTER),
  planted("brand-closed", 'declare const symbolBrand: unique symbol\nexport type SymbolRef = { readonly [symbolBrand]?: "SymbolRef" }\n', ADAPTER),
  planted("brand-closed", 'declare const signatureBrand: unique symbol\nexport type SignatureRef = { readonly [signatureBrand]?: "SignatureRef" }\n', ADAPTER),
  planted("brand-closed", "export type SymbolRef = {}\n", ADAPTER),
  planted("brand-closed", "export type TypeRef = object\n", ADAPTER),
  planted("brand-closed", 'declare const typeBrand: unique symbol\nexport type SignatureRef = { readonly [typeBrand]: "SignatureRef" }\n', ADAPTER),
  planted("brand-closed", "export interface SymbolRef { readonly name: string }\n", ADAPTER),
  // the repository-wide corpus rule
  planted("corpus-specific function name", "export const read = () => evaluate\n"),
  // FRONT_RULES
  planted("positional child access", "export const read = (n: { children: unknown[] }) => n.children[0]\n"),
  planted("positional kids helper", "export const read = (n: unknown) => kids(n)\n"),
  planted("string syntax-kind comparison", 'export const read = (n: { kind: string }) => n.kind === "Identifier"\n'),
  planted("identifier text comparison", 'export const read = (n: { text: string }) => n.text === "x"\n'),
]

/** The rules in `names` that no planted case is keyed by, and the table entries (one regular expression each) that no planted case of their rule matches. */
function uncovered(names: readonly string[], tables: Readonly<Record<string, RuleTable>>): string[] {
  const keyed = new Set(VIOLATIONS.map(({ rule }) => rule))
  const missing = names.filter((name) => !keyed.has(name)).map((name) => `${name}: no planted case`)
  for (const [table, entries] of Object.entries(tables)) {
    for (const [rule, expression] of entries) {
      const matched = VIOLATIONS.some((violation) => {
        if (violation.rule !== rule) return false
        expression.lastIndex = 0
        const hit = expression.test(violation.source)
        expression.lastIndex = 0
        return hit
      })
      if (keyed.has(rule) && !matched) missing.push(`${rule}: no planted case matches the ${table} expression ${String(expression)}`)
    }
  }
  return missing
}

describe("front hygiene: the rule tables and the self-test", () => {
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

  it("only `believe` lets a constant of a module be because of the type of a value at its use (T-P6-560)", () => {
    // The others ask a type for something else. One that is added here says why no lie of a type can matter to it.
    const elsewhere = {
      showsAFunction: "one that shows a function only refuses more",
      declaredType: "what `believe` has judged",
      isPlain: "the same type as the declared one",
      takesPrimitives: "of a constant used as it is declared",
      readingCall: "the library's own signature",
      inertCall: "the library's own signature",
      namesStranger: "of a reach that the second run refuses as a whole",
      givesProtocol: "of a reach that the second run refuses as a whole",
      hasExpandoProperties: "assignments the checker has seen",
    }
    const asks = new Set<string>()
    let inside = ""
    for (const line of readFileSync(path.join(repositoryRoot, "packages/front/src/lower/module-init.ts"), "utf8").split("\n")) {
      inside = /^ {2}(?:private )?(\w+)\(.*\{$/.exec(line)?.[1] ?? inside
      if (line.includes("adapter.typesAt(")) asks.add(inside)
    }
    expect([...asks].sort()).toEqual(["believe", ...Object.keys(elsewhere)].sort())
  })

  it("every rule the script exports has a planted case, and every expression of every rule is matched by one (the list is the script's own)", () => {
    expect(uncovered(loadedGate.ruleNames(), loadedGate.RULE_TABLES)).toEqual([])
  })

  it("the script exports the tables the gate runs, with the rules this suite plants", () => {
    expect(Object.keys(loadedGate.RULE_TABLES).sort()).toEqual(["ADAPTER_RULES", "CHECKER_RULES", "CORPUS_RULES", "FRONT_RULES", "PACKAGE_RULES", "TEST_SEAM_RULES"])
    expect(loadedGate.ruleNames()).toEqual(expect.arrayContaining(["ts-import", "dynamic-import", "checker", "api-view", "flag-enum", "flag-mask", "bridge", "augmentation", "brand-closed", "test-seam", "computed-seam", "tsapi-namespace", "dynamic-code"]))
  })

  it("a rule added to the script with no planted case fails the coverage check by name (scratch copy, nothing committed)", async () => {
    const root = rootWith({})
    const scratch = path.join(root, "scratch-gate.mjs")
    const source = readFileSync(path.join(repositoryRoot, "scripts/check-front-hygiene.mjs"), "utf8")
    const marker = "export const TEST_SEAM_RULES = ["
    expect(source).toContain(marker)
    writeFileSync(scratch, source.replace(marker, `${marker}\n  ["scratch-rule", /scratch-only/g, ADAPTER_FILE],`))
    const scratchGate = (await import(pathToFileURL(scratch).href)) as Gate
    expect(scratchGate.ruleNames()).toContain("scratch-rule")
    expect(uncovered(scratchGate.ruleNames(), scratchGate.RULE_TABLES)).toEqual(["scratch-rule: no planted case"])
    expect(uncovered(loadedGate.ruleNames(), loadedGate.RULE_TABLES)).toEqual([])
  })

  const adapterRules = new Set(loadedGate.RULE_TABLES.ADAPTER_RULES!.map(([rule]) => rule))
  const seamRules = new Set(loadedGate.RULE_TABLES.TEST_SEAM_RULES!.map(([rule]) => rule))
  const frontRules = new Set([...loadedGate.RULE_TABLES.FRONT_RULES!, ...loadedGate.RULE_TABLES.PACKAGE_RULES!, ...loadedGate.RULE_TABLES.CHECKER_RULES!].map(([rule]) => rule))

  for (const { rule, source, file } of VIOLATIONS) {
    const where = file ?? PLANTED
    it(`rule ${rule} fires on a planted violation and only on it: ${source.split("\n")[0]!.slice(0, 90)}`, () => {
      const failures = hygiene(rootWith({ [where]: source }))
      expect(failures.length).toBeGreaterThan(0)
      expect(failures.every((failure) => failure.startsWith(`${where}:`))).toBe(true)
      expect(failures.some((failure) => failure.includes(`: ${rule}: `))).toBe(true)
    })

    if (frontRules.has(rule)) {
      it(`no file is exempt from ${rule}: it fires in the former ratchet file lower/context.ts too`, () => {
        const root = rootWith({ "packages/front/src/lower/context.ts": source })
        expect(hygiene(root).some((failure) => failure.includes(`: ${rule}: `))).toBe(true)
      })
    }

    if (frontRules.has(rule) && !adapterRules.has(rule) && rule !== "corpus-specific function name") {
      for (const lookAlike of ["tsapi2.ts", "tsapi-extra.ts", "tsapiHelper.ts", "tsapi.tsx", "tsapi.d.ts", "lower/tsapi.ts", "Tsapi.ts"]) {
        it(`the look-alike ${lookAlike} is not the adapter: ${rule} fires there (${source.split("\n")[0]!.slice(0, 40)})`, () => {
          const file = `packages/front/src/${lookAlike}`
          const failures = hygiene(rootWith({ [file]: source }))
          expect(failures.some((failure) => failure.startsWith(`${file}:`) && failure.includes(`: ${rule}: `))).toBe(true)
        })
      }
    }

    if (seamRules.has(rule) && rule !== "computed-seam") {
      // test-seam and tsapi-namespace apply to every non-test path under packages/**, src/ or not
      for (const outside of ["packages/front/scripts/planted.ts", "packages/cli/bin/planted.ts", "packages/tsir/lib/planted.ts", "packages/translate/planted.ts", "packages/front/testing/planted.ts", "packages/front/tests/planted.ts", "packages/front/test-support/planted.ts", "packages/cli/src/commands/planted.ts"]) {
        it(`${rule} fires outside src/ too: ${outside}`, () => {
          const failures = hygiene(rootWith({ [outside]: source }))
          expect(failures.some((failure) => failure.startsWith(`${outside}:`) && failure.includes(`: ${rule}: `))).toBe(true)
        })
      }
      for (const exempt of ["packages/front/test/planted.test.ts", "packages/cli/test/planted.test.ts", "packages/tsir/test/nested/planted.ts"]) {
        it(`${rule} does not fire in a test directory: ${exempt}`, () => {
          expect(hygiene(rootWith({ [exempt]: source })).filter((failure) => failure.includes(`: ${rule}: `))).toEqual([])
        })
      }
    }
  }

  it("ts-import covers every non-test source under packages/**: a barrel or helper in another package cannot re-export the compiler API", () => {
    const source = 'export { API } from "typescript/unstable/sync"\n'
    for (const file of ["packages/util/src/barrel.ts", "packages/cli/src/x.mjs", "packages/front/lib/x.ts", "packages/front/scripts/x.mts", "packages/front/bin/x.js", "packages/front/src/tsapi2.ts"]) {
      expect(hygiene(rootWith({ [file]: source })).some((failure) => failure.startsWith(`${file}:`) && failure.includes(": ts-import: "))).toBe(true)
    }
    for (const file of ["packages/front/src/tsapi.ts", "packages/front/src/tsapi/inner.ts", "packages/front/test/x.test.ts", "packages/util/test/x.ts"]) {
      expect(hygiene(rootWith({ [file]: source }))).toEqual([])
    }
  })

  it("the adapter file and the tsapi/ directory are the only files the adapter rules skip", () => {
    const root = rootWith({
      "packages/front/src/tsapi.ts": 'import { API } from "typescript/unstable/sync"\nexport const read = () => SymbolFlags.Alias | (1 << 5)\nexport const c = (ctx: { checker: unknown }) => ctx.checker\nexport const v = (x: unknown) => (x as any).flags\ndeclare module "typescript" {}\n',
      "packages/front/src/tsapi/more.ts": 'import { API } from "typescript/unstable/sync"\nexport const x = API\nexport const y = (p: { checker: unknown }) => { const { checker } = p; return checker }\n',
      "packages/front/src/tsapi/deeper/still.ts": 'export type C = import("typescript").Checker\n',
    })
    expect(hygiene(root)).toEqual([])
  })

  it("a legitimate use outside the adapter is not flagged by the widened rules (no new false positive)", () => {
    const root = rootWith({
      [PLANTED]: [
        'import type { Node } from "./tsapi.ts"',
        'import { certain } from "./tsapi.ts"',
        "export const labels = (names: readonly string[]) => [`${names.length}`, names.join(',')]",
        "export const stub = (o: { fromHere: number }) => o.fromHere",
        "export const cast = (x: unknown) => (x as unknown as { statements?: readonly Node[] }).statements",
        "export const other = (v: string) => v as string",
        "// a comment may say \"as any other operand\" and mention declare module \"node:fs\"",
        'declare module "node:fs" { export function readdirSync(path: string): string[] }',
        "export const lazy = async (file: string) => (await import(pathToFileURL(file).href)) as { areaEntries?: unknown }",
        "export const idx = (table: Record<string, number>, key: string) => [table[key], table[`${key}`], table[key + 'x']]",
        "export const array = (a: string) => [`${a}`]",
        "export { certain }",
        "",
      ].join("\n"),
    })
    expect(hygiene(root).filter((failure) => !failure.includes(": computed-seam: "))).toEqual([])
  })

  it("brand-closed: the adapter's closed brand shape passes and the repository's own brands pass", () => {
    const closed = [
      "declare const typeBrand: unique symbol",
      "declare const symbolBrand: unique symbol",
      "declare const signatureBrand: unique symbol",
      'export type TypeRef = { readonly [typeBrand]: "TypeRef" }',
      'export type SymbolRef = { readonly [symbolBrand]: "SymbolRef" }',
      'export type SignatureRef = { readonly [signatureBrand]: "SignatureRef" }',
      "",
    ].join("\n")
    expect(hygiene(rootWith({ [ADAPTER]: closed }))).toEqual([])
  })

  it("brand-closed applies to the adapter file alone: the same text in another file is no concern of the rule", () => {
    expect(hygiene(rootWith({ [PLANTED]: 'declare const typeBrand: unique symbol\nexport type TypeRef = { readonly [typeBrand]?: "TypeRef" }\n' })).filter((failure) => failure.includes("brand-closed"))).toEqual([])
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

    it("a look-alike of the defining file is not the definer: tsapi2.ts defining or using the seam fails", () => {
      const failures = hygiene(rootWith({ "packages/front/src/tsapi2.ts": "export function probeNativeReads(): void {}\n" }))
      expect(failures.some((failure) => failure.includes(": test-seam: "))).toBe(true)
    })

    it("a look-alike identifier does not fire (the rule matches the whole word)", () => {
      expect(hygiene(rootWith({ [PLANTED]: "export const probeNativeReadsAll = 1\n" }))).toEqual([])
    })

    it("a re-export from a lower file fires too", () => {
      // Not only a call: a bare re-export of the seam is a use.
      const root = rootWith({ "packages/front/src/lower/expr.ts": 'export { probeNativeReads } from "../tsapi.ts"\n' })
      expect(hygiene(root).some((failure) => failure.includes(": test-seam: "))).toBe(true)
    })

    it("the template-literal key naming the seam is a use of its name", () => {
      expect(hygiene(rootWith({ [PLANTED]: "export const reach = (t: Record<string, unknown>) => t[`probeNativeReads`]\n" })).some((failure) => failure.includes(": test-seam: "))).toBe(true)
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
      programConfig({
        // The planted file loads the declarations of the `typescript` package, which have errors of their own.
        compilerOptions: { strict: true, noEmit: true, allowImportingTsExtensions: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", skipLibCheck: true, types: [] },
        // The adapter uses modules of Node, and the workspace has declarations of its own for them.
        files: ["planted.ts", path.join(repositoryRoot, "packages/front/test/support/node-stubs.d.ts")],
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

  for (const name of ["API", "TypeFlags", "SymbolFlags", "ObjectFlags", "ElementFlags", "SignatureKind", "NodeFlags", BRIDGE]) {
    it(`a planted \`import { ${name} }\` does not compile`, () => {
      const errors = compileErrors(`import { ${name} } from "<tsapi>"\nexport const planted = ${name}\n`)
      expect(errors.some((message) => message.includes(name) && /TS2305|TS2459|TS2724/.test(message)), errors.join("\n")).toBe(true)
    })
  }

  it("withApi hands out a session that only opens a project: no raw API, snapshot, project or checker is reachable from it", () => {
    const errors = compileErrors(
      'import { withApi } from "<tsapi>"\nexport const a = withApi("/", (session) => session.updateSnapshot({ openProjects: [] }))\nexport const b = withApi("/", (session) => session.openProject("t")?.checker)\nexport const c = withApi("/", (session) => session.getProject)\n',
    )
    expect(errors.length, errors.join("\n")).toBe(3)
    expect(errors.every((message) => /does not exist on type/.test(message))).toBe(true)
  })

  it("the opened project is a program, an adapter and root file names", () => {
    expect(compileErrors('import { withApi } from "<tsapi>"\nexport const ok = withApi("/", (session) => { const opened = session.openProject("t"); return opened === undefined ? [] : [opened.program, opened.adapter, opened.rootFiles] })\n')).toEqual([])
  })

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
  /** What a careless caller writes to make a ref out of nothing: `{}`, an `object`, an empty-interface value. A weak (all-optional) type accepts every one of these; only a REQUIRED brand rejects them. */
  const empties = `
declare const anObject: object
declare const anEmpty: {}
export const symbolFromEmpty: SymbolRef = {}
export const typeFromEmpty: TypeRef = {}
export const signatureFromEmpty: SignatureRef = {}
export const symbolFromObject: SymbolRef = anObject
export const typeFromObject: TypeRef = anObject
export const signatureFromEmptyValue: SignatureRef = anEmpty
`
  /** A handle-shaped object: the weak-type check rejects these even for an optional brand (no property in common), so they cannot tell the two apart. */
  const shaped = `
export const symbolFromSymbolShape: SymbolRef = { name: "x", flags: 0, declarations: [] }
export const typeFromTypeShape: TypeRef = { id: 1, flags: 0 }
export const signatureFromSignatureShape: SignatureRef = { parameters: [], returnType: undefined }
export const symbolFromArray: SymbolRef = []
`
  const closedImport = 'import type { SymbolRef, TypeRef, SignatureRef } from "<tsapi>"'
  const optionalBrands = [
    "declare const typeBrand: unique symbol",
    "declare const symbolBrand: unique symbol",
    "declare const signatureBrand: unique symbol",
    'type TypeRef = { readonly [typeBrand]?: "TypeRef" }',
    'type SymbolRef = { readonly [symbolBrand]?: "SymbolRef" }',
    'type SignatureRef = { readonly [signatureBrand]?: "SignatureRef" }',
  ].join("\n")

  it("the three brands are closed: `{}`, an `object`, an empty value and handle-shaped objects are not refs", () => {
    const errors = compileErrors(`${closedImport}${empties}${shaped}`)
    expect(errors, errors.join("\n")).toHaveLength(10)
    expect(errors.every((message) => /not assignable|is missing in type|does not exist in type/.test(message)), errors.join("\n")).toBe(true)
  })

  it("the control: the same empties COMPILE against optional brands (the case tells a closed brand from an optional one); handle-shaped objects do not, even then", () => {
    expect(compileErrors(`${optionalBrands}${empties}`)).toEqual([])
    const shapedErrors = compileErrors(`${optionalBrands}${shaped}`)
    expect(shapedErrors.length, shapedErrors.join("\n")).toBeGreaterThan(0)
    expect(shapedErrors.every((message) => /no properties in common|does not exist in type/.test(message))).toBe(true)
  })
})
