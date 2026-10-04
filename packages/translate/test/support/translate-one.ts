import type { TsirConst, TsirExpr, TsirExternal, TsirFunction, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translate } from "../../src/translation.ts"
import type { DeclarationOutcome, Translation } from "../../src/translation.ts"

/** The one test helper through which a translator test builds its input (D-05 Decision 6): it wraps an expression, a
 * statement list, a function or a module into a synthetic module and calls `translate()`. Nothing else builds the
 * translator's internal state. */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const VOID: TsirType = { k: "void" }

/** The module path of the synthetic module, unless a test names another. */
export const ONE_PATH = "input.ts"
/** The name of the function an expression or a statement list is wrapped in. */
export const PROBE = "probe"

/** What surrounds the wrapped input. */
export interface OneOptions {
  /** The root namespace (default: the library default, `TsLeanCorpus`). */
  readonly root?: string
  /** The path of the synthetic module (default `input.ts`). */
  readonly path?: string
  /** The type declarations of the module. */
  readonly types?: readonly TsirTypeDecl[]
  /** The module's other functions (callees, siblings in a recursive group). */
  readonly functions?: readonly TsirFunction[]
  readonly constants?: readonly TsirConst[]
  readonly externals?: readonly TsirExternal[]
  /** Other modules of the same program. */
  readonly modules?: readonly TsirModule[]
  /** An expression or a statement list: the wrapped function's parameters, `l:<name>` of the given type. */
  readonly params?: Readonly<Record<string, TsirType>>
  /** An expression or a statement list: the wrapped function's result type (default: the expression's type; `void` for
   * a statement list). */
  readonly result?: TsirType
  /** An expression or a statement list: the wrapped function's declared thrown type. */
  readonly throws?: TsirType | null
}

export interface Translated {
  readonly translation: Translation
  /** The wrapped declaration's module, as a path. */
  readonly modulePath: string
  /** The text of the module's file (`translation.files`). */
  readonly text: string
  /** The outcome of the wrapped declaration (the probe function, or the named function/constant of a module). */
  readonly outcome: DeclarationOutcome
  /** The declaration's lines, sliced from the module file by `outcome.leanLine`. */
  readonly declarationText: string
  /** The body of an emitted function: its lines after `do`, de-indented by the `do` block's four spaces (what the
   * statement emitter produced), or the one line of an emitted constant after `:=`. Empty for a refusal. */
  readonly bodyLines: readonly string[]
}

export type OneInput =
  | { readonly expr: TsirExpr }
  | { readonly stmts: readonly TsirStmt[] }
  | { readonly fn: TsirFunction }
  | { readonly module: TsirModule }

/** An empty TSIR module with the given parts. */
export function moduleOf(path: string, parts: { readonly types?: readonly TsirTypeDecl[]; readonly functions?: readonly TsirFunction[]; readonly constants?: readonly TsirConst[]; readonly externals?: readonly TsirExternal[] } = {}): TsirModule {
  return {
    path,
    types: parts.types ?? [],
    functions: parts.functions ?? [],
    constants: parts.constants ?? [],
    externals: parts.externals ?? [],
    assumptions: [],
    diagnostics: [],
    project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
    dependencies: {},
    contentHash: "test",
  } as unknown as TsirModule
}

/** A TSIR function with the given parts (every other field is the neutral value). */
export function functionOf(path: string, name: string, parts: { readonly params?: Readonly<Record<string, TsirType>>; readonly result: TsirType; readonly body: readonly TsirStmt[]; readonly throws?: TsirType | null }): TsirFunction {
  const throws = parts.throws ?? null
  return {
    id: `v:${path}#${name}`,
    name,
    exported: true,
    typeParams: [],
    params: Object.entries(parts.params ?? {}).map(([param, type]) => ({ id: `l:${param}`, name: param, type })),
    result: parts.result,
    throws,
    effects: { throws: throws !== null, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null,
    body: parts.body,
    span: SPAN,
    specs: null,
  } as unknown as TsirFunction
}

/** Translate `input` (wrapped in a synthetic module) together with whatever `options` adds to the program. */
export function translateOne(input: OneInput, options: OneOptions = {}): Translated {
  const path = options.path ?? ONE_PATH
  const rootOption = options.root === undefined ? {} : { root: options.root }
  let probe: TsirFunction | TsirConst | undefined
  let mod: TsirModule
  if ("module" in input) {
    mod = input.module
  } else {
    const fn =
      "fn" in input
        ? input.fn
        : "expr" in input
          ? functionOf(path, PROBE, { params: options.params ?? {}, result: options.result ?? input.expr.type, throws: options.throws ?? null, body: [{ k: "return", value: input.expr } as unknown as TsirStmt] })
          : functionOf(path, PROBE, { params: options.params ?? {}, result: options.result ?? VOID, throws: options.throws ?? null, body: input.stmts })
    probe = fn
    mod = moduleOf(path, { types: options.types ?? [], functions: [fn, ...(options.functions ?? [])], constants: options.constants ?? [], externals: options.externals ?? [] })
  }
  const translation = translate([mod, ...(options.modules ?? [])], rootOption)
  if (translation.projectRefusals.length > 0) throw new Error(`translateOne: the project is refused: ${translation.projectRefusals.map((r) => `${r.code} ${r.message}`).join("; ")}`)
  const identity = translation.modules.get(mod.path)!
  const text = translation.files[identity.file]!
  const target = probe ?? mod.functions[0] ?? mod.constants[0]
  const outcome = target === undefined ? undefined : translation.declarations.get(target.id as string)
  if (outcome === undefined) return { translation, modulePath: mod.path, text, outcome: undefined as never, declarationText: "", bodyLines: [] }
  const declarationText = declarationLines(translation, outcome, text).join("\n")
  return { translation, modulePath: mod.path, text, outcome, declarationText, bodyLines: bodyOf(outcome, declarationText) }
}

/** The lines of `outcome` in its module's file: from `leanLine` to the line before the next declaration of the module
 * (or the end of the namespace block), without the blank lines and the `mutual` that open the next group. */
export function declarationLines(translation: Translation, outcome: DeclarationOutcome, text: string): readonly string[] {
  const lines = text.split("\n")
  const next = [...translation.declarations.values()]
    .filter((d) => d.module === outcome.module && d.leanLine > outcome.leanLine)
    .map((d) => d.leanLine)
  const namespaceEnd = lines.findIndex((l, i) => i >= outcome.leanLine && l.startsWith("end "))
  const stop = Math.min(...next.map((n) => n - 1), namespaceEnd === -1 ? lines.length : namespaceEnd)
  const slice = lines.slice(outcome.leanLine - 1, stop)
  while (slice.length > 1 && (slice[slice.length - 1] === "" || slice[slice.length - 1] === "mutual")) slice.pop()
  return slice
}

function bodyOf(outcome: DeclarationOutcome, declarationText: string): readonly string[] {
  if (outcome.status !== "emitted") return []
  const lines = declarationText.split("\n")
  if (outcome.kind === "constant") return [lines[0]!.replace(/^[^:]*:[^=]*:= /, "")]
  const at = lines.findIndex((l) => l.trim() === "do")
  if (at === -1) return lines.slice(1).map((l) => l.replace(/^ {2}/, ""))
  return lines
    .slice(at + 1)
    .filter((l) => l !== "partial_fixpoint")
    .map((l) => l.replace(/^ {4}/, ""))
}
