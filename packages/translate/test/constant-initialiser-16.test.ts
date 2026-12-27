import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { decodeTsirModule, decodeTsirProgram, encodeTsirProgram, withContentHash } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-OUT-16 (C10.13, D-05, D-11, CCR-EL-230): a `function` DECLARATION is hoisted, so a module constant above it may call
 * it (`export const X = later(1); export function later(n) { return n + 1 }` loads in JavaScript and has a value). The
 * front end writes `TsirFunction.hoisted` (`tsir/0.5`) for a declaration, and only for one; the translator's declared-after
 * rule (T-OUT-15, T-OUT-18) skips a target that is hoisted and nothing else. What stays refused, each a `ReferenceError`
 * when the module loads (proved here against a fresh Node):
 *  - an arrow or function-expression `const` declared below the constant (called, or only read);
 *  - a constant declared below it, reached through a hoisted function;
 *  - an arrow `const` or a constant that a hoisted function reaches, however deep, when it is declared below the constant;
 *  - everything T-OUT-15 refuses whatever the order (recursion, a throw).
 * A document of `tsir/0.4` or older states no `hoisted`: a function in it is not hoisted, the constant stays refused.
 * The accepted ones are checked against real Lean, value for value. */

const DIR = "packages/translate/test/fixtures/constant-initialiser-16"
const REL = (dir: string): string => `${DIR}/${dir}/input.ts`

async function extracted(dir: string, file = "input.ts"): Promise<TsirModule> {
  const { program } = await recorded(`${DIR}/${dir}/tsconfig.json`)
  return program.modules.find((m) => m.path === `${DIR}/${dir}/${file}`) as TsirModule
}

interface Outcome {
  readonly status: string
  readonly code?: string
  readonly detail?: string
  readonly because?: string
}
const idOf = (dir: string, name: string, file = "input.ts"): string => `v:${DIR}/${dir}/${file}#${name}`
const outcomeOf = (mod: TsirModule, dir: string, name: string, file = "input.ts"): Outcome => translate([mod]).declarations.get(idOf(dir, name, file)) as unknown as Outcome

/** What JavaScript does when the fixture is loaded: a fresh Node, so a load that throws is observed as the process does. */
async function nodeLoad(dir: string, file = "input.ts"): Promise<{ readonly status: number | null; readonly stderr: string }> {
  const cp = (await import("node:child_process")) as unknown as {
    spawnSync: (cmd: string, args: readonly string[], opts: { readonly encoding: "utf8"; readonly cwd: string }) => { readonly status: number | null; readonly stderr: string }
  }
  const proc = process as unknown as { readonly execPath: string }
  const run = cp.spawnSync(proc.execPath, ["--experimental-strip-types", "--no-warnings", "-e", `import(${JSON.stringify(pathToFileURL(join(REPO, DIR, dir, file)).href)}).then(() => process.exit(0), (e) => { console.error(String(e)); process.exit(3) })`], { encoding: "utf8", cwd: REPO })
  return { status: run.status, stderr: run.stderr }
}

const num = (v: number): string => (Number.isNaN(v) ? "TsLean.JsNum.nan" : Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")

function program(mod: TsirModule, guards: readonly string[]): string {
  const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
  return [header, moduleText(mod).join("\n"), `open ${namespacePrefix(mod.path)}`, ...guards].join("\n")
}

const elaborates = async (mod: TsirModule, guards: readonly string[]): Promise<void> => {
  const result = await lean(program(mod, guards))
  expect(result.output.split("\n").filter((l) => l.includes("error")).join("\n")).toBe("")
  expect(result.status).toBe(0)
}

/** The module as a `tsir/0.4` producer wrote it: no function states `hoisted`. */
const asTsir04 = (mod: TsirModule): TsirModule => ({ ...mod, functions: mod.functions.map(({ hoisted: _hoisted, ...rest }) => rest) })

const readExports = async (dir: string, file = "input.ts"): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(REPO, DIR, dir, file)).href)) as Record<string, unknown>

