import type { ExternalContract } from "@ts-lean/tsir"
import type { LibraryModelEntry } from "./index.ts"

/** Effect adapter registry area (ADR-EL-016, EL-COMP-011 §4/§10; T-P5-02).
 *
 * Every entry is keyed on declaration origin plus export name (§1). `gen` owns
 * a generator block (T-P0-09); the other rows are lowered by the adapter
 * (`src/adapters/effect.ts`) into the TSIR encoding of EL-COMP-011 §10, never
 * into a facade `libCall` of `es.ts`'s contract nor an opaque external. The
 * arity is the DATA-FIRST arity: the adapter admits no other call shape
 * (data-last forms refuse with TSL-E401). `EFFECT_ROWS` is the one table of
 * those rows (T-BLT-03, ADR-EL-016): the adapter imports it, this area derives
 * its entries from it, and the dependency runs adapter -> registry data, never
 * the other way (loading the adapter from the registry would load the whole
 * lowering). The type entries name the `lib`
 * types the adapter's type mapping produces; `lib:ts/never#type` is the
 * uninhabited TypeScript `never` in an Effect channel (`Empty` in Lean, `Unit`
 * in the requirement position). The two `Context#Service` entries are the
 * adapter's port forms: the tag evaluated as an effect (a port read) and the
 * application of one of the port's operations. */
export interface EffectRow {
  /** The DATA-FIRST arity: the adapter admits no other call shape. */
  arity: number
  /** The admitted call, spelled for the TSL-E401 refusals. */
  dataFirst: string
  /** How a computation that builds this row is named in a refusal (`Effect.map`). */
  label: string
  /** The row's R-External contract (EL-COMP-007 §9, EL-COMP-011 §10; T-P5-13): it `captures` every argument place
   * and `modifies` none. A row never writes what it is handed (an Effect is a description of a computation, and its
   * callbacks are lambdas, which may not write their parameters, TSL-E230), but the Effect value it returns retains
   * each operand until it runs (`Effect.fail(e)` fails with the very object `e`). That value is the row's RESULT, which
   * the model holds too (the EL-COMP-011 §10 encoding carries the operand in the Lean `Effect`), so the retention is
   * MODELLED: `ownership/external.ts` accepts the hand-off, and a later write to the operand is judged by the program's
   * own write rules, which count it as a write to a value another name holds (spec 007 §3, §4a; R-External, §9). */
  contract: ExternalContract
  /** The argument places whose function the row only runs, with what the computation holds, and hands to nobody (T-P6-432). `succeed(f)` and
   * `fail(f)` hold the function itself, which whoever runs the computation gets. */
  onlyCalls: readonly number[]
}

const effectRow = (name: string, arity: number, dataFirst: string, onlyCalls: readonly number[] = []): Readonly<EffectRow> => ({
  onlyCalls,
  arity,
  dataFirst,
  label: `Effect.${name}`,
  contract: { modifies: [], captures: Array.from({ length: arity }, (_, place) => place) },
})

export const EFFECT_ROWS: Readonly<Record<string, Readonly<EffectRow>>> = {
  succeed: effectRow("succeed", 1, "Effect.succeed(a)"),
  fail: effectRow("fail", 1, "Effect.fail(e)"),
  sync: effectRow("sync", 1, "Effect.sync(() => a)", [0]),
  map: effectRow("map", 2, "Effect.map(ea, f)", [1]),
  flatMap: effectRow("flatMap", 2, "Effect.flatMap(ea, f)", [1]),
  catchTag: effectRow("catchTag", 3, "Effect.catchTag(ea, \"Tag\", handler)", [2]),
  catch: effectRow("catch", 2, "Effect.catch(ea, handler)", [1]),
  result: effectRow("result", 1, "Effect.result(ea)"),
  option: effectRow("option", 1, "Effect.option(ea)"),
  all: effectRow("all", 1, "Effect.all([ea, eb, …])"),
}

const GEN_CONTRACT: ExternalContract = { modifies: [], captures: [0] }

/** The R-External contract of a `libCall` model the Effect adapter lowers (T-P5-13): a row of {@link EFFECT_ROWS}
 * (`pkg:effect/Effect#<row>`) or the generator block's owner `Effect.gen` (one argument, its block lambda, captured).
 * `undefined` for every other model, the two port forms included: a service port operation is the implementation the
 * program is given, code whose body is not in the program; its contract is {@link PORT_OPERATION_CONTRACT}, an assumption
 * that holds only at a call that records it. */
export function effectRowContract(model: string): ExternalContract | undefined {
  if (model === "pkg:effect/Effect#gen") return GEN_CONTRACT
  const match = /^pkg:effect\/Effect#(\w+)$/.exec(model)
  return match === null || !Object.hasOwn(EFFECT_ROWS, match[1]!) ? undefined : EFFECT_ROWS[match[1]!]!.contract
}

