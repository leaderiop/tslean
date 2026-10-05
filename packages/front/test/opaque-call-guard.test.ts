import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/lower/module.ts"

/** T-FLOW-08 (D-02 Decision 7): `lowerOpaqueCall` (`lower/call-flows.ts`) is the
 * only constructor of `libCall` / `extCall` nodes, and it always runs the
 * resolved-signature relation (T-P3-15) before it returns one. So a new lowering
 * path cannot build the node and skip the relation.
 *
 *  (a) a source guard: the value form of the two node literals appears only in
 *      `lower/call-flows.ts`;
 *  (b) behaviour: the T-P3-15 probes through each construction path are still
 *      refused with a located TSL-E305, and the paths that must lower
 *      (`Effect.gen`'s block owner, a synthesized `yield* Tag` port read) carry
 *      no relation finding;
 *  (c) non-vacuity: the detector flags a synthetic second construction.
 *
 * The scan is a comment-blanked token scan (the workspace's TypeScript 7 has no JavaScript AST API and
 * a new parser dependency would touch the lockfile): a property `k` (identifier, quoted or literal
 * computed key) whose initializer, after parentheses, is the string `libCall` or `extCall`, in any
 * continuation (`,`, `}`, `as`, `satisfies`, `!`). A TYPE position is exempt: after `readonly`,
 * followed by `|` or `;`, or inside a `{ … }` that is a generic argument (`Extract<T, { … }>`).
 * Residual limits, deliberate evasion rather than slips: an indirect tag (`const KIND = "extCall";
 * { k: KIND }`) and a built one (`"lib" + "Call"`). */

const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const CONSTRUCTOR_HOME = "packages/front/src/lower/call-flows.ts"

function listing(target: string): string[] | undefined {
  try {
    return readdirSync(target)
  } catch {
    return undefined
  }
}

function sourceFiles(directory: string): string[] {
  const out: string[] = []
  for (const name of (listing(directory) ?? []).sort()) {
    const target = path.join(directory, name)
    if (listing(target) !== undefined) out.push(...sourceFiles(target))
    else if (/\.[cm]?tsx?$/.test(name)) out.push(target)
  }
  return out
}

/** Blank out comments (keeping offsets and newlines); string literals are kept. */
function withoutComments(source: string): string {
  let out = ""
  let i = 0
  let quote: string | null = null
  while (i < source.length) {
    const c = source[i]!
    const next = source[i + 1]
    if (quote !== null) {
      out += c
      if (c === "\\") { out += next ?? ""; i += 2; continue }
      if (c === quote) quote = null
      i += 1
    } else if (c === '"' || c === "'" || c === "`") {
      quote = c
      out += c
      i += 1
    } else if (c === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") { out += " "; i += 1 }
    } else if (c === "/" && next === "*") {
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) { out += source[i] === "\n" ? "\n" : " "; i += 1 }
      out += "  "
      i += 2
    } else {
      out += c
      i += 1
    }
  }
  return out
}

const TAG = /(?<![\w$.])(?:k|["']k["']|\[\s*["']k["']\s*\])\s*:\s*\(*\s*(["'`])(libCall|extCall)\1/g

/** The offsets inside a string literal (a quoted `{ k: "libCall" }` in a test sample is not a construction). */
function stringInteriors(text: string): boolean[] {
  const inside: boolean[] = new Array(text.length).fill(false)
  let quote: string | null = null
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (quote === null) {
      if (c === '"' || c === "'" || c === "`") quote = c
    } else if (c === "\\") {
      inside[i] = inside[i + 1] = true
      i++
    } else if (c === quote) quote = null
    else inside[i] = true
  }
  return inside
}

/** True when the `{ … }` around `at` closes into a generic argument (`Extract<T, { … }>`). */
function inGenericArgument(text: string, at: number): boolean {
  let depth = 0
  let open = -1
  for (let i = at; i >= 0; i--) {
    if (text[i] === "}") depth++
    else if (text[i] === "{") {
      if (depth === 0) { open = i; break }
      depth--
    }
  }
  if (open < 0) return false
  depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === "{") depth++
    else if (text[i] === "}" && --depth === 0) return /^\s*>/.test(text.slice(i + 1))
  }
  return false
}

