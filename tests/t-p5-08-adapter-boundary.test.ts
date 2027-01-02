/**
 * INV-EL-021 (T-P5-08, ADR-EL-016, EL-BEH-007 BEH-EL-025): the core models JavaScript and TypeScript constructs
 * without Effect-specific nodes or name recognition, and the Lean semantics of Effect live under `TsLean.Lib.Effect`.
 *
 * What the gate holds, read from the committed sources (no process is started):
 *
 * 1. The TSIR schema has no node kind named after Effect: a library-shaped construct is carried by a generic kind keyed
 *    by a library model id (`libCall.model`, `genBlock.lib`, the `lib` type's `model`).
 * 2. The adapter is a closed set of modules (`EFFECT_ADAPTER_MODULES`), and the non-test sources outside it that reach
 *    Effect are a CLOSED list of core seams (`EFFECT_SEAMS`, each with its reason): a source reaches Effect when, in
 *    its code (comments aside), it imports or re-exports an adapter module, spells an Effect model id (`pkg:effect/`) or its end (`Context#Service`)
 *    or `TsLean.Lib.Effect`, spells an Effect adapter refusal code (`TSL-E400`..`TSL-E405`), imports a binding named
 *    after Effect, spells the string literal "Effect", or spells the name of the package (`name === "effect"`, `a:effect.…`), but for
 *    what it imports itself. A new source that does any of these fails here, so a new
 *    dependency of the core on Effect is a reviewed change of this list and of BEH-EL-025, never a silent one.
 * 3. Only the front-end Effect adapter names the `effect` package's declaration files (`effect/dist/…`): recognition is
 *    by declaration origin, in the adapter.
 * 4. The Lean side: the namespace `TsLean.Lib.Effect` is declared in `lean/TsLean/Lib/Effect.lean` alone; no module of
 *    the foundational library imports it except the umbrella `lean/TsLean.lean`; and the adapter module imports only
 *    core modules (`TsLean.*` outside `TsLean.Lib`) and Lean's own.
 */
import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = path.resolve(import.meta.dirname, "..")

function walk(dir: string, keep: (file: string) => boolean, acc: string[] = []): string[] {
  for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, entry.name)
    if (entry.isDirectory()) walk(rel, keep, acc)
    else if (keep(rel)) acc.push(rel)
  }
  return acc
}

