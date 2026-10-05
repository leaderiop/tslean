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
}

const effectRow = (name: string, arity: number, dataFirst: string): Readonly<EffectRow> => ({ arity, dataFirst, label: `Effect.${name}` })

export const EFFECT_ROWS: Readonly<Record<string, Readonly<EffectRow>>> = {
  succeed: effectRow("succeed", 1, "Effect.succeed(a)"),
  fail: effectRow("fail", 1, "Effect.fail(e)"),
  sync: effectRow("sync", 1, "Effect.sync(() => a)"),
  map: effectRow("map", 2, "Effect.map(ea, f)"),
  flatMap: effectRow("flatMap", 2, "Effect.flatMap(ea, f)"),
  catchTag: effectRow("catchTag", 3, "Effect.catchTag(ea, \"Tag\", handler)"),
  catch: effectRow("catch", 2, "Effect.catch(ea, handler)"),
  result: effectRow("result", 1, "Effect.result(ea)"),
  option: effectRow("option", 1, "Effect.option(ea)"),
  all: effectRow("all", 1, "Effect.all([ea, eb, …])"),
}

/** The label of an adapter model in a refusal: a row's own, the two port forms',
 * else the model id read as `Module.export`. */
export function effectModelLabel(model: string): string {
  if (model === "pkg:effect/Context#Service") return "a service port read"
  if (model === "pkg:effect/Context#Service.op") return "a service port operation"
  return model.replace(/^pkg:effect\/(\w+)#/, "$1.")
}

const row = (name: string): LibraryModelEntry => ({
  id: `pkg:effect/Effect#${name}`,
  kind: "fn",
  status: "adapter",
})

export const areaEntries: ReadonlyArray<LibraryModelEntry> = [
  { id: "pkg:effect/Effect#gen", kind: "fn", status: "block-owner" },
  ...Object.keys(EFFECT_ROWS).map(row),
  { id: "pkg:effect/Context#Service", kind: "fn", status: "adapter" },
  { id: "pkg:effect/Context#Service.op", kind: "method", status: "adapter" },
  { id: "pkg:effect/Effect#Effect", kind: "type", status: "adapter" },
  { id: "pkg:effect/Result#Result", kind: "type", status: "adapter" },
  { id: "pkg:effect/Option#Option", kind: "type", status: "adapter" },
  { id: "pkg:effect/Layer#Layer", kind: "type", status: "adapter" },
  { id: "lib:ts/never#type", kind: "type", status: "adapter" },
]
