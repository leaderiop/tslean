import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { execFileSync } from "node:child_process"

import { SCHEMA_VERSION } from "@ts-lean/tsir"
import type { TsirProgram } from "@ts-lean/tsir"
import { builtinRef, builtinRow } from "@ts-lean/tsir/builtins"
import { SyntaxKind } from "../src/tsapi.ts"
import type { Node, SourceFile } from "../src/tsapi.ts"
import { captureRefusal, scanCaptureMutations } from "../src/ownership/captures.ts"
import {
  REALM_ASSUMPTIONS,
  accessorRefusal,
  attachRealmAssumptions,
  realmOperationRefusal,
  realmAssumptions,
} from "../src/ownership/realm.ts"
import { withProject } from "../src/project.ts"
import { extractProgram } from "../src/extract.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const TSCONFIG = programConfig({
  compilerOptions: {
    target: "esnext",
    strict: true,
    module: "esnext",
    moduleResolution: "bundler",
    noEmit: true,
  },
  include: ["./**/*.ts"],
})

function makeProject(source: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-captures-"))
  tempDirs.push(dir)
  writeFileSync(join(dir, "index.ts"), source)
  writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
  return dir
}

/** The arrow function node inside a one-liner temp project. */
function findArrow(sf: SourceFile): Node {
  let found: Node | undefined
  const visit = (node: Node): void => {
    if (found !== undefined) return
    if (node.kind === SyntaxKind.ArrowFunction) found = node
    node.forEachChild(visit)
  }
  sf.forEachChild(visit)
  if (found === undefined) throw new Error("no arrow function in fixture")
  return found
}

describe("scanCaptureMutations", () => {
  it("finds a plain assignment to a captured local", () => {
    const dir = makeProject("const n = 0\nconst f = (): void => {\n  n = 1\n}\n")
    withProject({ repoRoot: dir, tsconfig: "tsconfig.json" }, ({ sourceFiles }) => {
      const sf = sourceFiles.find((file) => file.fileName.endsWith("index.ts"))!
      const mutations = scanCaptureMutations(findArrow(sf), new Set(["n"]))
      expect(mutations).toEqual([{ name: "n", kind: "assign" }])
    })
  })

  it("finds compound assignment and increments", () => {
    const dir = makeProject("let n = 0\nconst f = (): void => {\n  n += 1\n  n++\n}\n")
    withProject({ repoRoot: dir, tsconfig: "tsconfig.json" }, ({ sourceFiles }) => {
      const sf = sourceFiles.find((file) => file.fileName.endsWith("index.ts"))!
      const mutations = scanCaptureMutations(findArrow(sf), new Set(["n"]))
      expect(mutations).toContainEqual({ name: "n", kind: "compound" })
      expect(mutations).toContainEqual({ name: "n", kind: "update" })
    })
  })

  it("ignores reads and local-parameter shadowing", () => {
    const dir = makeProject("const n = 0\nconst f = (n: number): number => {\n  const m = n + 1\n  return m\n}\n")
    withProject({ repoRoot: dir, tsconfig: "tsconfig.json" }, ({ sourceFiles }) => {
      const sf = sourceFiles.find((file) => file.fileName.endsWith("index.ts"))!
      expect(scanCaptureMutations(findArrow(sf), new Set(["n"]))).toEqual([])
    })
  })

  it("ignores mutations of non-captured names", () => {
    const dir = makeProject("const f = (): void => {\n  let other = 0\n  other = 1\n}\n")
    withProject({ repoRoot: dir, tsconfig: "tsconfig.json" }, ({ sourceFiles }) => {
      const sf = sourceFiles.find((file) => file.fileName.endsWith("index.ts"))!
      expect(scanCaptureMutations(findArrow(sf), new Set(["n"]))).toEqual([])
    })
  })

  it("formats the TSL-E302 refusal", () => {
    expect(captureRefusal("n")).toContain("TSL-E302")
    expect(captureRefusal("n")).toContain("n")
  })
})