describe("the front end writes `hoisted` for a function declaration, and only for one (T-OUT-16)", () => {
  it("every `function` declaration is hoisted; an arrow `const` and a function expression `const` are not", async () => {
    const ok = await extracted("ok")
    expect(ok.functions.map((f) => [f.name, f.hoisted])).toEqual(ok.functions.map((f) => [f.name, true]))
    expect(ok.functions.length).toBe(11)
    for (const dir of ["arrow-below", "expression-below", "value-arrow-below"]) {
      const mod = await extracted(dir)
      expect(mod.functions.map((f) => [f.name, "hoisted" in f]), dir).toEqual([["later", false]])
    }
    const before = await extracted("arrow-before")
    expect(before.functions.map((f) => [f.name, f.hoisted]).sort()).toEqual([["later", true], ["step", undefined]])
    // the key is ABSENT on a non-hoisted function (never `false`), so a document states it only when true
    expect(JSON.stringify(before.functions.find((f) => f.name === "step"))).not.toContain("hoisted")
  })

  it("every export form of a declaration is hoisted: `export function`, `export default function`, a function exported by a list, a function in a module read by another", async () => {
    expect((await extracted("export-default")).functions.map((f) => [f.name, f.hoisted])).toEqual([["later", true]])
    expect((await extracted("export-list")).functions.map((f) => [f.name, f.hoisted, f.exported])).toEqual([["later", true, false]])
    expect((await extracted("cross", "b.ts")).functions.map((f) => [f.name, f.hoisted])).toEqual([["later", true]])
  })

  it("a function declared inside a block, a `var` and a class are not lowered as hoisted declarations at all: the front end refuses them (none is a module-level function declaration)", async () => {
    for (const [dir, code] of [["block-function", "TSL-E232"], ["var-declaration", "TSL-E231"], ["class-declaration", "TSL-E121"]] as const) {
      const { program: p, outcomes } = await recorded(`${DIR}/${dir}/tsconfig.json`)
      expect(outcomes.flatMap((o) => o.codes.map(String)), dir).toContain(code)
      // the nested `g` of block-function is never a module function; nothing it holds is marked hoisted
      expect(p.modules.flatMap((m) => m.functions).filter((f) => f.name !== "later").map((f) => f.hoisted), dir).toEqual([])
    }
    // Node: the block-level function is block scoped, a class is in its dead zone like a `const` (not hoisted as a value)
    expect((await nodeLoad("class-declaration")).stderr).toMatch(/ReferenceError.*'K'/)
  })

  it("a generic function declaration is hoisted in every instance", async () => {
    const dir = "generic"
    const mod = await extracted(dir)
    expect(mod.functions.length).toBeGreaterThanOrEqual(2)
    expect(mod.functions.map((f) => f.hoisted)).toEqual(mod.functions.map(() => true))
    expect(mod.constants.map((c) => [c.name, translate([mod]).declarations.get(c.id as string)?.status])).toEqual([["A", "emitted"], ["B", "emitted"]])
  })
})

