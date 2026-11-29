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
 * The scan runs over a real tokenizer (the workspace's TypeScript 7 has no JavaScript AST API and a new
 * parser dependency would touch the lockfile). `lex` handles line and block comments, quoted strings,
 * template literals with nested `${ … }` (recursively), and regex literals; it THROWS when a file ends
 * inside a string, template, regex or comment, so a file the tokenizer cannot follow fails loudly
 * instead of silently hiding a construction (a test runs it over every `packages/*\/src` file).
 * A `/` starts a regex unless the previous significant token is an identifier (not a keyword such as
 * `return`/`typeof`), a number, a string, a template, `)` or `]` (a `!` after one of those, a non-null assertion, divides too). After `}` it is read as a regex
 * (a block's end followed by a regex is as rare as an object literal followed by a division; a wrong
 * guess on a division reaches a newline inside the "regex" and throws).
 * A construction is a property `k` (identifier, quoted, or literal computed key) whose value
 * expression, up to the `,` / `}` / `;` that ends it, contains the string `libCall` or `extCall`
 * (so `"libCall" as const`, `satisfies`, parentheses and `c ? "libCall" : "extCall"` all count). A
 * TYPE position is exempt: after `readonly`, a value expression with a top-level `|` or followed by
 * `;`, or a `{ … }` that is a generic argument (`Extract<T, { … }>`).
 * Residual limits, deliberate evasion rather than slips: an indirect tag (`const KIND = "extCall";
 * { k: KIND }`), the shorthand `{ k }`, and a built tag (`"lib" + "Call"`). Over-flagged, loudly: a
 * single-property object TYPE `{ k: "libCall" }` in a parameter or return position, and an interface
 * member `k: "libCall"` with no `;` that ends the member list. */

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

interface Token {
  readonly kind: "ident" | "num" | "str" | "tpl" | "punct" | "regex"
  readonly text: string
  readonly at: number
}

const REGEX_KEYWORDS = new Set(["return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await"])

/** Tokenize `source`; throws when it ends inside a string, template, regex or block comment. */
export function lex(file: string, source: string): Token[] {
  const tokens: Token[] = []
  const fail = (what: string, at: number): never => {
    throw new Error(`${file}:${source.slice(0, at).split("\n").length}: unterminated ${what}`)
  }
  const braces: number[] = [] // one entry per open template interpolation: the `{` depth inside it
  let i = 0
  /** Read template text from `i` (just after the opening backtick or an interpolation's `}`). */
  const templateText = (start: number): void => {
    while (i < source.length) {
      const c = source[i]!
      if (c === "\\") i += 2
      else if (c === "`") {
        i += 1
        tokens.push({ kind: "tpl", text: "`", at: start })
        return
      } else if (c === "$" && source[i + 1] === "{") {
        i += 2
        braces.push(0)
        tokens.push({ kind: "punct", text: "${", at: i - 2 }) // so a `/` right after it starts a regex
        return
      } else i += 1
    }
    fail("template", start)
  }
  const regexAllowed = (): boolean => {
    const prev = tokens[tokens.length - 1]
    if (prev === undefined) return true
    if (prev.kind === "num" || prev.kind === "str" || prev.kind === "tpl" || prev.kind === "regex") return false
    if (prev.kind === "ident") return REGEX_KEYWORDS.has(prev.text)
    if (prev.text === "!") {
      // `a[0]! / b` (a non-null assertion) divides; `x = !/re/.test(s)` is a negated regex.
      const before = tokens[tokens.length - 2]
      return !(before !== undefined && (before.kind === "ident" || before.text === ")" || before.text === "]"))
    }
    return !(prev.text === ")" || prev.text === "]")
  }
  while (i < source.length) {
    const c = source[i]!
    const next = source[i + 1]
    if (/\s/.test(c)) i += 1
    else if (c === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") i += 1
    } else if (c === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2)
      if (end < 0) fail("block comment", i)
      i = end + 2
    } else if (c === '"' || c === "'") {
      const start = i
      i += 1
      while (i < source.length && source[i] !== c) {
        if (source[i] === "\\") i += 1
        else if (source[i] === "\n") fail("string", start)
        i += 1
      }
      if (i >= source.length) fail("string", start)
      tokens.push({ kind: "str", text: source.slice(start + 1, i), at: start })
      i += 1
    } else if (c === "`") {
      const start = i
      i += 1
      templateText(start)
    } else if (c === "/" && regexAllowed()) {
      const start = i
      i += 1
      let inClass = false
      while (i < source.length && (source[i] !== "/" || inClass)) {
        const r = source[i]!
        if (r === "\n") fail("regex", start)
        if (r === "\\") i += 1
        else if (r === "[") inClass = true
        else if (r === "]") inClass = false
        i += 1
      }
      if (i >= source.length) fail("regex", start)
      i += 1
      while (i < source.length && /[a-z]/i.test(source[i]!)) i += 1
      tokens.push({ kind: "regex", text: source.slice(start, i), at: start })
    } else if (/[A-Za-z_$]/.test(c)) {
      const start = i
      while (i < source.length && /[\w$]/.test(source[i]!)) i += 1
      tokens.push({ kind: "ident", text: source.slice(start, i), at: start })
    } else if (/[0-9]/.test(c)) {
      const start = i
      while (i < source.length && /[\w.]/.test(source[i]!)) i += 1
      tokens.push({ kind: "num", text: source.slice(start, i), at: start })
    } else if (c === "}" && braces.length > 0 && braces[braces.length - 1] === 0) {
      braces.pop()
      i += 1
      templateText(i - 1)
    } else {
      if (c === "{" && braces.length > 0) braces[braces.length - 1]! += 1
      if (c === "}" && braces.length > 0) braces[braces.length - 1]! -= 1
      tokens.push({ kind: "punct", text: c, at: i })
      i += 1
    }
  }
  if (braces.length > 0) fail("template interpolation", source.length - 1)
  return tokens
}