/** Every object-literal property that writes the tag `k` as `libCall` / `extCall`. */
export function constructionsIn(file: string, source: string): string[] {
  const stripped = withoutComments(source)
  const found: string[] = []
  const inside = stringInteriors(stripped)
  for (const match of stripped.matchAll(TAG)) {
    const start = match.index ?? 0
    if (inside[start]) continue
    const after = stripped.slice(start + match[0].length)
    const before = stripped.slice(0, start)
    const type = /\breadonly\s+$/.test(before) || /^\s*\)*\s*[|;]/.test(after) || inGenericArgument(stripped, start)
    if (!type) found.push(`${file}:${before.split("\n").length}: ${match[0]}`)
  }
  return found
}

describe("(a) one constructor of opaque call nodes (T-FLOW-08)", () => {
  const files = sourceFiles(path.join(repoRoot, "packages/front/src"))

  it("scans the front end", () => {
    expect(files.length).toBeGreaterThan(30)
    expect(files.some((file) => file.endsWith(path.join("lower", "call-flows.ts")))).toBe(true)
  })

  it("`k: \"libCall\"` / `k: \"extCall\"` literals appear only in lower/call-flows.ts", () => {
    const outside = files.flatMap((file) => {
      const relative = file.slice(repoRoot.length + 1)
      return relative === CONSTRUCTOR_HOME ? [] : constructionsIn(relative, readFileSync(file, "utf8"))
    })
    expect(outside).toEqual([])
  })

  it("`libraryCallFlowRefusal` is private to lower/call-flows.ts", () => {
    const users = files.filter((file) => /libraryCallFlowRefusal/.test(readFileSync(file, "utf8").replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, ""))).map((file) => file.slice(repoRoot.length + 1))
    expect(users).toEqual([CONSTRUCTOR_HOME])
    expect(readFileSync(path.join(repoRoot, CONSTRUCTOR_HOME), "utf8")).not.toMatch(/export function libraryCallFlowRefusal/)
  })
})