describe("realm assumptions", () => {
  const SPAN = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }

  it("states the ten assumptions verbatim (spec 007 §10; the sixth is H-12 option b, T-P3-11; the seventh H-17, T-P6-52; the eighth H-17, T-P6-54; the ninth T-P6-322; the tenth T-P6-514)", () => {
    expect(REALM_ASSUMPTIONS).toEqual([
      "builtins unmodified, and no native code that is loaded into the process, whichever way it got in, changes them or a value of the program",
      "no Proxies",
      "no accessors/`valueOf` on data types",
      "no cross-`await` shared mutable state",
      "bounded recursion depth (no `RangeError` stack overflow)",
      "declared properties are own, enumerable data properties",
      "a value typed `Date`, `Map`, `ReadonlyMap`, `Set` or `ReadonlySet` was made by the `Date`, `Map` or `Set` of this realm itself, not by a class that extends it and not by hand: its prototype is the one of that constructor, and it has no own member with the name of a built-in one, or with a well-known symbol as its key (`Symbol.iterator`, `Symbol.toPrimitive`, `Symbol.isConcatSpreadable` and the others); an `Effect` from code that is not verified is as the library `effect` made it, with no member of its own in place of one that the library gives it, such as its iterator or its `value`",
      "every local-time operation of a run reads one host time-zone offset function, which does not change during the run (e.g. `process.env.TZ` is not reassigned; Node 26 breaks this by itself where a zone changes its offset twice within 19 days: its answer in between can depend on the dates read before), and LocalTime and UTC are computed from it as ECMA-262 §21.4.1.25-26 specify",
      "no text, list, `Map`, `Set` or `bigint` grows past the greatest size the JavaScript engine allows (no `RangeError` such as `Invalid string length`; a text has at most 536870888 UTF-16 code units in Node)",
      "the program runs in Node: its global object has the names that Node gives it, and none that only a browser has (e.g. `top` or `document.defaultView`)",
    ])
  })

  it("the spec states the same ten, byte for byte", () => {
    const spec = readFileSync(new URL("../../../spec/components/007-ownership-tier1.md", import.meta.url), "utf8")
    const quoted = /Every verification report states the following realm assumptions verbatim:\n\n((?:> .*\n)+)/.exec(spec)?.[1]
    expect(quoted).toBeDefined()
    const text = (quoted ?? "").split("\n").map((l) => l.replace(/^> ?/, "")).join(" ").replace(/\s+/g, " ").trim()
    expect(text).toBe(`${REALM_ASSUMPTIONS.join("; ")}.`)
  })

  it("builds k:realm assumptions with stable ids", () => {
    const assumptions = realmAssumptions(SPAN)
    expect(assumptions.map((a) => a.id)).toEqual([
      "a:realm.1",
      "a:realm.2",
      "a:realm.3",
      "a:realm.4",
      "a:realm.5",
      "a:realm.6",
      "a:realm.7",
      "a:realm.8",
      "a:realm.9",
      "a:realm.10",
    ])
    for (const a of assumptions) {
      expect(a.k).toBe("realm")
      expect(a.span).toEqual(SPAN)
    }
  })

  it("attaches the realm assumptions to every module of a program", () => {
    const program = {
      schemaVersion: SCHEMA_VERSION,
      project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
      dependencies: {},
      modules: [
        { path: "a.ts", types: [], functions: [], constants: [], externals: [], assumptions: [] },
        { path: "b.ts", types: [], functions: [], constants: [], externals: [], assumptions: [] },
      ],
      diagnostics: [],
      contentHash: "test",
    } as unknown as TsirProgram
    attachRealmAssumptions(program, SPAN)
    for (const mod of program.modules) {
      expect(mod.assumptions).toHaveLength(10)
      for (const a of mod.assumptions) expect(a.k).toBe("realm")
    }
    // Idempotent: attaching twice does not duplicate.
    attachRealmAssumptions(program, SPAN)
    expect(program.modules[0]?.assumptions).toHaveLength(10)
  })

  // One case per `realm: "refused"` catalogue row (T-BLT-05); `builtins-lib.test.ts` pins that these twelve are exactly the rows.
  const REFUSED: readonly (readonly [string, string])[] = [
    ["lib:es/ProxyConstructor#constructor", "new Proxy"],
    ["lib:es/ProxyConstructor#revocable", "Proxy.revocable"],
    ["lib:es/Reflect#get", "Reflect.get"],
    ["lib:es/Reflect#set", "Reflect.set"],
    ["lib:es/Reflect#has", "Reflect.has"],
    ["lib:es/Reflect#ownKeys", "Reflect.ownKeys"],
    ["lib:es/Reflect#defineProperty", "Reflect.defineProperty"],
    ["lib:es/Reflect#setPrototypeOf", "Reflect.setPrototypeOf"],
    ["lib:es/Reflect#deleteProperty", "Reflect.deleteProperty"],
    ["lib:es/ObjectConstructor#defineProperty", "Object.defineProperty"],
    ["lib:es/ObjectConstructor#defineProperties", "Object.defineProperties"],
    ["lib:es/ObjectConstructor#setPrototypeOf", "Object.setPrototypeOf"],
  ]
  for (const [id, spelled] of REFUSED) {
    it(`realmOperationRefusal spells ${spelled} from the ref, TSL-E310 (ADR-EL-005)`, () => {
      const ref = builtinRef(id)
      expect(ref).toBeDefined()
      expect(builtinRow(ref!).facts.realm).toBe("refused")
      const message = realmOperationRefusal(ref!)
      expect(message).toContain("TSL-E310")
      expect(message).toContain(`\`${spelled}\``)
    })
  }

  it("a row that is not realm-refused carries no realm fact", () => {
    expect(builtinRow(builtinRef("lib:es/Math#floor")!).facts.realm).toBeNull()
    expect(builtinRow(builtinRef("lib:es/ObjectConstructor#keys")!).facts.realm).toBeNull()
  })

  it("refuses accessor and valueOf members on user data types", () => {
    const refusal = accessorRefusal("Config", "timeout")
    expect(refusal).toContain("TSL-E310")
    expect(refusal).toContain("Config.timeout")
  })
})

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const REALM_TSCONFIG = "packages/front/test/fixtures/ownership-realm/tsconfig.json"