describe("a constant that calls a hoisted function declared below it is a value (T-OUT-16)", () => {
  it("Node loads the module; every declaration is emitted; the defs have no forward reference", async () => {
    expect((await nodeLoad("ok")).status).toBe(0)
    const mod = await extracted("ok")
    const translation = translate([mod])
    expect([...translation.declarations.values()].filter((d) => d.status !== "emitted").map((d) => d.id)).toEqual([])
    // the precondition that makes the test mean something: every callee starts AFTER the constant that calls it
    const at = (name: string): number => mod.functions.find((f) => f.name === name)!.span.start
    const constant = (name: string): number => mod.constants.find((c) => c.name === name)!.span.start
    for (const [c, f] of [["A", "later"], ["B", "outer"], ["C", "readBase"], ["D", "hidden"], ["E", "chain1"], ["F", "pair"], ["G", "maybe"], ["H", "label"]] as const) {
      expect(at(f), `${f} below ${c}`).toBeGreaterThan(constant(c))
    }
    // the second-level callee sits below the first-level one
    expect(at("inner")).toBeGreaterThan(at("outer"))
    expect(at("chain3")).toBeGreaterThan(at("chain2"))
  })

  it("elaborates in the real Lean compiler and every constant has Node's value", { timeout: 900000 }, async () => {
    const mod = await extracted("ok")
    const e = await readExports("ok")
    const guards = [
      ...(["A", "B", "BASE", "C", "D", "E"] as const).map((name) => `-- ${name} — Node: ${JSON.stringify(e[name])}\n#guard decide (${name} = ${num(e[name] as number)})`),
      `-- F — Node: ${JSON.stringify(e["F"])}\n#guard decide (F.lo = ${num((e["F"] as { lo: number }).lo)}) && decide (F.hi = ${num((e["F"] as { hi: number }).hi)})`,
      `-- G — Node: ${String(e["G"])}\n#guard decide (G = none)`,
      `-- H — Node: ${JSON.stringify(e["H"])}\n#guard decide (H = TsLean.JsString.ofUtf16 ${JSON.stringify(e["H"])})`,
    ]
    expect(e["G"]).toBeUndefined()
    await elaborates(mod, guards)
  })

  it("control: a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const result = await lean(program(await extracted("ok"), [`#guard decide (A = ${num(3)})`]))
    expectRejected(result, FALSE_GUARD)
  })

  it("control: a hoisted function that reads a constant declared BEFORE the constant is a value in Lean too (Node: 8)", { timeout: 900000 }, async () => {
    const e = await readExports("ok")
    expect(e["C"]).toBe(8)
    expect(outcomeOf(await extracted("ok"), "ok", "C").status).toBe("emitted")
  })

  it("the hoisted callee is emitted before its caller (no forward reference), though it is declared below", async () => {
    const mod = await extracted("ok")
    const text = translate([mod]).files[translate([mod]).modules.get(mod.path)!.file]!
    const at = (name: string): number => text.split("\n").findIndex((l) => new RegExp(`^\\s*def ${name}(?![\\w'])`).test(l))
    expect(at("later")).toBeLessThan(at("A"))
    expect(at("inner")).toBeLessThan(at("outer"))
    expect(at("outer")).toBeLessThan(at("B"))
  })

  it("an export default function, a function exported by a list, and a function VALUE read above its declaration load in Node and elaborate in Lean with Node's value", { timeout: 900000 }, async () => {
    for (const [dir, guard] of [
      ["export-default", `#guard decide (C = ${num(2)})`],
      ["export-list", `#guard decide (C = ${num(2)})`],
    ] as const) {
      expect((await nodeLoad(dir)).status, dir).toBe(0)
      const mod = await extracted(dir)
      expect(outcomeOf(mod, dir, "C").status, dir).toBe("emitted")
      await elaborates(mod, [guard])
    }
    expect((await nodeLoad("value-hoisted-below")).status).toBe(0)
    const mod = await extracted("value-hoisted-below")
    expect(outcomeOf(mod, "value-hoisted-below", "R").status).toBe("emitted")
    await elaborates(mod, [])
  })

  it("an arrow const declared BEFORE the constant, used by a hoisted function declared below it, is a value", { timeout: 900000 }, async () => {
    expect((await nodeLoad("arrow-before")).status).toBe(0)
    const mod = await extracted("arrow-before")
    expect(outcomeOf(mod, "arrow-before", "C").status).toBe("emitted")
    await elaborates(mod, [`#guard decide (C = ${num(2)})`])
  })

  it("a hoisted function in another module is no dead zone either (it never was: imports are initialised first)", async () => {
    expect((await nodeLoad("cross", "a.ts")).status).toBe(0)
    const { program: p } = await recorded(`${DIR}/cross/tsconfig.json`)
    const translation = translate(p.modules)
    expect((translation.declarations.get(idOf("cross", "C", "a.ts")) as unknown as Outcome).status).toBe("emitted")
  })
})