const TAGS = new Set(["libCall", "extCall"])
const CLOSERS = new Set([")", "]", "}"])

/** The index of the token that ends the value expression starting at `from`: a `,` / `;` / closer at depth 0. */
function expressionEnd(tokens: readonly Token[], from: number): number {
  let depth = 0
  for (let i = from; i < tokens.length; i++) {
    const t = tokens[i]!
    if (t.kind !== "punct") continue
    if (t.text === "(" || t.text === "[" || t.text === "{") depth++
    else if (CLOSERS.has(t.text)) {
      if (depth === 0) return i
      depth--
    } else if ((t.text === "," || t.text === ";") && depth === 0) return i
  }
  return tokens.length
}

/** True when the `{ … }` around token `at` closes into a generic argument (`Extract<T, { … }>`). */
function inGenericArgument(tokens: readonly Token[], at: number): boolean {
  let depth = 0
  let open = -1
  for (let i = at; i >= 0; i--) {
    const t = tokens[i]!
    if (t.kind !== "punct") continue
    if (t.text === "}") depth++
    else if (t.text === "{") {
      if (depth === 0) { open = i; break }
      depth--
    }
  }
  if (open < 0) return false
  depth = 0
  for (let i = open; i < tokens.length; i++) {
    const t = tokens[i]!
    if (t.kind !== "punct") continue
    if (t.text === "{") depth++
    else if (t.text === "}" && --depth === 0) return tokens[i + 1]?.text === ">"
  }
  return false
}

/** Every object-literal property that writes the tag `k` as `libCall` / `extCall`. */
export function constructionsIn(file: string, source: string): string[] {
  const tokens = lex(file, source)
  const found: string[] = []
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!
    let colon = -1
    if ((t.kind === "ident" || t.kind === "str") && t.text === "k") colon = i + 1
    else if (t.text === "[" && tokens[i + 1]?.kind === "str" && tokens[i + 1]!.text === "k" && tokens[i + 2]?.text === "]") colon = i + 3
    if (colon < 0 || tokens[colon]?.text !== ":" || tokens[colon]!.kind !== "punct") continue
    if (t.kind === "ident" && tokens[i - 1]?.text === ".") continue
    const end = expressionEnd(tokens, colon + 1)
    const value = tokens.slice(colon + 1, end)
    const tag = value.find((v) => v.kind === "str" && TAGS.has(v.text))
    if (tag === undefined) continue
    const type =
      (t.kind === "ident" && tokens[i - 1]?.text === "readonly") ||
      value.some((v) => v.kind === "punct" && v.text === "|") ||
      tokens[end]?.text === ";" ||
      inGenericArgument(tokens, i)
    if (!type) found.push(`${file}:${source.slice(0, t.at).split("\n").length}: k: "${tag.text}"`)
  }
  return found
}