const PACKAGES = readdirSync(path.join(ROOT, "packages"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

/** Every non-test TypeScript/JavaScript source of every workspace package. */
function packageSources(): string[] {
  const files: string[] = []
  for (const pkg of PACKAGES) {
    const src = `packages/${pkg}/src`
    try {
      readdirSync(path.join(ROOT, src))
    } catch {
      continue
    }
    walk(src, (file) => /\.[cm]?[jt]s$/.test(file) && !file.endsWith(".d.ts"), files)
  }
  return files.sort()
}

const read = (file: string): string => readFileSync(path.join(ROOT, file), "utf8")

/** The Effect adapter's own modules (BEH-EL-025 requirement 2). */
const EFFECT_ADAPTER_MODULES: ReadonlyArray<string> = [
  "packages/drt/src/effect.ts", // the DRT runner of Effect programs (`EFFECT_WORKER_SOURCE`)
  "packages/drt/src/effect-gate.ts", // the DRT gate of an Effect run: port-reply sampling, channel capture, classification
  "packages/front/src/adapters/effect-brand.ts", // the front-end adapter: a `Brand.nominal` that is a function (T-P6-827)
  "packages/front/src/adapters/effect-match.ts", // the front-end lowering: the arms of a `Match` that is a `switch` (T-P6-825)
  "packages/front/src/adapters/effect-match-place.ts", // the front-end adapter: where the source writes a `Match`
  "packages/front/src/adapters/effect-copies.ts", // the front-end adapter: which copies of the package can run (T-P6-859)
  "packages/front/src/adapters/effect-release.ts", // the front-end adapter: which copy of the package is installed (T-P6-804)
  "packages/front/src/adapters/effect.ts", // the front-end lowering: rows, port operations, `yield*`, refusals
  "packages/front/src/adapters/effect-schema.ts", // the front-end adapter: the functions of `Schema` that are known not to throw while a module loads
  "packages/front/src/adapters/effect-syntax.ts", // the front-end adapter: what it reads of a syntax node
  "packages/front/src/adapters/effect-types.ts", // the front-end adapter: recognition by origin, and what it says of a type or a declaration
  "packages/front/src/registry/effect.ts", // the registry area: `EFFECT_ROWS`, the one table of admitted rows
  "packages/translate/src/effect.ts", // the translator adapter: emission into `TsLean.Lib.Effect`
  "packages/translate/src/effect-types.ts", // the translator adapter: what it says of a type or a row, with no emission
]

/**
 * The CLOSED list of core seams (BEH-EL-025 requirement 3, INV-EL-021): the only non-adapter sources that reach
 * Effect. A source reaches Effect when it (i) imports or re-exports an adapter module, (ii) spells an Effect model id
 * (`pkg:effect/`), also without its beginning (`/Context#Service`, {@link spellsModelId}), or the Lean namespace `TsLean.Lib.Effect`, (iii) spells an Effect adapter refusal code
 * (`TSL-E400`..`TSL-E405`), (iv) imports a binding named after Effect (`mentionsEffect`, `EFFECT_NO_CODEC`, …) or
 * (v) spells the string literal "Effect". Each seam calls the adapter or reads an Effect model id; none recognises a
 * source name. Keep this list, BEH-EL-025 and INV-EL-021 (and the traceability §1 row) the same set.
 */
const EFFECT_SEAMS: Readonly<Record<string, string>> = {
  "packages/cli/src/assumption-families.ts": "the list of the families of assumptions has the one that the adapter gives each computation (`a:effect.sequential.<name>`), so the report can count and explain it",
  "packages/cli/src/key-order.ts": "what the read of a service gives (`pkg:effect/Context#Service`) can come from the theorem that provides the service, so the order of the keys of an assumed object is followed through it (T-P6-793)",
  "packages/cli/src/commands/verify.ts": "the report says of each installed copy of `effect` whether it was compared with the rows (`installedEffectStatement`, T-P6-804)",
  "packages/cli/src/pipeline/own-calls.ts": "the tests of a project get its own `effect`, and what a test of effect gives back is run, so that the calls it makes are recorded (T-P6-831)",
  "packages/cli/src/lean/repository-built.ts": "the generated list of the modules of `TsLean` with their hashes names `TsLean.Lib.Effect` as it names every other (T-P6-474)",
  "packages/drt/src/run.ts": "an Effect function's cases are sampled, captured and classified by the adapter's DRT gate",
  "packages/drt/src/tsrunner.ts": "the real-TS runner embeds the adapter's worker source for Effect programs",
  "packages/front/src/index.ts": "the package barrel re-exports the adapter's `schemaInputDomains`, so the CLI records each schema input domain (T-P5-12)",
  "packages/front/src/diagnostics.ts": "the diagnostic catalogue registers the adapter's codes TSL-E400..TSL-E405, as for every lane",
  "packages/front/src/extract.ts": "every surviving declaration holding an Effect computation carries the adapter's sequential-only assumption (`effectAssumptions`, T-P5-17), and every module the one on the installed copy (`installedEffectAssumption`, T-P6-804)",
  "packages/front/src/lower/expr/call.ts": "a call whose origin is an Effect row is lowered or refused by the adapter (`lowerEffectCall`)",
  "packages/front/src/lower/expr/field.ts": "so is a member reference, and a member of a data class outside its declared fields is refused by the adapter (`refuseEffectMember`, `refuseDataClassMember`)",
  "packages/front/src/lower/expr/index-read.ts": "that member read by a key (`refuseDataClassMember`)",
  "packages/front/src/lower/expr/union-key.ts": "the arm of a key no value has is typed by the adapter's empty type (`NEVER`)",
  "packages/front/src/lower/expr/var.ts": "the name of a service tag is lowered by the adapter (`lowerTagReference`)",
  "packages/front/src/lower/expr/wider-record.ts": "the success channel of a computation is asked of the adapter (`effectChannels`)",
  "packages/front/src/lower/expr/yield-star.ts": "`yield*` is typed and checked by the adapter (`lowerYieldStar`)",
  "packages/front/src/lower/gen.ts": "a generator block opens and closes through the adapter, which gives its channel types",
  "packages/front/src/lower/module-init.ts": "whether a function of Effect that a constant is handed to is one whose code was read is asked of the adapter (`readFunctionAt`, T-P6-467), and whether a constant is a function made by `Match.type` (`isMatcherFunction`, T-P6-825) or `Brand.nominal` (`isNominalBrand`, T-P6-827)",
  "packages/front/src/lower/module.ts": "a Layer-typed constant, a data class and a service tag are lowered by the adapter's tables, and a constant that holds a `Match.type` by the adapter (`matcherFunction`, T-P6-825), and so is a `Brand.nominal` (`nominalBrand`, T-P6-827)",
  "packages/front/src/lower/stmt.ts": "`throw`/`try` inside a generator block the adapter opened is refused TSL-E404, and a returned `Match.value` is lowered by the adapter (`lowerReturnedMatch`, T-P6-825)",
  "packages/front/src/no-prototype.ts": "the way of an object without a prototype follows a function an Effect row only calls (`effectOnlyCalls`) and the success and error channels of a computation (T-P6-432)",
  "packages/front/src/predicate-uses.ts": "which types of Effect the model knows, and what the fields of a data class are, is asked of the adapter; a type predicate in any other type is assumed (`isModelledType`, `isOfEffect`, `dataClassOfType`, T-P6-803)",
  "packages/front/src/ownership/external.ts": "R-External: an Effect operand is writable through its channels (the row's contract)",
  "packages/front/src/ownership/realm.ts": "the assumption on an `Effect` that the program did not make, by its text and its subject (`LIBRARY_EFFECTS`, T-P6-846)",
  "packages/front/src/types/brand.ts": "a brand says nothing of a text; which member of an intersection marks a brand of Effect is asked of the adapter (`isBrandMark`, T-P6-807)",
  "packages/front/src/types/classes.ts": "a data class or a service tag is mapped by the adapter, not as a program class",
  "packages/front/src/types/collect.ts": "a data class or a service tag is collected by the adapter, not as a program class",
  "packages/front/src/types/map-type.ts": "a type whose origin is an Effect type is mapped by the adapter first",
  "packages/front/src/types/structural.ts": "the record of a data-class type is registered by the adapter",
  "packages/translate/src/codec.ts": "a record field of an Effect type has no tsl-value/0 codec (`mentionsEffect`)",
  "packages/translate/src/convert.ts": "a conversion between Effect types is asked of the adapter (`effectConversion`)",
  "packages/translate/src/expr/call.ts": "a call in an Effect scope is lifted by the adapter, or refused (`isEffectScope`, `effectCallLift`)",
  "packages/translate/src/expr/emit.ts": "`yield*` is emitted by the adapter",
  "packages/translate/src/expr/ext-call.ts": "an external call in an Effect scope is refused TSL-E500 (`isEffectScope`)",
  "packages/translate/src/expr/lib-call.ts": "a `pkg:effect/` library call is emitted by the adapter",
  "packages/translate/src/held-types.ts": "the pass that types a value by what it holds asks the adapter for the channels of a computation and for what a row hands to its callback (`channelsIn`, `effectRowOf`, `handedByRow`, T-P6-225)",
  "packages/translate/src/lean-parts.ts": "the types in the Lean text of an Effect type are the adapter's (`effectLeanType`, T-P6-450)",
  "packages/translate/src/operations.ts": "the function that a call of a service's operation calls is its receiver (`pkg:effect/Context#Service.op`), so the report says where the model may stop by the name that the source has (T-P6-429)",
  "packages/translate/src/oracle.ts": "an Effect-typed parameter or result has no oracle codec (`mentionsEffect`)",
  "packages/translate/src/stmt.ts": "`throw`/`try` in an Effect scope is refused TSL-E500 (an exception there is a defect)",
  "packages/translate/src/types.ts": "the adapter's lib types map to `TsLean.Lib.Effect` (`effectLeanType`) and have no codec",
  "packages/tsir/src/flows.ts": "a generator block's `return` flows to the success channel of its Effect result",
}

/** The module specifiers a source imports or re-exports, with the names it imports from each. */
function importsOf(file: string): Array<{ target: string; names: string[] }> {
  const text = read(file)
  const found: Array<{ target: string; names: string[] }> = []
  const add = (specifier: string, clause: string): void => {
    if (!specifier.startsWith(".")) return
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier)).replace(/\.js$/, ".ts")
    const names = [...clause.matchAll(/(?:^|[{,\s])(?:type\s+)?([A-Za-z_$][\w$]*)(?:\s+as\s+[A-Za-z_$][\w$]*)?(?=\s*[,}]|\s*$)/g)].map((m) => m[1]!)
    found.push({ target, names })
  }
  for (const m of text.matchAll(/^\s*(?:import|export)\b([^;"']*?)\bfrom\s*["']([^"']+)["']/gm)) add(m[2]!, m[1]!)
  for (const m of text.matchAll(/^\s*import\s*["']([^"']+)["']/gm)) add(m[1]!, "")
  for (const m of text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) add(m[1]!, "")
  return found
}

/** The source without its comments (string and template literals are kept whole). */
function code(file: string): string {
  return read(file).replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (_all, literal: string | undefined) => literal ?? "")
}

/** The modules of Effect. One whose name is a global of JavaScript too says nothing without its package: `Array#from` is a built-in's. */
const EFFECT_MODULES = readdirSync(path.join(ROOT, "node_modules/effect/dist")).flatMap((file) => /^([A-Z]\w*)\.d\.ts$/.exec(file)?.[1] ?? [])
const PART_OF_ID = new RegExp(`\\b(?:${EFFECT_MODULES.filter((name) => !(name in globalThis)).join("|")})#|#Service\\b|\\beffect/[A-Z]`)
/** The beginning of an id of another library, whose modules can have the same names, and what a source imports. */
const OF_ANOTHER = /\bpkg:(?!effect(?![\w-]))[^"'`#$\s]*#|\bfrom\s*["'][^"'\n]*["']/g

/** Does `text` spell a model id of Effect, whole or by a part that only such an id has? An id matched by its end is the same dependency. */
const spellsModelId = (text: string): boolean => /\bpkg:effect(?![\w-])/.test(text) || PART_OF_ID.test(text.replace(OF_ANOTHER, ""))

/** Does `text` spell the name of the package, as a manifest, a path or the id of an assumption has it? What a source imports is its own dependency. */
const spellsPackage = (text: string): boolean => /(?:["'`/^~]|\ba:)effect(?=["'`/@$\\]|\.\w)/.test(text.replace(/\b(?:from|import)\s*\(?\s*["'][^"'\n]*["']/g, ""))

/** Why a non-adapter source reaches Effect (the criteria of `EFFECT_SEAMS`, read in code, not comments), or nothing. */
function reachesEffect(file: string): string[] {
  const text = code(file)
  const why: string[] = []
  const imports = importsOf(file)
  if (imports.some((i) => EFFECT_ADAPTER_MODULES.includes(i.target))) why.push("imports an adapter module")
  if (spellsModelId(text) || text.includes("TsLean.Lib.Effect")) why.push("spells an Effect model id or Lean module")
  if (/TSL-E40[0-5]\b/.test(text)) why.push("spells an Effect refusal code")
  if (imports.some((i) => i.names.some((name) => /effect(?!s)/i.test(name)))) why.push("imports an Effect binding")
  if (spellsPackage(text)) why.push("spells the name of the package")
  if (/["']Effect["']/.test(text)) why.push("spells the literal \"Effect\"")
  return why
}

describe("T-P5-08 INV-EL-021: the core models no library; Effect lives in its adapter", () => {
  it("the TSIR schema has no node kind named after Effect; the generator block is keyed by a library model id", () => {
    const schema = read("packages/tsir/src/schema.ts")
    const kinds = [...schema.matchAll(/k:\s*Schema\.Literal\("([^"]+)"\)/g)].map((m) => m[1]!)
    expect(kinds.length).toBeGreaterThan(20)
    expect(kinds.filter((k) => /effect|layer|fiber|context/i.test(k))).toEqual([])
    expect(schema).toMatch(/k:\s*Schema\.Literal\("genBlock"\),\s*lib:\s*LibModelId/)
  })

  it("the adapter modules exist, and the import scan sees each adapter module's known importers", () => {
    const sources = packageSources()
    for (const module of EFFECT_ADAPTER_MODULES) expect(sources).toContain(module)
    const importersOf = (module: string): string[] => sources.filter((file) => importsOf(file).some((i) => i.target === module))
    expect(importersOf("packages/front/src/registry/effect.ts")).toEqual(["packages/front/src/adapters/effect-types.ts", "packages/front/src/adapters/effect.ts", "packages/front/src/no-prototype.ts", "packages/front/src/ownership/external.ts"])
    expect(importersOf("packages/front/src/adapters/effect.ts")).toEqual(["packages/front/src/extract.ts", "packages/front/src/index.ts", "packages/front/src/lower/expr/call.ts", "packages/front/src/lower/expr/field.ts", "packages/front/src/lower/expr/index-read.ts", "packages/front/src/lower/expr/var.ts", "packages/front/src/lower/expr/yield-star.ts", "packages/front/src/lower/gen.ts", "packages/front/src/lower/module-init.ts"])
    expect(importersOf("packages/front/src/adapters/effect-syntax.ts")).toEqual(["packages/front/src/adapters/effect-brand.ts", "packages/front/src/adapters/effect-match-place.ts", "packages/front/src/adapters/effect-match.ts", "packages/front/src/adapters/effect-schema.ts", "packages/front/src/adapters/effect-types.ts", "packages/front/src/adapters/effect.ts"])
    expect(importersOf("packages/front/src/adapters/effect-brand.ts")).toEqual(["packages/front/src/adapters/effect.ts", "packages/front/src/lower/module-init.ts", "packages/front/src/lower/module.ts"])
    expect(importersOf("packages/front/src/adapters/effect-match.ts")).toEqual(["packages/front/src/lower/module.ts", "packages/front/src/lower/stmt.ts"])
    expect(importersOf("packages/front/src/adapters/effect-match-place.ts")).toEqual(["packages/front/src/adapters/effect-match.ts", "packages/front/src/adapters/effect.ts", "packages/front/src/lower/module-init.ts"])
    expect(importersOf("packages/front/src/adapters/effect-schema.ts")).toEqual(["packages/front/src/adapters/effect-types.ts"])
    expect(importersOf("packages/front/src/adapters/effect-copies.ts")).toEqual(["packages/front/src/adapters/effect-release.ts"])
    expect(importersOf("packages/front/src/adapters/effect-release.ts")).toEqual(["packages/front/src/extract.ts"])
    expect(importersOf("packages/front/src/adapters/effect-types.ts")).toEqual(["packages/front/src/adapters/effect-brand.ts", "packages/front/src/adapters/effect-match-place.ts", "packages/front/src/adapters/effect-release.ts", "packages/front/src/adapters/effect.ts", "packages/front/src/lower/expr/call.ts", "packages/front/src/lower/expr/union-key.ts", "packages/front/src/lower/expr/wider-record.ts", "packages/front/src/lower/gen.ts", "packages/front/src/lower/module.ts", "packages/front/src/predicate-uses.ts", "packages/front/src/types/brand.ts", "packages/front/src/types/classes.ts", "packages/front/src/types/collect.ts", "packages/front/src/types/map-type.ts", "packages/front/src/types/structural.ts"])
    expect(importersOf("packages/drt/src/effect.ts")).toEqual(["packages/drt/src/effect-gate.ts", "packages/drt/src/tsrunner.ts"])
    expect(importersOf("packages/drt/src/effect-gate.ts")).toEqual(["packages/drt/src/run.ts"])
    expect(importersOf("packages/translate/src/effect.ts")).toEqual(["packages/translate/src/expr/call.ts", "packages/translate/src/expr/emit.ts", "packages/translate/src/expr/lib-call.ts"])
    expect(importersOf("packages/translate/src/effect-types.ts")).toEqual(["packages/translate/src/convert.ts", "packages/translate/src/effect.ts", "packages/translate/src/expr/call.ts", "packages/translate/src/expr/ext-call.ts", "packages/translate/src/held-types.ts", "packages/translate/src/stmt.ts"])
  })

  it("only the closed list of core seams reaches Effect (imports the adapter, spells its ids, codes or name)", () => {
    const reaching = Object.fromEntries(
      packageSources()
        .filter((file) => !EFFECT_ADAPTER_MODULES.includes(file))
        .map((file) => [file, reachesEffect(file)] as const)
        .filter(([, why]) => why.length > 0),
    )
    expect(Object.keys(reaching).sort()).toEqual(Object.keys(EFFECT_SEAMS).sort())
  })

  it("an id is seen without its beginning, or put together from parts; the id of a built-in is none", () => {
    expect(EFFECT_MODULES).toEqual(expect.arrayContaining(["Context", "Effect", "Layer", "Option", "Result", "Schema"]))
    // A new version of Node can have a global more, and then an id by that module is no longer seen: this row says so.
    expect(EFFECT_MODULES.filter((name) => name in globalThis).sort()).toEqual(["Array", "BigInt", "Boolean", "Crypto", "Function", "Number", "RegExp", "Request", "String", "Symbol"])
    const seen = ['model === "pkg:effect/Context#Service"', 'model.endsWith("/Context#Service.op")', "/\\/Schema#\\w+$/.test(model)", "`${pkg}/Effect#${name}`", '"pkg:effect" + "/" + name', "`pkg:effect/${module}`", "`pkg:${pkg}/Effect#map`", 'model.endsWith("#Service.op")', 'idModule(model) === "effect/Context"']
    expect(seen.filter((text) => !spellsModelId(text))).toEqual([])
    const others = ['"lib:es/Array#prototype.map"', '"Number#isFinite"', '"pkg:effective/Port#open"', '"MyContext#make"', '"pkg:fp-ts/Option#map"', '"pkg:effect-smol/x"', 'import { Schema } from "effect"', 'import * as Schema from "effect/Schema"']
    expect(others.filter(spellsModelId)).toEqual([])
  })

  it("the name of the package is seen where a source compares it, and not where the source imports it", () => {
    const seen = ['manifest?.name === "effect"', "name === 'effect'", "case `effect`:", 'path.includes("/effect/")', 'specifier.startsWith("effect/")', "`effect@${version}`", 'name === "~effect/Brand"', "/^effect$/.test(name)", '"a:effect.sequential."', "/^a:effect\\.sequential\\.(?<decl>.+)$/"]
    expect(seen.filter((text) => !spellsPackage(text))).toEqual([])
    const others = ['import { Schema } from "effect"', 'import { Arbitrary } from "effect/unstable/arbitrary"', 'export * from "effect"', 'await import("effect")', 'import "./effect.ts"', '"effects"', '"side-effect"', '"no effect"', '"effect-smol"', "oracle.effect.channels", "const effect = 1"]
    expect(others.filter(spellsPackage)).toEqual([])
  })

  it("only the front-end Effect adapter names the effect package's declaration files", () => {
    const naming = packageSources().filter((file) => /effect\\?\/dist\b/.test(read(file)))
    expect(naming).toEqual(["packages/front/src/adapters/effect.ts"])
  })

  it("TsLean.Lib.Effect is declared in its own module, imported by no core module, and imports only the core", () => {
    const lean = walk("lean/TsLean", (file) => file.endsWith(".lean"))
    const declaring = lean.filter((file) => /^namespace TsLean\.Lib\.Effect\b/m.test(read(file)))
    expect(declaring).toEqual(["lean/TsLean/Lib/Effect.lean"])

    const coreImporters = [...lean, "lean/TsLean.lean"]
      .filter((file) => !file.startsWith("lean/TsLean/Lib/") && !file.startsWith("lean/TsLean/Tests/"))
      .filter((file) => /^import TsLean\.Lib\.Effect\b/m.test(read(file)))
    expect(coreImporters).toEqual(["lean/TsLean.lean"])

    const imports = [...read("lean/TsLean/Lib/Effect.lean").matchAll(/^import (\S+)/gm)].map((m) => m[1]!)
    expect(imports.length).toBeGreaterThan(0)
    expect(imports.filter((name) => name.startsWith("TsLean.Lib.") || (!name.startsWith("TsLean.") && !/^(Std|Init|Lean)\b/.test(name)))).toEqual([])
  })
})