describe("(b) every construction path runs the relation (T-FLOW-08)", () => {
  const REL = "packages/front/test/fixtures/ownership-exact/input.ts"
  const EFFECT_REL = "packages/front/test/fixtures/ownership-exact/effect/input.ts"
  let exact: ReturnType<typeof extractProgram> | undefined
  const exactResult = () => (exact ??= extractProgram("packages/front/test/fixtures/ownership-exact/tsconfig.json", { repoRoot }))

  it.each([
    // a library method, an external, a library `new`, a package-free ES static
    ["nrExtFill", 517, "argument 1 of es/Array#prototype.fill"],
    ["nrExtMapSet", 518, "argument 2 of es/Map#prototype.set"],
    ["nrExtArrayFrom", 513, "argument 1 of es/ArrayConstructor#from"],
    ["nrExtMapFromMap", 537, "at `[].[]`: the value there is an array"],
    ["nrExtSetConstructor", 521, "at `[]`: the value there is an array"],
    ["nrExtReplaceCallback", 545, "argument 2 of es/String#prototype.replace"],
  ])("%s is refused with a located TSL-E305 (line %i)", async (name, line, why) => {
    const result = await exactResult()
    expect(result.outcomes.find((o) => o.decl === `v:${REL}#${name}`)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(result.program.diagnostics.find((d) => d.code === "TSL-E305" && d.span.file === REL && d.span.line === line)?.message).toContain(why)
  }, 60_000)

  it("a modelled (facade) library method is refused at its argument; a record argument is not a flow", async () => {
    const rel = "packages/front/test/fixtures/opaque-call/input.ts"
    const result = await extractProgram("packages/front/test/fixtures/opaque-call/tsconfig.json", { repoRoot })
    const outcome = (name: string) => result.outcomes.find((o) => o.decl === `v:${rel}#${name}`)
    expect(outcome("facadePush")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(outcome("facadeIncludes")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(result.program.diagnostics.map((d) => d.message).join("\n")).toContain("argument 1 of es/ReadonlyArray#prototype.includes (number[])")
    expect(outcome("facadeFilter")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(result.program.diagnostics.map((d) => d.message).join("\n")).toContain("argument 1 of es/ReadonlyArray#prototype.filter ((Len) => boolean) into its parameter type Len at `(param 1)`")
    for (const name of ["facadeIncludesRecord", "facadeFilterRecord"]) expect(outcome(name), name).toMatchObject({ status: "extracted", codes: [] })
  }, 60_000)

  it("a port operation, Tag.use and Tag.useSync are refused at their argument; record controls are not flows", async () => {
    const rel = "packages/front/test/fixtures/opaque-call/effect/input.ts"
    const effect = await extractProgram("packages/front/test/fixtures/opaque-call/effect/tsconfig.json", { repoRoot, keepEffectComputations: true })
    const outcome = (name: string) => effect.outcomes.find((o) => o.decl === `v:${rel}#${name}`)
    const messages = effect.program.diagnostics.filter((d) => d.code === "TSL-E305").map((d) => d.message).join("\n")
    for (const name of ["portOpFlow", "arrUse", "arrUseSync"]) expect(outcome(name), name).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(messages).toContain("argument 1 of s.put (number[]) into its parameter type Len")
    expect(messages).toContain("argument 1 of Arr.use ")
    expect(messages).toContain("argument 1 of Arr.useSync ")
    for (const name of ["portOpRecord", "rulesUse", "rulesUseSync"]) expect(outcome(name)?.codes.map(String), name).not.toContain("TSL-E305")
  }, 60_000)

  it("an adapter call is refused at its argument, through the same constructor", async () => {
    const effect = await extractProgram("packages/front/test/fixtures/ownership-exact/effect/tsconfig.json", { repoRoot })
    expect(effect.outcomes.find((o) => o.decl === `v:${EFFECT_REL}#nrEffectSucceed`)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(effect.outcomes.find((o) => o.decl === `v:${EFFECT_REL}#nrEffectMapCallback`)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(effect.program.diagnostics.find((d) => d.code === "TSL-E305" && d.span.line === 9)?.message).toContain("argument 2 of Effect.map")
  }, 60_000)

  it("the block owner (Effect.gen) and a synthesized `yield* Tag` port read lower with no relation finding", async () => {
    const services = "packages/front/test/fixtures/effect-adapter/services.ts"
    const kept = await extractProgram("packages/front/test/fixtures/effect-adapter/tsconfig.json", { repoRoot, keepEffectComputations: true })
    expect(kept.program.diagnostics.filter((d) => d.code === "TSL-E305")).toEqual([])
    const models: string[] = []
    const visit = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return void value.forEach(visit)
      const node = value as Record<string, unknown>
      if (node["k"] === "libCall" && typeof node["model"] === "string") models.push(node["model"])
      for (const child of Object.values(node)) visit(child)
    }
    visit(kept.program.modules.find((m) => m.path === services)?.functions)
    expect(models).toContain("pkg:effect/Context#Service")
    expect(models.some((m) => m.startsWith("pkg:effect/Effect#gen"))).toBe(true)
  }, 60_000)
})

describe("(c) the detector is live (T-FLOW-08)", () => {
  it.each([
    ["a plain literal", `const a = { k: "libCall", model, receiver: null, args, type, span }`],
    ["multi-line", `return {\n  k: "extCall",\n  ext }`],
    ["as const", `const b = { k: "libCall" as const, model }`],
    ["spread then k last (N1)", `const c = { ...x, k: "libCall" }`],
    ["computed key (N2)", `const d = { ["k"]: "libCall", model }`],
    ["satisfies (N11)", `const e = { k: "libCall" satisfies string, model }`],
    ["k last with no comma (N11b)", `const f = { model: "m", k: "extCall" }`],
    ["quoted key and parentheses", `const g = { "k": ("extCall") }`],
  ])("flags %s", (_, source) => {
    expect(constructionsIn("x.ts", source)).toHaveLength(1)
  })

  it("ignores type positions, comments, strings and other tags", () => {
    expect(constructionsIn("x.ts", `type T = Extract<TsirExpr, { k: "libCall" | "extCall" }>\ntype U = Extract<TsirExpr, { readonly k: "extCall" }>`)).toEqual([])
    expect(constructionsIn("x.ts", `// { k: "libCall", model }\n/* { k: "extCall", ext } */\nconst s = '{ k: "libCall", }'`)).toEqual([])
    expect(constructionsIn("x.ts", `const h = { k: "call", callee }`)).toEqual([])
  })
})