describe("(a) one constructor of opaque call nodes (T-FLOW-08)", () => {
  const files = sourceFiles(path.join(repoRoot, "packages/front/src"))

  it("scans the front end", () => {
    expect(files.length).toBeGreaterThan(30)
    expect(files.some((file) => file.endsWith(path.join("lower", "call-flows.ts")))).toBe(true)
  })

  it("the tokenizer follows every packages/*/src file to its end (no unterminated string, template, regex or comment)", () => {
    const sources = (listing(path.join(repoRoot, "packages")) ?? []).flatMap((name) => sourceFiles(path.join(repoRoot, "packages", name, "src")))
    expect(sources.length).toBeGreaterThan(files.length)
    for (const file of sources) expect(() => lex(file, readFileSync(file, "utf8")), file).not.toThrow()
  })

  it("`k: \"libCall\"` / `k: \"extCall\"` literals appear only in lower/call-flows.ts", () => {
    const outside = files.flatMap((file) => {
      const relative = file.slice(repoRoot.length + 1)
      return relative === CONSTRUCTOR_HOME ? [] : constructionsIn(relative, readFileSync(file, "utf8"))
    })
    expect(outside).toEqual([])
  })

  it("`libraryCallFlowRefusal` is private to lower/call-flows.ts", () => {
    const users = files.filter((file) => lex(file, readFileSync(file, "utf8")).some((t) => t.text === "libraryCallFlowRefusal")).map((file) => file.slice(repoRoot.length + 1))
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
    ["nrExtReplaceCallback", 545, "argument 2 of es/String#prototype.replace"],
  ])("%s is refused with a located TSL-E305 (line %i)", async (name, line, why) => {
    const result = await exactResult()
    expect(result.outcomes.find((o) => o.decl === `v:${REL}#${name}`)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(result.program.diagnostics.find((d) => d.code === "TSL-E305" && d.span.file === REL && d.span.line === line)?.message).toContain(why)
  }, 60_000)

  it("a library `new` whose array's element type is not the constructed Set's is no form's call: refused TSL-E205 by kind before any flow (T-BLT-24, C03.23)", async () => {
    // `new Set<Len>([xs])` was accepted as `Set.new:array` with no element comparison and then refused by the relation (E305);
    // the form now compares the element types, so the call is refused by its kind first and never reaches the relation.
    const result = await exactResult()
    expect(result.outcomes.find((o) => o.decl === `v:${REL}#nrExtSetConstructor`)).toMatchObject({ status: "refused", codes: ["TSL-E205"] })
    expect(result.program.diagnostics.find((d) => d.code === "TSL-E205" && d.span.file === REL && d.span.line === 521)?.message).toContain("new Set: a mismatched element type: the array's element type differs from the constructed Set's")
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
    ["a conditional of the tags (G2)", `const i = { k: c ? "libCall" : "extCall", model }`],
    ["after a backtick regex (N12)", "const re = /^[^=()[\\]`{};]*$/\nexport const stray12 = { k: \"libCall\", model: 1 }"],
    ["after a double-quote regex", `const re = /"/\nconst j = { k: "extCall" }`],
    ["after a single-quote regex", `const re = /'/\nconst j = { k: "extCall" }`],
    ["inside a template interpolation", "const t = `a ${ { k: \"libCall\", model: 1 } } b`"],
    ["after a template with nested interpolation", "const t = `${ `${ 1 }` }`\nconst j = { k: \"libCall\" }"],
    ["after a division", `const q = a / b / c\nconst j = { k: "libCall", x: 1 }`],
  ])("flags %s", (_, source) => {
    expect(constructionsIn("x.ts", source)).toHaveLength(1)
  })

  it("ignores divisions, regexes in classes and templates in their place", () => {
    expect(constructionsIn("x.ts", "const q = x = y / 2\nconst r = `k: \"libCall\", ${ a / b }`")).toEqual([])
    expect(constructionsIn("x.ts", `const re = /[/"]k: "libCall",/g`)).toEqual([])
    expect(constructionsIn("x.ts", "const t = `a ${f(x)} ${/'/.test(s)} k: \"libCall\",`")).toEqual([])
    expect(constructionsIn("x.ts", `const q = a / b / c; const w = (a) / 2; const z = v[0]! / v[1]!`)).toEqual([])
  })

  it("fails loudly when a file ends inside a string, template, regex or comment", () => {
    for (const source of ['const a = "abc', "const a = `abc", "const a = /abc", "/* abc", "const a = `${ 1"]) expect(() => lex("x.ts", source), source).toThrow(/unterminated/)
  })

  it("ignores type positions, comments, strings and other tags", () => {
    expect(constructionsIn("x.ts", `type T = Extract<TsirExpr, { k: "libCall" | "extCall" }>\ntype U = Extract<TsirExpr, { readonly k: "extCall" }>`)).toEqual([])
    expect(constructionsIn("x.ts", `// { k: "libCall", model }\n/* { k: "extCall", ext } */\nconst s = '{ k: "libCall", }'`)).toEqual([])
    expect(constructionsIn("x.ts", `const h = { k: "call", callee }`)).toEqual([])
  })
})