/** The places of {@link EffectRow.onlyCalls} of such a model; `undefined` for every other. The block of `gen` is only run. */
export function effectOnlyCalls(model: string): readonly number[] | undefined {
  if (model === "pkg:effect/Effect#gen") return [0]
  return effectRowContract(model) === undefined ? undefined : EFFECT_ROWS[model.slice("pkg:effect/Effect#".length)]!.onlyCalls
}

/** The port operation's R-External contract (EL-COMP-011 §5, EL-COMP-007 §9; T-P6-72): it neither `modifies` nor
 * `captures` any place. A port operation is the implementation a `Layer` binds to the port (`Layer.succeed`), code whose
 * body is not in the program, so nothing the program contains holds the handler to it: it is the binding's ASSUMED
 * contract, the one EL-COMP-011 §5 already makes (the abstract services record `R` is instantiated with the bound value,
 * and every proof quantifies over `R`, whose operations are Lean functions of their arguments that cannot write or keep
 * them). An assumption is never silent: the adapter records it (`k: "external"`, a note that starts with
 * {@link PORT_CONTRACT_NOTE}) at every port operation call that hands an operand a slot could be written in, and
 * R-External (`ownership/external.ts`) applies this contract only to a call that carries that record at its own span;
 * every other port operation stays uncontracted. `readonly` on the port's declared parameters is no part of it (spec 007
 * §2). */
export const PORT_OPERATION_CONTRACT: ExternalContract = { modifies: [], captures: [] }

/** The start of the note of every port-contract assumption (T-P6-72): R-External matches it, with the call's span. */
export const PORT_CONTRACT_NOTE = "port operation contract (EL-COMP-011 §5, ASSUMED):"

/** The note of the assumption the adapter records at a port operation call that hands a value a slot could be written in;
 * `operations` names the operation under each port key whose shape the receiver has (`Store.lookup`). */
export function portContractNote(operations: readonly string[]): string {
  return `${PORT_CONTRACT_NOTE} the handler a Layer binds to the port operation ${operations.map((op) => `\`${op}\``).join(" or ")} neither writes nor retains its arguments (a Lean function of them, as the services record models it); a handler that does breaks every claim about this call (EL-COMP-007 §9 R-External)`
}

/** The label of an adapter model in a refusal: a row's own, the two port forms',
 * else the model id read as `Module.export`. */
export function effectModelLabel(model: string): string {
  if (model === "pkg:effect/Context#Service") return "a service port read"
  if (model === "pkg:effect/Context#Service.op") return "a service port operation"
  return model.replace(/^pkg:effect\/(\w+)#/, "$1.")
}

/** The governed version range of the `effect` package (ADR-EL-016; EL-COMP-001's matrix row `4.x`, incl. `4.0.0-rc.*`,
 * is its specification; EL-COMP-011 §1; T-P5-15): Effect major 4, its prereleases included (corpus pin `4.0.0-rc.117`).
 * Every `pkg:effect/…` entry carries it, and only through them is it read: the adapter (`adapters/effect.ts`) takes the
 * range from these entries (`packageRangeOf(areaEntries, "effect")`) and recognises a declaration of the `effect` package
 * (any file under its package root, whatever its layout) only when the package's version is inside it
 * (`admitsPackageVersion`); a declaration of any other version, or of an `effect` package with no version, is refused
 * `TSL-E408`, never lowered by these rows nor an opaque external. A second governed major is
 * the matrix's controlled change (EL-COMP-001 pin policy 3), not an edit of this string. */
export const EFFECT_PACKAGE_RANGE = "4.x"

const row = (name: string): LibraryModelEntry => ({
  id: `pkg:effect/Effect#${name}`,
  kind: "fn",
  status: "adapter",
  packageRange: EFFECT_PACKAGE_RANGE,
})

export const areaEntries: ReadonlyArray<LibraryModelEntry> = [
  { id: "pkg:effect/Effect#gen", kind: "fn", status: "block-owner", packageRange: EFFECT_PACKAGE_RANGE },
  ...Object.keys(EFFECT_ROWS).map(row),
  { id: "pkg:effect/Context#Service", kind: "fn", status: "adapter", packageRange: EFFECT_PACKAGE_RANGE },
  { id: "pkg:effect/Context#Service.op", kind: "method", status: "adapter", packageRange: EFFECT_PACKAGE_RANGE },
  { id: "pkg:effect/Effect#Effect", kind: "type", status: "adapter", packageRange: EFFECT_PACKAGE_RANGE },
  { id: "pkg:effect/Result#Result", kind: "type", status: "adapter", packageRange: EFFECT_PACKAGE_RANGE },
  { id: "pkg:effect/Option#Option", kind: "type", status: "adapter", packageRange: EFFECT_PACKAGE_RANGE },
  { id: "pkg:effect/Layer#Layer", kind: "type", status: "adapter", packageRange: EFFECT_PACKAGE_RANGE },
  { id: "lib:ts/never#type", kind: "type", status: "adapter" },
]
