import type { TsirFunction, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { errorTypeName, programFacts, throwingFunctions } from "./funs.ts"
import type { DeclRefusal } from "./funs.ts"
import { currentLeanRoot, moduleNamespace, namespacePrefix } from "./layout.ts"
import { declName, leanName, leanType } from "./types.ts"
import type { TypeDecls } from "./types.ts"
import { declLeanName } from "./fresh-names.ts"
import { docCommentText, lineCommentText } from "./print.ts"

/* ------------------------------------------------------------------ *
 * Lean DRT oracles (T-P4-02, ADR-EL-014, EL-COMP-009 §7).
 *
 * For every translated module this emits `<Module>/Oracle.lean`: the
 * type-directed codecs between `tsl-value/0` and the module's Lean carriers
 * (one named codec pair per record and union declaration) and a dispatch
 * table from the TSIR declaration id (`v:<path>#<name>`) to an entry that
 * decodes the arguments, runs THE GENERATED DEFINITION ITSELF (no
 * `implemented_by` substitute, no re-implementation), and classifies the
 * `JsResult` (value / thrown / model failure / returned `none`) through the
 * runtime in `lean/TsLean/Oracle.lean`. `TsLeanCorpus/Oracle.lean` links
 * every module table into the one `tsl-oracle` executable.
 *
 * Codecs are named functions keyed on the TSIR declaration, not type-class
 * instances keyed on the Lean type: since T-P2-09-F4 two record
 * declarations of one structural shape are the SAME Lean type
 * (`abbrev Record_X := Shapes.Shape_…`) while their declared field orders —
 * which tsl-value/0 records carry (§4) — may differ, so an instance on the
 * Lean type could not know which order to emit.
 *
 * A function the oracle cannot faithfully serve is not dropped silently: its
 * table entry answers `{"error": "no oracle: <reason>"}`, and `oracleTable`
 * reports the reason (a type with no tsl-value/0 encoding — `null`,
 * `bigint`, function values — or a constant the translator refused).
 * ------------------------------------------------------------------ */

/** One dispatchable declaration, as the DRT harness sees it. */
export interface OracleEntry {
  /** The request key: the TSIR declaration id, `v:<module path>#<name>`. */
  readonly key: string
  readonly module: string
  readonly name: string
  readonly kind: "function" | "constant"
  readonly exported: boolean
  /** Parameter types (empty for a constant). */
  readonly params: readonly TsirType[]
  readonly result: TsirType
  /** The thrown type the oracle encodes a `{"throw"}` with: the declared
   * record, `null` for a function that cannot throw (run at `ε := Empty`),
   * or `"opaque"` when the thrown value is an uninterpreted `TslValue`. */
  readonly throws: TsirType | "opaque" | null
  /** The call closure reaches an unmodelled external: a returned `none` is
   * reported `{"none": "external"}` (else `{"none": "divergence"}`). */
  readonly reachesExternal: boolean
  /** Why this declaration has no oracle (its entry answers `{"error"}`). */
  readonly refused: string | null
}

class Refused extends Error {}

/** A Lean string literal for `s` (Lean escapes only; a lone surrogate has
 * no Lean `Char`, so it is refused). */
function leanStr(s: string): string {
  let out = '"'
  for (let i = 0; i < s.length; i += 1) {
    const u = s.charCodeAt(i)
    if (u >= 0xd800 && u <= 0xdbff) {
      const next = s.charCodeAt(i + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) throw new Refused(`the name ${JSON.stringify(s)} contains a lone surrogate`)
      out += s[i]! + s[i + 1]!
      i += 1
      continue
    }
    if (u >= 0xdc00 && u <= 0xdfff) throw new Refused(`the name ${JSON.stringify(s)} contains a lone surrogate`)
    const ch = s[i]!
    if (ch === '"') out += '\\"'
    else if (ch === "\\") out += "\\\\"
    else if (ch === "\n") out += "\\n"
    else if (ch === "\t") out += "\\t"
    else if (ch === "\r") out += "\\r"
    else if (u < 0x20 || u === 0x7f) out += `\\u${u.toString(16).padStart(4, "0")}`
    else out += ch
  }
  return `${out}"`
}

/** The module path of a TSIR type/value id (`t:apps/x.ts#N` → `apps/x.ts`). */
const modulePathOf = (id: string): string => id.slice(id.indexOf(":") + 1, id.indexOf("#"))

/** The oracle namespace of a module: `<Root>.Oracle.<PascalPath>`
 * (`TsLeanCorpus.Oracle.<PascalPath>` by default). */
export const oracleNamespace = (modulePath: string): string => `${currentLeanRoot()}.Oracle.${moduleNamespace(modulePath)}`

/** The Lean module that holds a module's oracle: `<Root>.<PascalPath>.Oracle`. */
export const oracleModule = (modulePath: string): string => `${namespacePrefix(modulePath)}.Oracle`

/** Every declaration of the program, by id (cross-module references). */
type ProgramDecls = ReadonlyMap<string, TsirTypeDecl>

interface CodecContext {
  readonly module: TsirModule
  readonly decls: ProgramDecls
  /** Aliases being expanded (an alias cycle through containers only is refused). */
  readonly aliases: readonly string[]
  /** Record/union declarations with no codec, and why (`refusedDeclarations`). */
  readonly refused: ReadonlyMap<string, string>
}

/** The fully qualified Lean name of a type declaration. */
function qualifiedDecl(decl: TsirTypeDecl): string {
  return `${namespacePrefix(modulePathOf(decl.id))}.${declName(decl.id, decl.k)}`
}

/** Lean type text of a TSIR type, every declaration name qualified. */
function qualifiedType(type: TsirType, decls: ProgramDecls): string {
  return leanType(type, {
    decls,
    err: "TsLean.TslValue",
    refLean: (id) => {
      const decl = decls.get(id)
      if (decl === undefined) throw new Refused(`type ${id} has no declaration`)
      return qualifiedDecl(decl)
    },
  })
}

/** The codec name of a record/union declaration, qualified by its module's
 * oracle namespace — also inside that namespace, like every reference the
 * translator emits (T-P2-55). */
function codecName(decl: TsirTypeDecl, dir: "enc" | "dec"): string {
  return `${oracleNamespace(modulePathOf(decl.id))}.${dir}_${declName(decl.id, decl.k)}`
}

const O = "TsLean.Oracle"

/** The `KeyKind` of a `Map`/`Set` key type. An enum or literal key type
 * admits its members only (T-P4-11): the kind alone would let a non-member
 * key (`"zz"` for `Set<"a" | "b">`) decode to a model value outside the type. */
function keyKind(type: TsirType, ctx: CodecContext): string {
  const t = resolveAlias(type, ctx)
  switch (t.k) {
    case "num": return `${O}.KeyKind.num`
    case "str": return `${O}.KeyKind.str`
    case "bool": return `${O}.KeyKind.bool`
    case "lit":
      if (typeof t.value === "string") return `(${O}.KeyKind.strIn [${leanStr(t.value)}])`
      if (typeof t.value === "number") return `(${O}.KeyKind.numIn [${numLiteral(t.value)}])`
      return `(${O}.KeyKind.boolIn [${t.value ? "true" : "false"}])`
    case "ref": {
      const decl = ctx.decls.get(t.decl)
      if (decl?.k === "enum") return `(${O}.KeyKind.strIn [${decl.members.map(leanStr).join(", ")}])`
      return `${O}.KeyKind.any`
    }
    default: return `${O}.KeyKind.any`
  }
}

function resolveAlias(type: TsirType, ctx: CodecContext): TsirType {
  let t = type
  const seen = new Set<string>()
  while (t.k === "ref") {
    const decl = ctx.decls.get(t.decl)
    if (decl?.k !== "alias" || seen.has(decl.id)) return t
    seen.add(decl.id)
    t = decl.target
  }
  return t
}

/** The Lean number literal image of a TS number literal (EL-COMP-006). */
function numLiteral(value: number): string {
  if (Number.isNaN(value)) return "TsLean.JsNum.nan"
  if (value === Infinity) return "TsLean.JsNum.posInf"
  if (value === -Infinity) return "TsLean.JsNum.negInf"
  if (Number.isInteger(value)) return `(TsLean.JsNum.int (${BigInt(value).toString()}))`
  return "TsLean.JsNum.frac"
}

/** `{ enc, dec }` Lean terms for a TSIR type: `enc : α → TslValue`,
 * `dec : TsLean.Oracle.Dec α`, where `α` is exactly `leanType(type)`. */
function codec(type: TsirType, ctx: CodecContext): { readonly enc: string; readonly dec: string } {
  switch (type.k) {
    case "num": return { enc: `${O}.encNum`, dec: `${O}.decNum` }
    case "str": return { enc: `${O}.encStr`, dec: `${O}.decStr` }
    case "bool": return { enc: `${O}.encBool`, dec: `${O}.decBool` }
    case "undef":
    case "void": return { enc: `${O}.encUnit`, dec: `${O}.decUnit` }
    case "null": throw new Refused("`null` is not a tsl-value/0 value (EL-COMP-009 §1)")
    case "bigint": throw new Refused("`bigint` has no tsl-value/0 encoding (EL-COMP-009 §1)")
    case "fn": throw new Refused("a function value cannot cross the oracle boundary")
    case "lit": {
      if (typeof type.value === "string") return { enc: `${O}.encStr`, dec: `(${O}.decLitStr ${leanStr(type.value)})` }
      if (typeof type.value === "number") return { enc: `${O}.encNum`, dec: `(${O}.decLitNum ${numLiteral(type.value)})` }
      return { enc: `${O}.encBool`, dec: `(${O}.decLitBool ${type.value ? "true" : "false"})` }
    }
    case "array": {
      const inner = codec(type.elem, ctx)
      return { enc: `(${O}.encList ${inner.enc})`, dec: `(${O}.decList ${inner.dec})` }
    }
    case "option": {
      if (type.none !== "undef") throw new Refused(`an option whose none is ${type.none} has no tsl-value/0 encoding (null is not a value, EL-COMP-009 §1)`)
      const inner = codec(type.some, ctx)
      return { enc: `(${O}.encOption ${inner.enc})`, dec: `(${O}.decOption ${inner.dec})` }
    }
    case "map": {
      const value = codec(type.value, ctx)
      return { enc: `(${O}.encMap ${value.enc})`, dec: `(${O}.decMap ${keyKind(type.key, ctx)} ${value.dec})` }
    }
    case "set": return { enc: `${O}.encSet`, dec: `(${O}.decSet ${keyKind(type.elem, ctx)})` }
    case "tuple": return tupleCodec(type, ctx)
    case "ref": {
      const decl = ctx.decls.get(type.decl)
      if (decl === undefined) throw new Refused(`type ${type.decl} has no declaration`)
      switch (decl.k) {
        case "record":
        case "union": {
          const why = ctx.refused.get(decl.id)
          if (why !== undefined) throw new Refused(`type ${decl.name} has no codec: ${why}`)
          return { enc: codecName(decl, "enc"), dec: codecName(decl, "dec") }
        }
        case "enum":
          return { enc: `${O}.encStr`, dec: `(${O}.decEnum [${decl.members.map(leanStr).join(", ")}])` }
        case "alias": {
          if (ctx.aliases.includes(decl.id)) throw new Refused(`type alias ${decl.name} is recursive through aliases only`)
          return codec(decl.target, { ...ctx, aliases: [...ctx.aliases, decl.id] })
        }
      }
      break
    }
    case "lib":
    case "opaque":
      return { enc: `${O}.encRaw`, dec: `${O}.decRaw` }
  }
  throw new Error(`ts-lean internal error: oracle codec for TSIR type ${JSON.stringify(type)}`)
}

/** A tuple is an array on the JS side and a nested product in Lean. */
function tupleCodec(type: Extract<TsirType, { k: "tuple" }>, ctx: CodecContext): { readonly enc: string; readonly dec: string } {
  const n = type.elems.length
  const lean = qualifiedType(type, ctx.decls)
  if (n === 0) {
    return {
      enc: `(fun (_ : Unit) => TsLean.TslValue.arr [])`,
      dec: `(fun v => match v with | .arr [] => .ok () | v => ${O}.malformed "an empty tuple" v : ${O}.Dec Unit)`,
    }
  }
  const parts = type.elems.map((e) => codec(e, ctx))
  const xs = parts.map((_, i) => `x${i}`)
  const ys = parts.map((_, i) => `y${i}`)
  const pattern = n === 1 ? "x0" : `(${xs.join(", ")})`
  const enc = `(fun ${n === 1 ? "(x0 : " + lean + ")" : `(${pattern} : ${lean})`} => TsLean.TslValue.arr [${parts.map((p, i) => `${p.enc} ${xs[i]}`).join(", ")}])`
  const binds = parts.map((p, i) => `let ${xs[i]} ← ${p.dec} ${ys[i]}`).join("; ")
  const dec = `(fun v => match v with | .arr [${ys.join(", ")}] => do ${binds}; pure ${n === 1 ? "x0" : `(${xs.join(", ")})`} | v => ${O}.malformed "a tuple of ${n}" v : ${O}.Dec ${lean})`
  return { enc, dec }
}

/** The codec definitions of one record or union declaration (throws
 * `Refused` when a field or variant has no codec). */
function declCodec(decl: Extract<TsirTypeDecl, { k: "record" | "union" }>, ctx: CodecContext): readonly string[] {
  const lean = qualifiedDecl(decl)
  const enc = `enc_${declName(decl.id, decl.k)}`
  const dec = `dec_${declName(decl.id, decl.k)}`
  if (decl.k === "record") {
    const fields = decl.fields.map((f, i) => {
      // `name?: T` and `name?: T | undefined` are both one `Option T` field
      // in Lean (emit.ts `structureLines`).
      let carried = f.type
      if (f.optional && f.type.k === "option") {
        if (f.type.none !== "undef") throw new Refused(`field ${f.name} is an option whose none is ${f.type.none}`)
        carried = f.type.some
      }
      return { f, c: codec(carried, ctx), local: `f${i}`, name: leanStr(f.name), proj: leanName(f.name) }
    })
    const encParts = fields.map(({ f, c, name, proj }) =>
      f.optional ? `${O}.optEnc ${name} ${c.enc} x.${proj}` : `[(${name}, ${c.enc} x.${proj})]`)
    return [
      `  /-- \`${docCommentText(decl.name)}\` → \`{rec}\` in declaration order (§4); an absent optional field stays absent. -/`,
      `  partial def ${enc} (${fields.length === 0 ? "_x" : "x"} : ${lean}) : TsLean.TslValue :=`,
      `    TsLean.TslValue.recV (${encParts.length === 0 ? "[]" : encParts.join(" ++ ")})`,
      `  /-- \`{rec}\` → \`${docCommentText(decl.name)}\`: declared fields only, required fields present. -/`,
      `  partial def ${dec} (v : TsLean.TslValue) : Except ${O}.DecodeError ${lean} := do`,
      `    let ${fields.length === 0 ? "_fields" : "fields"} ← ${O}.recFields [${fields.map((x) => x.name).join(", ")}] v`,
      ...fields.map(({ f, c, local, name }) => `    let ${local} ← ${f.optional ? `${O}.optField` : `${O}.reqField`} fields ${name} ${c.dec}`),
      `    pure ({ ${fields.map(({ local, proj }) => `${proj} := ${local}`).join(", ")} } : ${lean})`,
    ]
  }
  const variants = decl.variants.map((v) => {
    const record = ctx.decls.get(v.record)
    if (record === undefined) throw new Refused(`variant ${v.tag} of ${decl.name} has no record declaration`)
    const why = ctx.refused.get(record.id)
    if (why !== undefined) throw new Refused(`variant ${v.tag} of ${decl.name} has no codec: ${why}`)
    return { tag: leanStr(v.tag), ctor: leanName(v.tag), enc: codecName(record, "enc"), dec: codecName(record, "dec") }
  })
  return [
    `  /-- \`${docCommentText(decl.name)}\` → \`{variant: [tag, rec]}\` (§4; the tag is the constructor). -/`,
    `  partial def ${enc} : ${lean} → TsLean.TslValue`,
    ...variants.map((v) => `    | .${v.ctor} r => TsLean.TslValue.variant ${v.tag} (${v.enc} r)`),
    `  /-- \`{variant}\` → \`${docCommentText(decl.name)}\`: an undeclared tag is malformed. -/`,
    `  partial def ${dec} (v : TsLean.TslValue) : Except ${O}.DecodeError ${lean} :=`,
    `    match v with`,
    ...variants.map((v) => `    | .variant ${v.tag} r => ${lean}.${v.ctor} <$> ${v.dec} r`),
    `    | v => ${O}.malformed ${leanStr(`a variant of ${decl.name}`)} v`,
  ]
}

type CodecDecl = Extract<TsirTypeDecl, { k: "record" | "union" }>
const hasCodec = (d: TsirTypeDecl): d is CodecDecl => d.k === "record" || d.k === "union"

/** The record/union declarations of the program that get no codec, and
 * why: a field or variant with no tsl-value/0 encoding, closed over the
 * declarations that mention a refused one (a fixpoint, so a reference to a
 * refused declaration in another module is refused too). */
export function refusedDeclarations(modules: readonly TsirModule[]): ReadonlyMap<string, string> {
  const decls = programDecls(modules)
  const refused = new Map<string, string>()
  for (let changed = true; changed; ) {
    changed = false
    for (const mod of modules) {
      for (const decl of mod.types) {
        if (!hasCodec(decl) || refused.has(decl.id)) continue
        try {
          declCodec(decl, { module: mod, decls, aliases: [], refused })
        } catch (error) {
          if (!(error instanceof Refused)) throw error
          refused.set(decl.id, error.message)
          changed = true
        }
      }
    }
  }
  return refused
}

/** The named codecs of a module's record and union declarations: one
 * `mutual` block of `partial def`s (records and unions may be recursive and
 * mutually recursive; the codecs are runtime code, not proof objects). */
function declCodecLines(mod: TsirModule, ctx: CodecContext): readonly string[] {
  const defs: string[] = []
  const notes: string[] = []
  for (const decl of mod.types) {
    if (!hasCodec(decl)) continue
    const why = ctx.refused.get(decl.id)
    if (why !== undefined) {
      notes.push(`-- no codec for ${lineCommentText(decl.name)}: ${lineCommentText(why)}`)
      continue
    }
    defs.push(...declCodec(decl, ctx))
  }
  return defs.length === 0 ? notes : [...notes, "mutual", ...defs, "end"]
}

/** Every callee a function body references, with `extCall` presence. */
function scanBody(value: unknown, calls: Set<string>): boolean {
  if (value === null || typeof value !== "object") return false
  if (Array.isArray(value)) {
    let ext = false
    for (const item of value) ext = scanBody(item, calls) || ext
    return ext
  }
  const view = value as Record<string, unknown>
  let ext = view.k === "extCall"
  if (view.k === "call" && typeof view.callee === "string" && view.callee.startsWith("v:")) calls.add(view.callee)
  for (const child of Object.values(view)) ext = scanBody(child, calls) || ext
  return ext
}

/** The functions whose call closure (across modules) reaches an `extCall`. */
export function externalReach(modules: readonly TsirModule[]): ReadonlySet<string> {
  const direct = new Map<string, boolean>()
  const edges = new Map<string, Set<string>>()
  for (const mod of modules) {
    for (const fn of mod.functions) {
      const calls = new Set<string>()
      direct.set(fn.id, scanBody(fn.body, calls))
      edges.set(fn.id, calls)
    }
  }
  const reach = new Set([...direct].filter(([, ext]) => ext).map(([id]) => id))
  for (let changed = true; changed; ) {
    changed = false
    for (const [id, callees] of edges) {
      if (!reach.has(id) && [...callees].some((c) => reach.has(c))) {
        reach.add(id)
        changed = true
      }
    }
  }
  return reach
}

/** The declarations of a module the translator refused (no `def` to run):
 * the program's refusals (`programFacts`), which `emitFunctions` emits as
 * refusal lines, so the oracle never dispatches to a declaration that is not
 * in the Lean text. */
function translatorRefusals(mod: TsirModule, facts: Facts): ReadonlyMap<string, DeclRefusal> {
  const ids = new Set([...mod.functions, ...mod.constants].map((d) => d.id as string))
  return new Map([...facts.refusals].filter(([id]) => ids.has(id)))
}

/** The program facts the oracle agrees with the emission on. */
type Facts = ReturnType<typeof programFacts>

function programDecls(modules: readonly TsirModule[]): ProgramDecls {
  return new Map(modules.flatMap((m) => m.types.map((d) => [d.id as string, d] as const)))
}

/** The thrown type an oracle reports, from the emitter's error type. */
function thrownOf(fn: TsirFunction, mod: TsirModule, facts: Facts): TsirType | "opaque" | null {
  const decls: TypeDecls = new Map(mod.types.map((d) => [d.id as string, d]))
  const err = errorTypeName(fn, decls, throwingFunctions(mod, facts), facts.types)
  if (err === null) return null
  if (err === "TsLean.TslValue") return "opaque"
  return fn.throws
}

interface RenderedEntry {
  readonly entry: OracleEntry
  /** The Lean `def entry_<i>` lines (a refusal entry when `entry.refused`). */
  readonly lines: readonly string[]
}

function renderEntries(mod: TsirModule, ctx: CodecContext, reach: ReadonlySet<string>, facts: Facts): readonly RenderedEntry[] {
  const prefix = namespacePrefix(mod.path)
  const out: RenderedEntry[] = []
  const items = [
    ...mod.functions.map((fn) => ({ kind: "function" as const, id: fn.id as string, fn })),
    ...mod.constants.map((c) => ({ kind: "constant" as const, id: c.id as string, c })),
  ].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const refusals = translatorRefusals(mod, facts)
  const translatorRefused = (id: string): void => {
    const refusal = refusals.get(id)
    if (refusal !== undefined) throw new Refused(`the translator refused it (${refusal.code}: ${refusal.detail})`)
  }
  items.forEach((item, index) => {
    const name = `entry_${index}`
    const refusal = (reason: string): string[] => [
      `/-- \`${docCommentText(item.id)}\`: no oracle — ${docCommentText(reason)} -/`,
      `def ${name} : ${O}.Entry := fun _ => .error ${leanStr(`no oracle for ${item.id}: ${reason}`)}`,
    ]
    if (item.kind === "constant") {
      const c = item.c
      const base: OracleEntry = { key: item.id, module: mod.path, name: c.name, kind: "constant", exported: c.exported, params: [], result: c.type, throws: null, reachesExternal: false, refused: null }
      try {
        translatorRefused(item.id)
        const r = codec(c.type, ctx)
        out.push({
          entry: base,
          lines: [
            `/-- \`${docCommentText(item.id)}\` (a module constant). -/`,
            `def ${name} : ${O}.Entry`,
            `  | [] => .ok (${r.enc} ${prefix}.${declLeanName(c.name)})`,
            `  | args => ${O}.arity 0 args`,
          ],
        })
      } catch (error) {
        if (!(error instanceof Refused)) throw error
        out.push({ entry: { ...base, refused: error.message }, lines: refusal(error.message) })
      }
      return
    }
    const fn = item.fn
    const thrown = thrownOf(fn, mod, facts)
    const base: OracleEntry = {
      key: item.id, module: mod.path, name: fn.name, kind: "function", exported: fn.exported,
      params: fn.params.map((p) => p.type), result: fn.result, throws: thrown, reachesExternal: reach.has(fn.id), refused: null,
    }
    try {
      translatorRefused(item.id)
      const params = fn.params.map((p) => codec(p.type, ctx))
      const result = codec(fn.result, ctx)
      const encErr = thrown === null ? `${O}.encEmpty` : thrown === "opaque" ? `${O}.encRaw` : codec(thrown, ctx).enc
      const args = params.map((_, i) => `a${i}`)
      const call = `${prefix}.${declLeanName(fn.name)}${thrown === null ? " (ε := Empty)" : ""}${params.map((_, i) => ` x${i}`).join("")}`
      out.push({
        entry: base,
        lines: [
          `/-- \`${docCommentText(item.id)}\`. -/`,
          `def ${name} : ${O}.Entry`,
          `  | [${args.join(", ")}] => ${O}.runDecoded do`,
          ...params.map((p, i) => `      let x${i} ← ${p.dec} a${i}`),
          `      pure (${O}.observe ${result.enc} ${encErr} ${reach.has(fn.id) ? "true" : "false"} (${call}))`,
          `  | args => ${O}.arity ${params.length} args`,
        ],
      })
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      out.push({ entry: { ...base, refused: error.message }, lines: refusal(error.message) })
    }
  })
  return out
}

export interface ModuleOracle {
  /** The Lean module name (`TsLeanCorpus.<PascalPath>.Oracle`). */
  readonly module: string
  /** Import lines (the runtime and the modules whose definitions/codecs it uses). */
  readonly imports: readonly string[]
  /** The namespace-wrapped body (no imports), so tests can inline it. */
  readonly body: string
  readonly entries: readonly OracleEntry[]
  /** The modules whose oracles (codecs) this one imports. */
  readonly foreign: readonly string[]
}

/** Record/union declarations owned by other modules that a type mentions
 * (their codecs live in the owners' oracles), through aliases. */
function foreignCodecOwners(type: TsirType, ctx: CodecContext, out: Set<string>, seen: Set<string> = new Set()): void {
  JSON.stringify(type, (_k, v: unknown) => {
    if (v !== null && typeof v === "object" && (v as { k?: unknown }).k === "ref") {
      const id = String((v as { decl: unknown }).decl)
      const decl = ctx.decls.get(id)
      if (decl === undefined || seen.has(id)) return v
      seen.add(id)
      if (decl.k === "alias") foreignCodecOwners(decl.target, ctx, out, seen)
      else if (hasCodec(decl) && modulePathOf(id) !== ctx.module.path) out.add(modulePathOf(id))
    }
    return v
  })
}

/** The Lean decoder term (`TsLean.Oracle.Dec α`) the oracle of `mod` uses for
 * an argument of `type`: exposed so the decoders can be compared with
 * `encodingInhabits` (T-P4-11) without generating a whole module. */
export function argumentDecoder(type: TsirType, mod: TsirModule, modules: readonly TsirModule[]): string {
  return codec(type, { module: mod, decls: programDecls(modules), aliases: [], refused: refusedDeclarations(modules) }).dec
}

/** The oracle of one module: its codecs and dispatch entries. */
export function renderModuleOracle(mod: TsirModule, modules: readonly TsirModule[], refused: ReadonlyMap<string, string> = refusedDeclarations(modules), facts: Facts = programFacts(modules)): ModuleOracle {
  const ctx: CodecContext = { module: mod, decls: programDecls(modules), aliases: [], refused }
  const reach = externalReach(modules)
  const ns = oracleNamespace(mod.path)
  const codecs = declCodecLines(mod, ctx)
  const entries = renderEntries(mod, ctx, reach, facts)
  const foreign = new Set<string>()
  for (const e of entries) {
    if (e.entry.refused !== null) continue
    for (const t of [...e.entry.params, e.entry.result]) foreignCodecOwners(t, ctx, foreign)
    if (e.entry.throws !== null && e.entry.throws !== "opaque") foreignCodecOwners(e.entry.throws, ctx, foreign)
  }
  for (const d of mod.types) {
    if (refused.has(d.id)) continue
    if (d.k === "record") for (const f of d.fields) foreignCodecOwners(f.type, ctx, foreign)
    if (d.k === "union") for (const v of d.variants) foreignCodecOwners({ k: "ref", decl: v.record }, ctx, foreign)
  }
  const imports = [
    "import TsLean.Oracle",
    `import ${namespacePrefix(mod.path)}`,
    ...[...foreign].sort().map((m) => `import ${oracleModule(m)}`),
  ]
  const body = [
    `/-! DRT oracle for \`${mod.path}\` (T-P4-02, EL-COMP-009 §7). Generated by`,
    "`scripts/gen-corpus-lean.mjs` (`packages/translate/src/oracle.ts`); do not edit. -/",
    "",
    `namespace ${ns}`,
    "",
    ...codecs,
    ...(codecs.length === 0 ? [] : [""]),
    ...entries.flatMap((e) => e.lines),
    "",
    "/-- The module's dispatch table, keyed by TSIR declaration id. -/",
    `def table : List (String × ${O}.Entry) := [`,
    ...entries.map((e, i) => `  (${leanStr(e.entry.key)}, entry_${i})${i + 1 < entries.length ? "," : ""}`),
    "]",
    "",
    `end ${ns}`,
  ].join("\n")
  return { module: oracleModule(mod.path), imports, body, entries: entries.map((e) => e.entry), foreign: [...foreign].sort() }
}

/** The `tsl-oracle` root: every module table, the lookup and `main`. */
export function renderOracleRoot(oracles: readonly ModuleOracle[], modulePaths: readonly string[]): { readonly imports: readonly string[]; readonly body: string } {
  const tables = modulePaths.map((p) => `${oracleNamespace(p)}.table`)
  return {
    imports: ["import TsLean.Oracle", ...oracles.map((o) => `import ${o.module}`)],
    body: [
      "/-! The `tsl-oracle` executable (T-P4-02, EL-COMP-009 §7): one process answers",
      "`{\"fn\": \"v:<module>#<name>\", \"args\": [tsl-value, …]}` lines on stdin with one",
      "outcome line each on stdout. Generated by `scripts/gen-corpus-lean.mjs`; do not edit. -/",
      "",
      `namespace ${currentLeanRoot()}.Oracle`,
      "",
      "/-- Every module's dispatch table. -/",
      `def table : List (String × TsLean.Oracle.Entry) :=${tables.length === 0 ? " []" : ""}`,
      ...tables.map((t, i) => `  ${i === 0 ? "" : "++ "}${t}`),
      "",
      "/-- The entry for a TSIR declaration id. -/",
      "def lookup (fn : String) : Option TsLean.Oracle.Entry := table.lookup fn",
      "",
      `end ${currentLeanRoot()}.Oracle`,
      "",
      "/-- Serve oracle requests until end of input. -/",
      `def main : IO Unit := TsLean.Oracle.serve ${currentLeanRoot()}.Oracle.lookup`,
    ].join("\n"),
  }
}

/** The oracle Lean files for a set of translated modules, keyed by their
 * path relative to `lean/TsLeanCorpus` (`<Module>/Oracle.lean`, `Oracle.lean`),
 * plus the dispatch table the DRT harness uses. Deterministic: modules and
 * entries are ordered by path/id. */
export function oracleFiles(modules: readonly TsirModule[]): { readonly files: Readonly<Record<string, string>>; readonly table: readonly OracleEntry[] } {
  const ordered = [...modules].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  const files: Record<string, string> = {}
  const oracles: ModuleOracle[] = []
  const paths: string[] = []
  const refused = refusedDeclarations(ordered)
  const facts = programFacts(ordered)
  // A module gets an oracle when it has something to dispatch, or when
  // another oracle imports its record/union codecs (closed transitively).
  const byPath = new Map(ordered.map((m) => [m.path as string, m]))
  const rendered = new Map<string, ModuleOracle>()
  const pending = ordered.filter((m) => m.functions.length > 0 || m.constants.length > 0).map((m) => m.path as string)
  while (pending.length > 0) {
    const path = pending.pop()!
    if (rendered.has(path)) continue
    const oracle = renderModuleOracle(byPath.get(path)!, ordered, refused, facts)
    rendered.set(path, oracle)
    pending.push(...oracle.foreign.filter((f) => byPath.has(f)))
  }
  for (const mod of ordered) {
    const oracle = rendered.get(mod.path)
    if (oracle === undefined) continue
    oracles.push(oracle)
    paths.push(mod.path)
    const rel = `${moduleNamespace(mod.path).split(".").join("/")}/Oracle.lean`
    files[rel] = `${oracle.imports.join("\n")}\n\n${oracle.body}\n`
  }
  const root = renderOracleRoot(oracles, paths)
  files["Oracle.lean"] = `${root.imports.join("\n")}\n\n${root.body}\n`
  return { files, table: oracles.flatMap((o) => o.entries) }
}

/** The DRT dispatch table of a program (every function and constant, with
 * the reason when it has no oracle). */
export function oracleTable(modules: readonly TsirModule[]): readonly OracleEntry[] {
  return oracleFiles(modules).table
}
