import type { TsirFunction, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { EFFECT_MODEL, absentAt, isNeverType, mentionsEffect } from "./types.ts"
import { codecView, CodecRefused, leanCodec, noCodecReason, withWork } from "./codec.ts"
import type { CodecView } from "./codec.ts"
import { errorTypeOf } from "./funs.ts"
import { backwardModeOf } from "./backward-mode.ts"
import { indexProgram, programReadsLocalTime, referencedTypes, ZONE_VARIABLE } from "./program.ts"
import type { Linked, ProgramIndex } from "./program.ts"
import { exportNameOf, idModule, recordOf, typeTable, unaliased } from "@ts-lean/tsir"
import { leanNames } from "./lean-names.ts"
import type { LeanNames } from "./lean-names.ts"
import { blamed, endingAt } from "./defects.ts"
import { docCommentText, isWellFormedUtf16, leanStringLiteral, shownLiteral, shownText } from "./print.ts"
import { projName } from "./names.ts"
import { isStructure } from "./tuple-forms.ts"

/* ------------------------------------------------------------------ *
 * Lean DRT oracles (T-P4-02, ADR-EL-014, EL-COMP-009 §7).
 *
 * For every translated module that has a function or a constant this emits
 * `<Module>/Oracle.lean`: a dispatch table from the TSIR declaration id
 * (`v:<path>#<name>`) to an entry that decodes the arguments, runs THE
 * GENERATED DEFINITION ITSELF (no `implemented_by` substitute, no
 * re-implementation), and classifies the `JsResult` (value / thrown / model
 * failure / returned `none`) through the runtime in `lean/TsLean/Oracle.lean`.
 * `TsLeanCorpus/Oracle.lean` links every module table into the one
 * `tsl-oracle` executable.
 *
 * The type-directed codecs between `tsl-value/0` and the module's Lean
 * carriers are NOT defined here (T-VAL-05): `codec.ts` renders each type's
 * value form (`ValueCodec.form`) to `TsLean.Oracle` combinator terms, and the
 * record and union codecs are named functions in the declaring module's own
 * file (`<Module>.Codec.enc_<decl>` / `dec_<decl>`, keyed on the TSIR
 * declaration, not type-class instances keyed on the Lean type: since
 * T-P2-09-F4 two record declarations of one structural shape are the SAME
 * Lean type while their declared field orders may differ). Thrown values
 * under the opaque carrier use the same terms.
 *
 * A function the oracle cannot faithfully serve is not dropped silently: its
 * table entry answers `{"error": "no oracle: <reason>"}`, and `translate().oracle`
 * reports the reason (a type with no tsl-value/0 encoding — `null`,
 * `bigint`, function values — or a constant the translator refused).
 * ------------------------------------------------------------------ */

/** One dispatchable declaration, as the DRT harness sees it. */
export interface OracleEntry {
  /** The request key: the TSIR declaration id, `v:<module path>#<name>`. */
  readonly key: string
  readonly module: string
  readonly name: string
  /** The module export a caller outside the module (Node, in DRT) calls it by: the generic's for a monomorphized
   * instance (`TsirFunction.instanceOf`, `tsir/0.11`, T-P4-17: the instance `f__<key>` is not exported, its generic `f`
   * is, and type arguments are erased), `default` for a plain function the module exports as its default export
   * (`TsirFunction.defaultExport`, `tsir/0.12`, T-P4-18: `export default function f` exports no `f`), else `name`
   * (`exportNameOf`). */
  readonly exportName: string
  readonly kind: "function" | "constant"
  /** A caller outside the module (Node, in DRT) can call it: as the module export `exportName`, or, for a member of a class
   * (`Class.member`, T-P6-09), through the exported class. A method or a get accessor needs an object, so its entry over a
   * given `self` is not exported; the one with {@link made} is (T-P6-610). */
  readonly exported: boolean
  /** The entry calls a member on an object that the constructor of its class makes (T-P6-610). The first `args` parameters are
   * those of the constructor, the others those of the member after `self`; `rest`: the last of the constructor's is a rest
   * list. `member`: the declaration it calls, which has an entry of its own under that key. `filled` (T-P6-659): `new` gives the fields of the
   * class no values, so the first parameter is a record of it, and the object has these keys, in this order. */
  readonly made?: { readonly member: string; readonly args: number; readonly rest?: true; readonly filled?: readonly string[] }
  /** The types of the arguments that a request holds (empty for a constant): the parameter types, but for a function the type of
   * its answers ({@link callbacks}). */
  readonly params: readonly TsirType[]
  /** The parameters that are functions (T-P6-610). A function has no form, so a request holds its answers, and both sides call
   * the function that gives them. */
  readonly callbacks?: readonly OracleCallback[]
  readonly result: TsirType
  /** The thrown type the oracle encodes a `{"throw"}` with: the declared
   * record, `null` for a function that cannot throw (run at `ε := Empty`),
   * or `"opaque"` when the thrown value is an uninterpreted `TslValue`. */
  readonly throws: TsirType | "opaque" | null
  /** The parameter indices whose post-state the entry answers (`{"okPost"}` / `{"throwPost"}`, T-RUN-06): the mutated
   * parameters of a backward-mode declaration (T-OUT-03), in parameter order. Empty for a forward declaration, a
   * constant and a refused entry. The DRT harness compares them with the effect summary's `mutatesParams`. */
  readonly post: readonly number[]
  /** The call closure reaches an unmodelled external: a returned `none` is
   * reported `{"none": "external"}` (else `{"none": "divergence"}`). */
  readonly reachesExternal: boolean
  /** Why this declaration has no oracle (its entry answers `{"error"}`). */
  readonly refused: string | null
  /** Present when the declaration's result (a constant's type) is an `Effect<A, E, R>` and the entry answers its RUN
   * (T-P5-14, EL-COMP-009 §7.6): the request carries one more argument after `params`, the services script, and the
   * answer is `{"success"}` / `{"failure"}` / `{"defect"}` / `{"unscripted"}` (or `{"throw"}` when the call throws
   * before an Effect exists). Absent for every other entry. */
  readonly effect?: OracleEffect
  /** Present when the program reads local time (realm.8, T-P6-54; `programReadsLocalTime`): the oracle is parametric in
   * the zone and its `main` instantiates it from `TSL_ZONE` (UTC when unset), while Node answers in the process's zone,
   * so a DRT run must state its zone or run in UTC (`zonelessProblem` in `@ts-lean/drt`). Absent: no zone is read. */
  readonly readsLocalTime?: true
  /** Present when the declaration's run can read the host clock (T-P6-60, H-18; `ProgramIndex.clockReaders`): the oracle
   * runs it with one fixed clock (`TsLean.JsDate.Clock.epoch`), whose reads are not Node's, so the DRT compares only the
   * cases whose run in Node reads no clock and excludes the others (EL-COMP-009 §8.1). Absent: no clock is read. */
  readonly readsClock?: true
}

/** A parameter that is a function, and how its answers are read (T-P6-610). */
export interface OracleCallback {
  readonly param: number
  /** How many arguments its type shows; `null` for a rest list. */
  readonly arity: number | null
  /** The types of the arguments, `null` for one with no codec, which decides nothing. The argument of the request is then three answers and a text, and
   * one number of the text and these arguments picks one (`TsLean.Oracle.callback`). `null`: there is no argument to go by, or no answer that the model
   * sees, and the argument of the request is the one answer. */
  readonly takes: readonly (TsirType | null)[] | null
  /** The type gives no value (`void`): the number that the request holds is what the function gives in Node all the same. */
  readonly drops: boolean
  /** The parameter may be `undefined`. */
  readonly optional: boolean
  /** It is given an object, which it could keep and write. */
  readonly objects: boolean
  /** What the function can write of the objects it is given: a list that is not `readonly`, or a field of a record that is a number, a string or
   * a boolean (the TSIR does not say that a field is `readonly`). */
  readonly writes: readonly { readonly arg: number; readonly field?: string }[]
}

/** The oracle refusal of an Effect function that reads the clock before its Effect exists (T-P6-60). */
export const EFFECT_CLOCK = "an Effect function that reads the host clock has no oracle: the DRT's Effect run does not observe clock reads, so it could not exclude the cases that reach one (T-P6-60)"

/** The Effect channels and the services record of an answered Effect entry (T-P5-14): what the DRT samples stub replies
 * from (an operation's `success`/`failure` channels) and the order the services script binds the ports in. */
export interface OracleEffect {
  /** The success channel `A` (`never`: the run cannot succeed). */
  readonly success: TsirType
  /** The typed failure channel `E` (`never`: the run cannot fail typed). */
  readonly failure: TsirType
  /** The ports of `R`, by key, in the services record's field order (empty when `R` is `never`). */
  readonly ports: readonly OraclePort[]
}

/** One port of the services record: its key, its operations and its data (non-function) fields. */
export interface OraclePort {
  readonly key: string
  readonly ops: readonly OraclePortOp[]
  /** The port's data fields and optional fields (T-P5-21, EL-COMP-009 §7.6), in the operations record's field order. */
  readonly data: readonly OraclePortData[]
}

/** A field of a port's operations record that is no required operation (T-P5-21, EL-COMP-009 §7.6). An optional field
 * (`optional: true`, a data field or an operation) is absent on both sides: the oracle's `R` holds `none`, no Node stub
 * binds it, and the services script carries no value for it. A required data field takes its value from the services
 * script (the port's record carries it under the field's name): the oracle decodes it at `type`, the Node stub binds the
 * same value decoded by the codec. */
export interface OraclePortData {
  readonly name: string
  readonly type: TsirType
  readonly optional: boolean
}

/** One operation of a port: `(…params) => Effect<success, failure>` (its requirement is `never`). */
export interface OraclePortOp {
  readonly name: string
  readonly params: readonly TsirType[]
  readonly success: TsirType
  readonly failure: TsirType
}

/** The first parameter of a member is the object it is called on, or looks like it: the TSIR does not tell a static method
 * whose first parameter is named `self` and has the type of its class from a method. Node knows which it is, and either
 * gets an object that the constructor made (T-P6-610). */
const takesObject = (fn: TsirFunction, module: string): boolean => {
  const name = classOf(fn)
  const [self] = fn.params
  return name !== undefined && fn.name !== `${name}.constructor` && self?.id === "l:self" && self.type.k === "ref" && self.type.decl === `t:${module}#${name}`
}

/** The class that `fn` is a member of (T-P6-09): the front end names a member `Class.member`, and no module function has a dot in its name. */
const classOf = (fn: TsirFunction): string | undefined => (fn.name.includes(".") ? fn.name.slice(0, fn.name.indexOf(".")) : undefined)

/** The key of the entry that calls the member `key` on an object that its constructor makes, or whose fields are filled. No declaration has such a key. */
const madeKey = (key: string): string => `${key} on a new object`

/** What the oracle reads of a translation: the program, the linked refusals and the names. */
export interface OracleView {
  readonly index: ProgramIndex
  readonly linked: Linked
  readonly lean: LeanNames
}

/** The longest list that Lean takes as a pattern in brackets (4.34.0). */
const BRACKET_PATTERN = 32

/** The most arguments an entry reads: the time Lean takes for the pattern grows with the square of their number, 8 s for 200. */
const ENTRY_ARGUMENTS = 200

/** The pattern of a list of `names`. */
function listPattern(names: readonly string[]): string {
  if (names.length > ENTRY_ARGUMENTS) throw new Refused(`it has ${names.length} arguments, more than the ${ENTRY_ARGUMENTS} that an entry reads`)
  return names.length <= BRACKET_PATTERN ? `[${names.join(", ")}]` : `(${names.join(" :: ")} :: [])`
}

class Refused extends Error {
  constructor(reason: string) {
    super(shownText(reason))
  }
}

/** The Lean text of a name that a request or an answer has: Lean compares it, so one with a lone surrogate has no form. */
function wireName(name: string): string {
  if (!isWellFormedUtf16(name)) throw new Refused(`the name ${JSON.stringify(name)} contains a lone surrogate`)
  return leanStringLiteral(name)
}

/** What rendering one module's entries reads. */
interface OracleCtx {
  readonly module: TsirModule
  readonly view: CodecView
}

/** The module path of a TSIR type id (`t:apps/x.ts#N` → `apps/x.ts`). */
const ownerPath = (id: string): string => {
  const path = idModule(id)
  if (path === undefined) throw new Error(`ts-lean internal error: ${id} is not a declaration id`)
  return path
}

const O = "TsLean.Oracle"
/** The Effect half of the oracle runtime (T-P5-14): an adapter-side module, so the core `TsLean.Oracle` never imports
 * `TsLean.Lib.Effect` (INV-EL-021). A module oracle with an Effect entry imports it. */
const EO = "TsLean.Lib.EffectOracle"

export { UNKNOWN_NO_CODEC, UNKNOWN_THROWN } from "./codec.ts"

/** `{ enc, dec }` Lean terms for a TSIR type, from its value form (`noCodecReason`, then `ValueCodec.form`, decide; `leanCodec` renders). */
function codecOf(type: TsirType, ctx: OracleCtx): { readonly enc: string; readonly dec: string } {
  const why = noCodecReason(type)
  if (why !== undefined) throw new Refused(why)
  const outcome = ctx.view.codec.form(type)
  if ("refused" in outcome) throw new Refused(outcome.refused)
  try {
    return leanCodec(outcome.form, ctx.view)
  } catch (error) {
    if (error instanceof CodecRefused) throw new Refused(error.message)
    throw error
  }
}

/** The oracle refusal of an Effect `Option` or `Result` value anywhere but as a whole channel of an Effect entry's run
 * (T-P5-18, EL-COMP-009 §7.6): inside another value, or on a port operation's channel. */
export const EFFECT_DATA_NO_CODEC = "an Effect `Option`/`Result` value has a wire form only as a whole success or failure channel of an Effect run, or nested directly in one (EL-COMP-009 §7.6, T-P5-18): inside another value it has no tsl-value/0 codec, and on a port operation's channel a scripted reply would reach the program as a plain record, not as an `Option`/`Result` instance"

/** The library models of an Effect `Option` and `Result` (EL-COMP-011 §4, §10). */
const OPTION_MODEL = "pkg:effect/Option#Option"
const RESULT_MODEL = "pkg:effect/Result#Result"

/** The channels of an `Effect<A, E, R>` type (through aliases), or `undefined`. */
function effectChannelsOf(type: TsirType, ctx: OracleCtx): { readonly A: TsirType; readonly E: TsirType; readonly R: TsirType } | undefined {
  const t = unaliased(type, ctx.view.decls)
  if (t.k !== "lib" || t.model !== EFFECT_MODEL || t.args.length !== 3) return undefined
  const [A, E, R] = t.args as readonly [TsirType, TsirType, TsirType]
  return { A, E, R }
}

/** The codec of a port operation's channel: a `never` channel has the empty carrier (no value is encoded, no reply
 * decodes); a channel that holds an Effect adapter value (`Option`, `Result`) has none (a scripted reply is a plain
 * record on Node, `EFFECT_DATA_NO_CODEC`). */
function channelCodec(type: TsirType, what: string, ctx: OracleCtx): { readonly enc: string; readonly dec: string } {
  if (isNeverType(type)) return { enc: `${O}.encEmpty`, dec: `(${O}.decNever ${shownLiteral(what)})` }
  if (mentionsEffect(type)) throw new Refused(`the ${what} channel: ${EFFECT_DATA_NO_CODEC}`)
  try {
    return codecOf(type, ctx)
  } catch (error) {
    if (error instanceof Refused) throw new Refused(`the ${what} channel: ${error.message}`)
    throw error
  }
}

/** The encoder of an Effect entry's success or failure channel (T-P5-18, EL-COMP-009 §7.6): an Effect `Option` or
 * `Result` (through aliases, and nested directly in one another) is the tagged record the Node runner reads it as
 * (`TsLean.Lib.EffectOracle.encOption` / `encResult`), its payloads at their own channel encoders; any other type is
 * `channelCodec`'s. */
function channelEnc(type: TsirType, what: string, ctx: OracleCtx): string {
  const t = unaliased(type, ctx.view.decls)
  if (t.k === "lib" && t.model === OPTION_MODEL && t.args.length === 1) return `(${EO}.encOption ${channelEnc(t.args[0]!, what, ctx)})`
  if (t.k === "lib" && t.model === RESULT_MODEL && t.args.length === 2) {
    const [a, e] = t.args as readonly [TsirType, TsirType]
    return `(${EO}.encResult ${channelEnc(e, what, ctx)} ${channelEnc(a, what, ctx)})`
  }
  return channelCodec(type, what, ctx).enc
}

/** The ports of a services record `R` (EL-COMP-011 §5, §10: one field per port key, each an operations record whose
 * operations return `Effect<A, E>` with no requirement of their own). Refused for any other shape: the oracle could
 * not build a pure `R` the Node stubs agree with. */
function portsOf(R: TsirType, ctx: OracleCtx): { readonly ports: readonly OraclePort[]; readonly record: string | null } {
  if (isNeverType(R)) return { ports: [], record: null }
  const services = recordOf(R, ctx.view.decls)
  if (services === undefined) throw new Refused("the requirement `R` is not a services record (EL-COMP-011 §10)")
  const ports = services.fields.map((field): OraclePort => {
    if (field.optional) throw new Refused(`the port \`${field.name}\` is optional: the stubs bind every port of \`R\``)
    const port = recordOf(field.type, ctx.view.decls)
    if (port === undefined) throw new Refused(`the port \`${field.name}\` is not an operations record (EL-COMP-011 §5)`)
    const ops: OraclePortOp[] = []
    const data: OraclePortData[] = []
    for (const op of port.fields) {
      const fn = unaliased(op.type, ctx.view.decls)
      // T-P5-21: an optional field is absent on both sides (`none`, no stub binds it); a required data field is a value
      // of the services script (EL-COMP-009 §7.6). Only a required function is an operation a stub answers.
      if (op.optional || fn.k !== "fn") {
        data.push({ name: op.name, type: op.type, optional: op.optional })
        continue
      }
      const where = `the operation \`${field.name}.${op.name}\``
      if (fn.rest === true) throw new Refused(`${where} has a rest parameter`)
      const channels = effectChannelsOf(fn.result, ctx)
      if (channels === undefined) throw new Refused(`${where} does not return an \`Effect\` (a stub answers one)`)
      if (!isNeverType(channels.R)) throw new Refused(`${where} has a requirement of its own`)
      ops.push({ name: op.name, params: fn.params, success: channels.A, failure: channels.E })
    }
    return { key: field.name, ops, data }
  })
  return { ports, record: ctx.view.names.ref(services.id as string, "record") }
}

/** The Lean lines of an Effect entry (T-P5-14, EL-COMP-009 §7.6): decode the arguments and the services script, build
 * the pure `R` of the script, and classify the run with `observeEffect`. `call` is the generated declaration applied to
 * the decoded arguments (`x<i>`), a `JsResult` of the `EffM`. */
function effectEntryLines(name: string, args: readonly { readonly dec: string }[], channels: { readonly A: TsirType; readonly E: TsirType; readonly R: TsirType }, encErr: string, external: string, call: string, ctx: OracleCtx): { readonly lines: readonly string[]; readonly effect: OracleEffect } {
  const success = channelEnc(channels.A, "success", ctx)
  const failure = channelEnc(channels.E, "failure", ctx)
  const { ports, record } = portsOf(channels.R, ctx)
  const scripts: string[] = []
  const portTerms: string[] = []
  ports.forEach((port, p) => {
    const required = port.data.filter((d) => !d.optional)
    // Every name of the port is asked here, before a later line writes it.
    scripts.push(`      let port${p} ← ${EO}.decPort services ${wireName(port.key)} [${[...port.ops, ...required].map((o) => wireName(o.name)).join(", ")}]`)
    // A data field (T-P5-21): a required one is decoded from the port's record of the services script at its own type
    // (the Node stub binds the same value); an optional one is `none` (absent on Node: no stub binds it).
    const dataTerms = port.data.map((d, i) => {
      if (d.optional) return `${projName(d.name)} := ${absentAt(d)}`
      let dec: string
      try {
        dec = codecOf(d.type, ctx).dec
      } catch (error) {
        if (error instanceof Refused) throw new Refused(`the data field \`${port.key}.${d.name}\`: ${error.message}`)
        throw error
      }
      scripts.push(`      let data${p}_${i} ← ${O}.reqField port${p} ${leanStringLiteral(d.name)} ${dec}`)
      return `${projName(d.name)} := data${p}_${i}`
    })
    const opTerms = port.ops.map((op, o) => {
      const where = `the operation \`${port.key}.${op.name}\``
      const params = op.params.map((t) => {
        try {
          return codecOf(t, ctx)
        } catch (error) {
          if (error instanceof Refused) throw new Refused(`${where}: ${error.message}`)
          throw error
        }
      })
      const opSuccess = channelCodec(op.success, `${port.key}.${op.name} success`, ctx)
      const opFailure = channelCodec(op.failure, `${port.key}.${op.name} failure`, ctx)
      const vs = params.map((_, i) => `v${i}`)
      const canon = params.length === 0
        ? `(fun vs => match vs with | [] => pure [] | vs => ${EO}.argCount 0 vs)`
        : `(fun vs => match vs with | ${listPattern(vs)} => do ${params.map((c, i) => `let y${i} ← ${c.dec} v${i}; `).join("")}pure [${params.map((c, i) => `${c.enc} y${i}`).join(", ")}] | vs => ${EO}.argCount ${params.length} vs)`
      const script = `script${p}_${o}`
      scripts.push(`      let ${script} ← ${O}.reqField port${p} ${leanStringLiteral(op.name)} (${EO}.decOpScript ${canon} ${opFailure.dec} ${opSuccess.dec})`)
      const ys = params.length === 0 ? ["_"] : params.map((_, i) => `y${i}`)
      return `${projName(op.name)} := fun ${ys.join(" ")} => ${EO}.callOp ${leanStringLiteral(port.key)} ${leanStringLiteral(op.name)} [${params.map((c, i) => `${c.enc} y${i}`).join(", ")}] ${script}`
    })
    portTerms.push(`${projName(port.key)} := { ${[...opTerms, ...dataTerms].join(", ")} }`)
  })
  const servicesTerm = record === null ? "()" : `({ ${portTerms.join(", ")} } : ${record})`
  const all = [...args.map((_, i) => `a${i}`), "s"]
  const lines = [
    `def ${name} : ${O}.Entry`,
    `  | ${listPattern(all)} => ${O}.runDecoded do`,
    ...args.map((p, i) => `      let x${i} ← ${p.dec} a${i}`),
    `      let ${ports.length === 0 ? "_" : "services"} ← ${EO}.decServices [${ports.map((p) => leanStringLiteral(p.key)).join(", ")}] s`,
    ...scripts,
    `      pure (${EO}.observeEffect ${success} ${failure} ${encErr} ${external} (${call}) ${servicesTerm})`,
    `  | args => ${O}.arity ${all.length} args`,
  ]
  return { lines, effect: { success: channels.A, failure: channels.E, ports } }
}

/** The thrown type an oracle reports, from the emitter's error type. */
function thrownOf(fn: TsirFunction, view: OracleView): TsirType | "opaque" | null {
  const kind = errorTypeOf(fn, view.index.fixedError(fn.id as string), view.index.meetsFunctionField(fn.id as string))
  if (kind === "generic") return null
  if (kind === "opaque") return "opaque"
  return fn.throws
}

interface RenderedEntry {
  readonly entry: OracleEntry
  /** The Lean `def entry_<i>` lines (a refusal entry when `entry.refused`). */
  readonly lines: readonly string[]
}

/** The post-state encoder of a backward-mode entry: `P → List TslValue`, one encoded value per mutated parameter in
 * parameter order. `P` is the parameter's own type for one mutated parameter and a right-nested product for several
 * (`A × B × C`), which a tuple pattern takes apart. */
function encPost(encs: readonly string[]): string {
  if (encs.length === 1) return `(fun p0 => [${encs[0]} p0])`
  const names = encs.map((_, i) => `p${i}`)
  return `(fun (${names.join(", ")}) => [${encs.map((e, i) => `${e} ${names[i]}`).join(", ")}])`
}

/** An argument of a request: its type, the term that the generated declaration is given for the decoded value `x`, and what it is if a function. */
interface Input {
  readonly type: TsirType
  readonly term: (x: string) => string
  readonly callback?: Omit<OracleCallback, "param">
}

/** The fields that a function that is handed in writes. */
const WRITTEN: ReadonlySet<string> = new Set(["num", "str", "bool"])
const NO_OBJECT: ReadonlySet<string> = new Set([...WRITTEN, "lit", "enum", "bigint", "undef", "void", "null"])

const plainInput = (type: TsirType): Input => ({ type, term: (x) => x })

/** Whether the declaration is refused for an error of ours. It may have come from its inputs, so nothing asks for their codecs again (T-P6-770). */
const metAnError = (id: string, view: OracleView): boolean => view.linked.refusal(id)?.code === "TSL-E599"

/** What a request holds for a parameter of type `type`. */
function inputOf(type: TsirType, ctx: OracleCtx): Input {
  const table = typeTable(ctx.view.decls)
  const resolved = (t: TsirType): TsirType | TsirTypeDecl => {
    const r = table.resolve(t)
    return r.k === "type" ? r.ty : r.k === "decl" ? r.decl : t
  }
  const own = resolved(type)
  const optional = own.k === "option" && own.none === "undef"
  const fn = optional ? resolved(own.some) : own
  if (fn.k !== "fn") return { type, term: (x) => x }
  const params = fn.params.map((p) => resolved(p))
  const codecs = fn.params.map((p) => {
    try {
      return codecOf(p, ctx)
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      return null
    }
  })
  const drops = resolved(fn.result).k === "void"
  const goesBy = !drops && codecs.some((c) => c !== null)
  const answer: TsirType = drops ? { k: "num" } : fn.result
  const held: TsirType = goesBy ? { k: "tuple", elems: [answer, answer, answer, { k: "str" }], readonly: true } : answer
  const ys = params.length === 0 ? ["(_ : Unit)"] : params.map((_, i) => `y${i}`)
  // The library takes the answers as a product, also where the type of the four is a structure.
  const answers = (x: string): string => (isStructure(held, ctx.view.decls) ? `(${x}.1, ${x}.2.1, ${x}.2.2.1, ${x}.2.2.2)` : x)
  const answered = (x: string): string => drops ? `pure (TsLean.JsVoid.of ${x})` : !goesBy ? `pure ${x}`
    : `pure (${O}.callback ${answers(x)} [${codecs.flatMap((c, i) => (c === null ? [] : [`${c.enc} y${i}`])).join(", ")}])`
  return {
    type: optional ? { k: "option", some: held, none: "undef" } : held,
    term: (x) => (optional ? `(${x}.map (fun answers ${ys.join(" ")} => ${answered("answers")}))` : `(fun ${ys.join(" ")} => ${answered(x)})`),
    callback: {
      arity: fn.rest === true ? null : params.length, drops, optional,
      takes: goesBy ? fn.params.map((p, i) => (codecs[i] === null ? null : p)) : null,
      // A rest list is the function's own: only its members are given.
      objects: params.some((p, i) => {
        const type = p.k === "option" ? resolved(p.some) : fn.rest === true && i === params.length - 1 && p.k === "array" ? resolved(p.elem) : p
        return !NO_OBJECT.has(type.k)
      }),
      writes: params.flatMap((p, arg) => p.k === "array" ? (p.readonly ? [] : [{ arg }]) : p.k !== "record" ? []
        : p.fields.filter((f) => WRITTEN.has(f.type.k)).map((f) => ({ arg, field: f.name }))),
    },
  }
}

const callbacksOf = (inputs: readonly Input[]): Pick<OracleEntry, "callbacks"> => {
  const callbacks = inputs.flatMap(({ callback }, param) => (callback === undefined ? [] : [{ param, ...callback }]))
  return callbacks.length === 0 ? {} : { callbacks }
}

/** The entry that calls the member `fn` on an object that the constructor of its class makes (T-P6-610). A caller of TypeScript has no
 * other object of the class, so a record drawn field by field would be an input that no program passes. What the constructor throws
 * is what the call throws. `maker` is the constructor, where the model has one. Where the TSIR says that `new` gives the fields no value
 * (`noConstruction`, T-P6-659), a record of the class is as good an object as any, and the entry takes one. */
function renderMade(fn: TsirFunction, key: string, maker: TsirFunction | undefined, mod: TsirModule, ctx: OracleCtx, view: OracleView, translatorRefused: (id: string) => void): { readonly entry: OracleEntry; readonly body: readonly string[] } {
  const functions = [...(maker === undefined ? [] : [maker]), fn]
  const record = mod.types.find((decl) => decl.id === `t:${mod.path}#${classOf(fn)}`)
  const filled = maker === undefined && record?.k === "record" && record.noConstruction === true ? record.fields.map((field) => field.name) : undefined
  const met = functions.some((f) => metAnError(f.id as string, view))
  const params = [...(maker?.params ?? []), ...fn.params.slice(filled === undefined ? 1 : 0)].map((p) => (met ? plainInput(p.type) : inputOf(p.type, ctx)))
  const first = filled === undefined ? (maker?.params.length ?? 0) : 1
  const readsClock = functions.some((f) => view.index.clockReaders.has(f.id as string))
  const throwers = functions.map((f) => thrownOf(f, view)).filter((t) => t !== null)
  const base: OracleEntry = {
    key, module: mod.path, name: fn.name, exportName: exportNameOf(fn), kind: "function", exported: fn.exported,
    made: { member: fn.id as string, args: first, ...(maker?.params.at(-1)?.rest === true ? { rest: true as const } : {}), ...(filled === undefined ? {} : { filled }) },
    params: params.map((p) => p.type), ...callbacksOf(params), result: fn.result, throws: throwers[0] ?? null, post: [], reachesExternal: functions.some((f) => view.index.reachesExternal(f.id as string)), refused: null,
    ...(readsClock ? { readsClock: true as const } : {}),
  }
  try {
    if (maker === undefined && filled === undefined) throw new Refused(`the model has no constructor of ${classOf(fn)}, and the TSIR does not say that \`new\` gives its fields no value, so no object to call the member on`)
    if (functions.some((f) => f.effects.mutatesParams.length > 0)) throw new Refused("the constructor or the member writes an object that it is given, and the answer has no post-state for that")
    for (const f of functions) translatorRefused(f.id as string)
    if (effectChannelsOf(fn.result, ctx) !== undefined) throw new Refused("the member gives an Effect, whose run is asked for a module function only")
    if (new Set(throwers.map((t) => JSON.stringify(t))).size > 1) throw new Refused("the constructor and the member throw values of two types, and an answer has one")
    const forms = params.map((p) => codecOf(p.type, ctx))
    const result = codecOf(fn.result, ctx)
    const encErr = (f: TsirFunction): string => {
      const thrown = thrownOf(f, view)
      return thrown === null ? `${O}.encEmpty` : thrown === "opaque" ? `${O}.encRaw` : codecOf(thrown, ctx).enc
    }
    const call = (f: TsirFunction, args: readonly string[]): string =>
      `${ctx.view.names.ref(f.id as string)}${thrownOf(f, view) === null ? " (ε := Empty)" : ""}${view.index.clockReaders.has(f.id as string) ? " TsLean.JsDate.Clock.epoch" : ""}${args.map((a) => ` ${a}`).join("")}`
    const xs = params.map((p, i) => p.term(`x${i}`))
    const external = (f: TsirFunction): string => (view.index.reachesExternal(f.id as string) ? "true" : "false")
    const args = params.map((_, i) => `a${i}`)
    const observed = (self: string): string => `${O}.observe ${result.enc} ${encErr(fn)} ${external(fn)} (${call(fn, [self, ...xs.slice(first)])})`
    return {
      entry: base,
      body: [
        `  | ${listPattern(args)} => ${O}.runDecoded do`,
        ...forms.map((p, i) => `      let x${i} ← ${p.dec} a${i}`),
        ...(maker === undefined ? [`      pure (${observed(xs[0]!)})`] : [`      pure (${O}.onMade ${encErr(maker)} ${external(maker)} (${call(maker, xs.slice(0, first))}) fun self =>`, `        ${observed("self")})`]),
        `  | args => ${O}.arity ${params.length} args`,
      ],
    }
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    return { entry: { ...base, refused: error.message }, body: [] }
  }
}

function renderEntries(mod: TsirModule, ctx: OracleCtx, view: OracleView): readonly RenderedEntry[] {
  const out: RenderedEntry[] = []
  const items = [
    ...mod.functions.map((fn) => ({ kind: "function" as const, id: fn.id as string, fn })),
    ...mod.functions.filter((fn) => takesObject(fn, mod.path)).map((fn) => ({ kind: "made" as const, id: madeKey(fn.id as string), fn })),
    ...mod.constants.map((c) => ({ kind: "constant" as const, id: c.id as string, c })),
  ].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const constructors = new Map(mod.functions.filter((f) => f.name.endsWith(".constructor")).map((f) => [f.name, f] as const))
  const translatorRefused = (id: string): void => {
    const refusal = view.linked.refusal(id)
    if (refusal !== undefined) throw new Refused(`the translator refused it (${refusal.code}: ${refusal.detail})`)
    wireName(id)
  }
  const render = (item: (typeof items)[number], index: number): void => {
    const name = `entry_${index}`
    const refusal = (reason: string): string[] => [
      `/-- \`${docCommentText(item.id)}\`: no oracle — ${docCommentText(reason)} -/`,
      `def ${name} : ${O}.Entry := fun _ => .error ${shownLiteral(`no oracle for ${item.id}: ${reason}`)}`,
    ]
    if (item.kind === "constant") {
      const c = item.c
      const base: OracleEntry = { key: item.id, module: mod.path, name: c.name, exportName: c.name, kind: "constant", exported: c.exported, params: [], result: c.type, throws: null, post: [], reachesExternal: false, refused: null }
      try {
        translatorRefused(item.id)
        // An Effect constant (T-P5-14): its value is the Effect; the entry answers its run under the services script.
        const channels = effectChannelsOf(c.type, ctx)
        if (channels !== undefined) {
          const rendered = effectEntryLines(name, [], channels, `${O}.encEmpty`, "false", `(pure ${ctx.view.names.ref(c.id as string)} : TsLean.JsResult Empty _)`, ctx)
          out.push({
            entry: { ...base, effect: rendered.effect },
            lines: [`/-- \`${docCommentText(item.id)}\` (an Effect constant: the only argument is the services script, EL-COMP-009 §7.6). -/`, ...rendered.lines],
          })
          return
        }
        const r = codecOf(c.type, ctx)
        out.push({
          entry: base,
          lines: [
            `/-- \`${docCommentText(item.id)}\` (a module constant). -/`,
            `def ${name} : ${O}.Entry`,
            `  | [] => .ok (${r.enc} ${ctx.view.names.ref(c.id as string)})`,
            `  | args => ${O}.arity 0 args`,
          ],
        })
      } catch (error) {
        if (!(error instanceof Refused)) throw error
        out.push({ entry: { ...base, refused: error.message }, lines: refusal(error.message) })
      }
      return
    }
    if (item.kind === "made") {
      const { entry, body } = renderMade(item.fn, item.id, constructors.get(`${classOf(item.fn)}.constructor`), mod, ctx, view, translatorRefused)
      out.push({
        entry,
        lines: entry.refused !== null ? refusal(entry.refused) : [`/-- \`${docCommentText(item.fn.id as string)}\` on an object ${entry.made!.filled === undefined ? "that the constructor makes (T-P6-610)" : "whose fields are filled (T-P6-659)"}. -/`, `def ${name} : ${O}.Entry`, ...body],
      })
      return
    }
    const fn = item.fn
    const thrown = thrownOf(fn, view)
    // An Effect entry takes its arguments as they are declared: a function there has no table.
    const channels = effectChannelsOf(fn.result, ctx)
    const inputs = fn.params.map((p): Input => (channels === undefined && !metAnError(item.id, view) ? inputOf(p.type, ctx) : plainInput(p.type)))
    const base: OracleEntry = {
      key: item.id, module: mod.path, name: fn.name, exportName: exportNameOf(fn), kind: "function", exported: fn.exported && !takesObject(fn, mod.path),
      params: inputs.map((p) => p.type), ...callbacksOf(inputs), result: fn.result, throws: thrown, post: [], reachesExternal: view.index.reachesExternal(fn.id as string), refused: null,
      ...(view.index.clockReaders.has(fn.id as string) ? { readsClock: true as const } : {}),
    }
    try {
      translatorRefused(item.id)
      const params = inputs.map((p) => codecOf(p.type, ctx))
      const encErr = thrown === null ? `${O}.encEmpty` : thrown === "opaque" ? `${O}.encRaw` : codecOf(thrown, ctx).enc
      const call = `${ctx.view.names.ref(fn.id as string)}${thrown === null ? " (ε := Empty)" : ""}${base.readsClock === true ? " TsLean.JsDate.Clock.epoch" : ""}${inputs.map((p, i) => ` ${p.term(`x${i}`)}`).join("")}`
      const external = view.index.reachesExternal(fn.id as string) ? "true" : "false"
      // An Effect function (T-P5-14): the entry answers the RUN of the Effect it returns, under the services script.
      if (channels !== undefined) {
        if (base.readsClock === true) throw new Refused(EFFECT_CLOCK)
        if (backwardModeOf(fn).k === "backward") throw new Refused("a backward-mode Effect function: the answer has no post-state form for an Effect run")
        const rendered = effectEntryLines(name, params, channels, encErr, external, call, ctx)
        out.push({
          entry: { ...base, effect: rendered.effect },
          lines: [`/-- \`${docCommentText(item.id)}\` (an Effect function: the last argument is the services script, EL-COMP-009 §7.6). -/`, ...rendered.lines],
        })
        return
      }
      const result = codecOf(fn.result, ctx)
      const args = params.map((_, i) => `a${i}`)
      // A backward-mode declaration (T-OUT-03) answers `R × P` and throws `E × P`, `P` the mutated parameters' values
      // (one value, or a right-nested product, in parameter order): `observeBackward` answers the result and the
      // post-state of each mutated parameter, encoded through that parameter's own value form (T-RUN-06, ADR-EL-012).
      const mode = backwardModeOf(fn)
      const mutated = mode.k === "backward" ? mode.mutated.map((id) => fn.params.findIndex((p) => String(p.id) === id)) : []
      const observe = mode.k !== "backward"
        ? `${O}.observe ${result.enc} ${encErr} ${external} (${call})`
        : `${O}.observeBackward ${result.enc} ${encErr} ${encPost(mutated.map((i) => params[i]!.enc))} ${external} (${call})`
      out.push({
        entry: { ...base, post: mutated },
        lines: [
          `/-- \`${docCommentText(item.id)}\`${mode.k === "backward" ? " (backward mode: the answer carries the post-state of the mutated parameters)" : ""}. -/`,
          `def ${name} : ${O}.Entry`,
          `  | ${listPattern(args)} => ${O}.runDecoded do`,
          ...params.map((p, i) => `      let x${i} ← ${p.dec} a${i}`),
          `      pure (${observe})`,
          `  | args => ${O}.arity ${params.length} args`,
        ],
      })
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      out.push({ entry: { ...base, refused: error.message }, lines: refusal(error.message) })
    }
  }
  items.forEach((item, index) => {
    blamed(item.kind === "constant" ? item.id : (item.fn.id as string), mod.path, () => render(item, index))
  })
  return out
}

export interface ModuleOracle {
  /** The Lean module name (`TsLeanCorpus.<PascalPath>.Oracle`). */
  readonly module: string
  /** Import lines (the runtime, the module and the modules whose codecs it uses). */
  readonly imports: readonly string[]
  /** The namespace-wrapped body (no imports), so tests can inline it. */
  readonly body: string
  readonly entries: readonly OracleEntry[]
  /** The modules whose `<Module>.Codec` this oracle's entries use, besides its own. */
  readonly foreign: readonly string[]
}

/** The modules owning the record/union declarations a type mentions (their codecs live in the owners' module files,
 * `<Owner>.Codec`; a `typeofUnion`'s inline codec names its owner's constructors), through aliases: an alias is read through the declaration lens (`typeTable(...).resolve`, T-VAL-08),
 * and an alias-only cycle or an unknown id names no codec. `visited` holds the type ids already entered (any kind), so a
 * type recursive through an alias and a container terminates; `out` keeps the order of first mention (the imports). */
export function foreignCodecOwners(type: TsirType, ctx: OracleCtx, out: Set<string>, visited: Set<string> = new Set()): void {
  const table = typeTable(ctx.view.decls)
  for (const id of referencedTypes(type)) {
    if (visited.has(id)) continue
    visited.add(id)
    const resolved = table.resolve({ k: "ref", decl: id } as TsirType)
    if (resolved.k === "type") foreignCodecOwners(resolved.ty, ctx, out, visited)
    else if (resolved.k === "decl" && (resolved.decl.k === "record" || resolved.decl.k === "union" || resolved.decl.k === "typeofUnion") && ownerPath(resolved.decl.id) !== ctx.module.path) out.add(ownerPath(resolved.decl.id))
  }
}

/** The Lean decoder term (`TsLean.Oracle.Dec α`) the oracle uses for an argument of `type`: exposed so the decoders
 * can be compared with `ValueCodec.inhabits` (T-P4-11, T-VAL-05) without generating a whole module. Throws when the
 * type has no form (`refuse`'s reason). */
export function argumentDecoder(type: TsirType, mod: TsirModule, modules: readonly TsirModule[], root: string): string {
  const program = indexProgram(modules)
  return codecOf(type, { module: mod, view: codecView(program, leanNames(program, root)) }).dec
}

/** The oracle of one module: its dispatch entries (the codecs are in the module files, `codec.ts`). */
function renderModule(mod: TsirModule, view: OracleView, zone: readonly string[] = []): ModuleOracle {
  const ctx: OracleCtx = { module: mod, view: codecView(view.index, view.lean) }
  const ns = view.lean.oracleNamespace(mod.path)
  const entries = renderEntries(mod, ctx, view)
  const foreign = new Set<string>()
  for (const e of entries) blamed(e.entry.key, mod.path, () => {
    if (e.entry.refused !== null) return
    for (const t of [...e.entry.params, e.entry.result]) foreignCodecOwners(t, ctx, foreign)
    if (e.entry.throws !== null && e.entry.throws !== "opaque") foreignCodecOwners(e.entry.throws, ctx, foreign)
    // An Effect entry also decodes and encodes at its ports' operation types (T-P5-14).
    for (const port of e.entry.effect?.ports ?? []) for (const op of port.ops) for (const t of [...op.params, op.success, op.failure]) foreignCodecOwners(t, ctx, foreign)
  })
  const imports = [
    "import TsLean.Oracle",
    ...(entries.some((e) => e.entry.effect !== undefined) ? [`import ${EO}`] : []),
    `import ${view.lean.module(mod.path).lean}`,
    ...[...foreign].sort().map((m) => `import ${view.lean.module(m).lean}`),
  ]
  const body = [
    `/-! DRT oracle for \`${docCommentText(mod.path)}\` (T-P4-02, EL-COMP-009 §7). Generated by`,
    "`scripts/gen-corpus-lean.mjs` (`packages/translate/src/oracle.ts`); do not edit. -/",
    "",
    `namespace ${ns}`,
    "",
    ...zone,
    ...entries.flatMap((e) => withWork(e.lines)),
    "",
    "/-- The module's dispatch table, keyed by TSIR declaration id. -/",
    `def table : List (String × ${O}.Entry) := [`,
    // No request can name a key that is no Lean text, and the entry is refused (`wireName`).
    ...entries.flatMap((e, i) => (isWellFormedUtf16(e.entry.key) ? [`  (${leanStringLiteral(e.entry.key)}, entry_${i})`] : [])).map((line, i, all) => (i + 1 < all.length ? `${line},` : line)),
    "]",
    "",
    `end ${ns}`,
  ].join("\n")
  return { module: view.lean.oracleModule(mod.path), imports, body, entries: entries.map((e) => e.entry), foreign: [...foreign].sort() }
}

/** The `tsl-oracle` root: every module table, the lookup and `main`. */
export function renderOracleRoot(oracles: readonly ModuleOracle[], modulePaths: readonly string[], names: LeanNames, zone: readonly string[] = []): { readonly imports: readonly string[]; readonly body: string } {
  const tables = modulePaths.map((p) => `${names.oracleNamespace(p)}.table`)
  return {
    imports: ["import TsLean.Oracle", ...oracles.map((o) => `import ${o.module}`)],
    body: [
      "/-! The `tsl-oracle` executable (T-P4-02, EL-COMP-009 §7): one process answers",
      "`{\"fn\": \"v:<module>#<name>\", \"args\": [tsl-value, …]}` lines on stdin with one",
      "outcome line each on stdout. Generated by `scripts/gen-corpus-lean.mjs`; do not edit. -/",
      "",
      `namespace ${names.oracleRoot}`,
      "",
      ...zone,
      "/-- Every module's dispatch table. -/",
      `def table : List (String × TsLean.Oracle.Entry) :=${tables.length === 0 ? " []" : ""}`,
      ...tables.map((t, i) => `  ${i === 0 ? "" : "++ "}${t}`),
      "",
      "/-- The entry for a TSIR declaration id. -/",
      "def lookup (fn : String) : Option TsLean.Oracle.Entry := table.lookup fn",
      "",
      `end ${names.oracleRoot}`,
      "",
      ...(zone.length === 0
        ? ["/-- Serve oracle requests until end of input. -/", `def main : IO Unit := TsLean.Oracle.serve ${names.oracleRoot}.lookup`]
        : [
            "/-- Serve oracle requests until end of input, in the zone of the offset table `TSL_ZONE` names (realm.8, T-P6-54:",
            "the DRT instantiates the parametric zone; UTC when unset). -/",
            "def main : IO Unit := do",
            "  let zone ← TsLean.JsDate.Zone.ofEnv",
            "  letI : TsLean.JsDate.Zone := zone",
            `  TsLean.Oracle.serve ${names.oracleRoot}.lookup`,
          ]),
    ].join("\n"),
  }
}

/** The oracle Lean files of a translated program, keyed by their path
 * relative to `lean/TsLeanCorpus` (`<Module>/Oracle.lean`, `Oracle.lean`),
 * plus the dispatch table the DRT harness uses. */
export interface ProgramOracle {
  readonly files: Readonly<Record<string, string>>
  readonly table: readonly OracleEntry[]
}

/** The oracle of a program that has been emitted and linked (`translate()`):
 * the refusals, throwers and external reach are the translation's own, so
 * nothing is emitted again. Deterministic: modules and entries are ordered by
 * path/id. */
export function renderProgramOracle(view: OracleView): ProgramOracle {
  const ordered = view.index.modules
  const files: Record<string, string> = {}
  const oracles: ModuleOracle[] = []
  const paths: string[] = []
  // A program that reads local time binds the zone in every oracle; `main` supplies it (realm.8, T-P6-54).
  const zone = programReadsLocalTime(ordered) ? [ZONE_VARIABLE, ""] : []
  // A module gets an oracle when it has something to dispatch.
  for (const mod of ordered) {
    if (mod.functions.length === 0 && mod.constants.length === 0) continue
    const oracle = endingAt(`the oracle of the module ${mod.path}`, () => renderModule(mod, view, zone))
    oracles.push(oracle)
    paths.push(mod.path)
    files[view.lean.oracleFile(mod.path)] = `${oracle.imports.join("\n")}\n\n${oracle.body}\n`
  }
  const root = renderOracleRoot(oracles, paths, view.lean, zone)
  files["Oracle.lean"] = `${root.imports.join("\n")}\n\n${root.body}\n`
  const table = oracles.flatMap((o) => o.entries)
  return { files, table: zone.length === 0 ? table : table.map((e) => ({ ...e, readsLocalTime: true as const })) }
}