describe("what stays refused: each is a ReferenceError (or a failed load) in a fresh Node (T-OUT-16)", () => {
  const deadZone = /reaches `(\w+)`, declared after it in the module \(JavaScript evaluates the initialiser at its place in the load, when `\1` is not yet initialised: a ReferenceError/
  const rows: ReadonlyArray<readonly [dir: string, constant: string, reached: string, node: RegExp]> = [
    // an arrow const below, called
    ["arrow-below", "C", "later", /ReferenceError.*'later'/],
    // a function EXPRESSION bound to a const below
    ["expression-below", "C", "later", /ReferenceError.*'later'/],
    // the same, only READ as a value (nothing calls it): the pure-term path
    ["value-arrow-below", "R", "later", /ReferenceError.*'later'/],
    // a constant below, reached through a hoisted function
    ["constant-below", "C", "LATER", /ReferenceError.*'LATER'/],
    // a hoisted function that reaches a later arrow const
    ["reaches-arrow", "EARLY", "later", /ReferenceError.*'later'/],
    // two hoisted functions deep, a later constant
    ["reaches-arrow-deep", "C", "LATER", /ReferenceError.*'LATER'/],
    // the arrow sits between the constant and the hoisted function it is called by
    ["arrow-between", "C", "step", /ReferenceError.*'step'/],
    // one statement declares both: the arrow is on the right of the constant
    ["same-statement", "C", "f", /ReferenceError.*'f'/],
  ]
  for (const [dir, constant, reached, node] of rows) {
    it(`${dir}: Node fails to load the module; ${constant} is refused TSL-E502, naming \`${reached}\`, and the module's other declarations are emitted`, async () => {
      const loaded = await nodeLoad(dir)
      expect({ dir, status: loaded.status }).toEqual({ dir, status: 3 })
      expect(loaded.stderr).toMatch(node)
      const mod = await extracted(dir)
      const o = outcomeOf(mod, dir, constant)
      expect({ status: o.status, code: o.code }).toEqual({ status: "refused", code: "TSL-E502" })
      expect(o.detail).toMatch(deadZone)
      expect(o.detail).toContain(`\`${reached}\``)
      const translation = translate([mod])
      const text = translation.files[translation.modules.get(mod.path)!.file]!
      expect(text).toContain(`-- TSL-E502: constant ${constant}:`)
      expect(text).not.toMatch(new RegExp(`^def ${constant}(?![\\w'])`, "m"))
      const others = [...translation.declarations.values()].filter((d) => d.kind !== "type" && !d.id.endsWith(`#${constant}`))
      expect(others.filter((d) => d.status !== "emitted").map((d) => d.id)).toEqual([])
    })
  }

  it("a hoisted function declared below does not hide the arrow it reaches: the detail names the arrow, and the hoisted function it was reached through", async () => {
    const o = outcomeOf(await extracted("reaches-arrow"), "reaches-arrow", "EARLY")
    expect(o.detail).toMatch(/it reaches `later`, declared after it in the module/)
    expect(o.detail).toMatch(/reached through `viaLater`/)
  })

  it("a reader of a refused constant is TSL-E507 (the refusal is the constant's, located)", async () => {
    const dir = "arrow-below"
    const mod = await extracted(dir)
    const read = { ...mod, constants: [...mod.constants] }
    // the reader is an ordinary function that names C
    const c = mod.constants[0]!
    const reader = { ...mod.functions[0]!, id: idOf(dir, "readC"), name: "readC", hoisted: true as const, body: [{ k: "return", value: { k: "var", ref: c.id, type: c.type, span: c.span } }] } as unknown as TsirModule["functions"][number]
    const t = translate([{ ...read, functions: [...mod.functions, reader] }])
    expect(t.declarations.get(idOf(dir, "readC")) as unknown as Outcome).toMatchObject({ status: "refused", code: "TSL-E507", because: c.id })
  })

  it("control: hoisting does not make a recursive or throwing function a value (T-OUT-15's reasons are unchanged)", async () => {
    const rec = await extracted("recursive")
    expect((await nodeLoad("recursive")).status).toBe(0)
    expect(outcomeOf(rec, "recursive", "C")).toMatchObject({ status: "refused", code: "TSL-E502" })
    expect(outcomeOf(rec, "recursive", "C").detail).toMatch(/calls `fact`, which is recursive/)
    const mutual = await extracted("mutual")
    expect(outcomeOf(mutual, "mutual", "C").detail).toMatch(/calls `isEven`, which is recursive/)
    const thrower = await extracted("thrower")
    expect((await nodeLoad("thrower")).status).toBe(3)
    expect(outcomeOf(thrower, "thrower", "BOOM").detail).toMatch(/calls `boom`, which may throw/)
  })
})

describe("a `tsir/0.4` document states no `hoisted`: the constant stays refused (T-OUT-16)", () => {
  it("the same module, read as the older producer wrote it, refuses the constant that the current document emits", async () => {
    const mod = await extracted("ok")
    expect(outcomeOf(mod, "ok", "A").status).toBe("emitted")
    const old = asTsir04(mod)
    expect(old.functions.every((f) => !("hoisted" in f))).toBe(true)
    for (const name of ["A", "B", "C", "D", "E", "F", "G", "H"]) {
      const o = outcomeOf(old, "ok", name)
      expect({ name, status: o.status, code: o.code }).toEqual({ name, status: "refused", code: "TSL-E502" })
      expect(o.detail, name).toMatch(/declared after it in the module/)
    }
    // BASE sits above everything: not a reader of a later declaration
    expect(outcomeOf(old, "ok", "BASE").status).toBe("emitted")
  })

  it("through the decoder: the document of the older version decodes with no `hoisted`, and its constant is refused; the same document under tsir/0.5 emits it", async () => {
    // Without its type declaration spans, which a document older than tsir/0.10 does not carry (T-P0-27).
    const extractedOk = await extracted("ok")
    const mod: TsirModule = { ...extractedOk, types: extractedOk.types.map(({ span: _span, ...decl }) => decl) }
    const asProgram = (version: string, m: TsirModule): unknown => {
      const { contentHash: _h, ...rest } = withContentHash({ schemaVersion: "tsir/0.5", project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" }, dependencies: {}, modules: [m], diagnostics: [] })
      return { ...rest, schemaVersion: version, contentHash: "0".repeat(64) }
    }
    const current = decodeTsirProgram(asProgram("tsir/0.5", mod))
    expect(outcomeOfDecoded(current.modules[0]!, "A")).toBe("emitted")
    const old = decodeTsirProgram(asProgram("tsir/0.4", asTsir04(mod)))
    expect(old.schemaVersion).toBe("tsir/0.4")
    expect(old.modules[0]!.functions.some((f) => "hoisted" in f)).toBe(false)
    expect(outcomeOfDecoded(old.modules[0]!, "A")).toBe("refused")
    // and the older document cannot carry the fact: the key is refused there
    expect(() => decodeTsirProgram(asProgram("tsir/0.4", mod))).toThrow(/a tsir\/0\.4 document does not carry `hoisted`/)
    expect(() => decodeTsirModule("tsir/0.4", mod)).toThrow(/does not carry `hoisted`/)
    // round trip of the current one keeps the fact
    expect(encodeTsirProgram(current).modules[0]!.functions.every((f) => f.hoisted === true)).toBe(true)
  })

  function outcomeOfDecoded(mod: TsirModule, name: string): string {
    return (translate([mod]).declarations.get(idOf("ok", name)) as unknown as Outcome).status
  }
})