describe("realm refusals at the extraction interface (TSL-E310, T-BUG-05/T-P3-12)", () => {
  it("refuses Reflect.get/set/has/ownKeys, Object.defineProperty/setPrototypeOf and new Proxy with TSL-E310", async () => {
    const { program } = await extractProgram(REALM_TSCONFIG, { repoRoot: repositoryRoot() })
    for (const name of ["reflectGet", "reflectSet", "reflectHasExact", "reflectOwnKeys", "defineProp", "setProto", "makeProxy"]) {
      const extracted = program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
      expect(extracted, `${name} must not extract`).toBeUndefined()
    }
    const codes = program.diagnostics.filter((d) => d.span.file === "packages/front/test/fixtures/ownership-realm/input.ts").map((d) => d.code)
    expect(codes.filter((c) => c === "TSL-E310").length).toBeGreaterThanOrEqual(7)
  })

  it("refuses a getter interface and a valueOf interface, and every function that mentions them, with TSL-E310", async () => {
    const { program } = await extractProgram(REALM_TSCONFIG, { repoRoot: repositoryRoot() })
    for (const name of ["getB", "useValueOf"]) {
      const extracted = program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
      expect(extracted, `${name} must not extract`).toBeUndefined()
      const diagnostic = program.diagnostics.find((d) => d.code === "TSL-E310" && d.span.file === "packages/front/test/fixtures/ownership-realm/input.ts")
      expect(diagnostic, `${name} must be refused with TSL-E310`).toBeDefined()
    }
  })

  it("does not refuse a user object shadowing the name Reflect with TSL-E310 (ADR-EL-005: origin, never text)", async () => {
    const { outcomes } = await extractProgram(REALM_TSCONFIG, { repoRoot: repositoryRoot() })
    // User code, not the real Reflect: no realm refusal. It is refused by R-External instead (T-P3-10,
    // TSL-E309): `has` is read out of a local record's field, a function value whose body the pass does not
    // follow, and it is handed the parameter `o`, a record it could write.
    expect(outcomes.find((o) => o.decl.endsWith("#shadowReflectHas"))).toMatchObject({ status: "refused", codes: ["TSL-E309"] })
  })

  it("does not refuse a lib type's own getter used as a field type (Map.prototype.size)", async () => {
    const { program } = await extractProgram(REALM_TSCONFIG, { repoRoot: repositoryRoot() })
    const extracted = program.modules.flatMap((m) => m.functions).find((f) => f.name === "mapSize")
    expect(extracted, "mapSize must extract: Map is a modelled built-in").toBeDefined()
  })
})
