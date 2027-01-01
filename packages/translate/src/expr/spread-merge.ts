import { fieldValueType, pushAll, waysThrough, writtenVariant } from "@ts-lean/tsir"
import type { ObjectSource, TsirExpr, TsirField, TsirTag, TsirType } from "@ts-lean/tsir"
import { presentIn, spreadPresentAt, spreadReadAt } from "../convert.ts"
import { arg, bindMonadic, conditionalBinding, declsOf, recordTerm, render, tyOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { ident, leanIf, paren, raw } from "../leandoc.ts"
import type { LeanDoc, LeanTest } from "../leandoc.ts"
import { projName } from "../names.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { absentAt, holdsBothNils } from "../types.ts"
import { ctorName, unionOf } from "../unions.ts"
import { emitTest } from "./conditions.ts"
import { fieldNames, recordDecl, tupleOf } from "./declared-types.ts"
import type { RecordDecl } from "./declared-types.ts"
import { JOIN_RUN } from "../literal-size.ts"
import { FLAT_CHAIN_MIN, flatChains, writesLocal } from "./flat-chains.ts"
import { mergedTag, spreadField, spreadSource } from "./tags.ts"
import type { GivenField, MergeItem } from "./tags.ts"
import { tupleProjection } from "./tuple.ts"
import { recordTags } from "./type-relations.ts"

/* Object literals with several sources. */

/** One source's contribution to one slot of a `spreadMerge`: an explicit property's value, or a spread record's field, whose
 * `read` is refused where the record does not hold it ({@link requireField}). */
type Supplier =
  | { readonly k: "props"; readonly doc: LeanDoc }
  | { readonly k: "spread"; readonly read: () => string; readonly source: TsirField }

type EmitSource = (source: Exclude<ObjectSource, { readonly k: "when" }>, later: readonly ObjectSource[], bindings: string[], lets: string[], named: number) => MergeItem

/** From how many ways through its conditionals a literal is emitted with each conditional once ({@link emitConditionals}), and not as one
 * literal for each way. Conditionals written once are the shorter text at any number; those with up to eight ways, three plain
 * conditionals, keep the text they had only so that no program of the repository changed with the rule, and no proof about one. */
const MERGE_WAYS_MIN = 9

/** The record that a merge makes, with its Lean type and the tags its type says, and the variant constructor over it where the merge makes a
 * tagged union. */
interface Made {
  readonly target: RecordDecl
  readonly type: string
  readonly tags: ReadonlyMap<string, TsirTag>
  readonly ctor?: string
}

/** `spreadMerge` (CCR-EL-142): an object literal with several sources, decided
 * key by key, later source wins (ECMA-262 §13.2.5.5 CopyDataProperties order).
 *
 * The record's own value for a key is a fold over the sources in order: an
 * explicit property replaces it (a value that is `undefined` is `none`, the
 * carrier's only absent/undefined state); a required key of a spread record
 * replaces it; an OPTIONAL key of a spread record replaces it only when
 * `some`, and otherwise the earlier value stays. The front-end refuses a
 * source whose optional key can hold an explicit `undefined` (TSL-E216), the
 * one case the option cannot express.
 *
 * Bindings keep JS evaluation order. A `when` (the spread of a conditional)
 * splits the rest of the literal in two: each branch emits the remaining
 * sources itself, so a fallible term of the untaken branch never runs. A literal
 * with many ways through its conditionals has each of them once
 * ({@link emitConditionals}), unless one gives the tag of the record, which is
 * checked on each way. A merge that makes a tagged union (T-P6-346) makes on each way
 * the variant that the sources taken give the tag of. */
export function emitSpreadMerge(expr: Extract<TsirExpr, { readonly k: "spreadMerge" }>, ctx: DeclarationScope): Emission {
  const union = unionOf(expr.type, declsOf(ctx))
  const recordAt = (type: TsirType): Made | undefined => {
    const target = recordDecl(type, ctx)
    return target === undefined ? undefined : { target, type: tyOf(type, ctx), tags: recordTags(type, ctx) }
  }
  const record = union === undefined ? recordAt(expr.type) : undefined
  if (union === undefined && record === undefined) throw new Error("ts-lean internal error: spreadMerge needs a record type or a tagged union (the front lowers an object literal only at one)")
  const variants = new Map((union?.variants ?? []).map((variant) => [variant.tag, { ...recordAt({ k: "ref", decl: variant.record } as TsirType)!, ctor: ctorName(ctx.lean, union!, variant.tag) }] as const))
  /** What the sources `taken` on one way make. */
  const madeOf = (taken: readonly ObjectSource[]): Made => {
    if (record !== undefined) return record
    const variant = writtenVariant(taken, union!, declsOf(ctx))
    return variant === undefined ? refuse("TSL-E500", "an object literal at a tagged union whose sources do not fix the tag has no emission") : variants.get(variant.tag)!
  }
  /** The tags that whatever is made is checked for. */
  const tagNames = new Set(record === undefined ? [...variants.values()].map((made) => [...made.tags.keys()]).reduce((all, names) => all.filter((name) => names.includes(name))) : record.tags.keys())

  const mergeTerm = ({ target, type, ctor }: Made, items: readonly MergeItem[], lets: readonly string[]): LeanDoc => {
    const assigns = target.fields.map((slot) => {
      // The sources that supply this slot, in source order.
      const suppliers = items.flatMap((item): readonly Supplier[] => {
        if (item.k === "props") {
          const f = item.fields.get(slot.name)
          return f === undefined ? [] : [{ k: "props", doc: f.doc }]
        }
        const given = spreadField(item.value, slot.name, ctx)
        return given === undefined ? [] : [{ k: "spread", read: () => given.read(item.name), source: given.field }]
      })
      // The slot is decided by the LAST source that always supplies it (an explicit property, or a required key of a
      // spread record): everything before it is overwritten and never consulted (`{ ...opt, ...req }` is a
      // well-typed `{ p: number }`). Only the optional sources AFTER it refine the value, in order (T-OUT-08).
      let base = -1
      suppliers.forEach((s, i) => {
        if (s.k === "props" || !s.source.optional) base = i
      })
      let acc: string | undefined
      if (base >= 0) {
        const s = suppliers[base]!
        acc = s.k === "props" ? arg(s.doc) : spreadReadAt(s.read(), s.source, slot, ctx)
      }
      // Only optional spread keys remain after the base: each payload converts at the slot, and its `none` keeps
      // the value decided so far (T-FLOW-26).
      const refining = suppliers.slice(base + 1).filter((s): s is Extract<Supplier, { readonly k: "spread" }> => s.k === "spread")
      if (flatChains.enabled && refining.length >= FLAT_CHAIN_MIN && (acc !== undefined || slot.optional)) {
        // The last one present is the value, in a list and not one inside the other (T-P6-234).
        const both = slot.optional && holdsBothNils(slot)
        const items = refining.map((s) => spreadPresentAt(s.read(), s.source, slot, ctx)).reverse()
        if (slot.optional && !both && acc !== undefined) items.push(acc)
        const found = `(_root_.List.findSome? (fun o => o) [${items.join(", ")}])`
        if (both) {
          const last = ctx.names.fresh("present")
          acc = `(match ${found} with | some ${last} => ${presentIn(slot, last)} | none => ${acc ?? absentAt(slot)})`
        } else acc = slot.optional ? found : `(${found}.getD ${acc})`
      } else for (const s of refining) acc = spreadReadAt(s.read(), s.source, slot, ctx, acc)
      if (acc === undefined) {
        if (!slot.optional) return missing(slot.name, expr.sources, ctx)
        acc = absentAt(slot)
      }
      return { name: projName(slot.name), value: acc }
    })
    const term = recordTerm(assigns, type)
    return raw(`(${lets.map((l) => `${l}; `).join("")}${ctor === undefined ? term : `${ctor} ${term}`})`)
  }

  /** A source that is no conditional, emitted before the sources `later`: its lines go to `bindings`, and the `let` of a spread value to `lets`, unless there are
   * already `named` of them. */
  const emitSource: EmitSource = (source, later, bindings, lets, named) => {
    if (source.k === "props") {
      const fields = new Map<string, GivenField>()
      for (const f of source.fields) {
        const e = ctx.emit.expr(f.value, ctx)
        pushAll(bindings, e.bindings)
        fields.set(f.name, { ...f, doc: e.doc })
      }
      return { k: "props", fields }
    }
    const value = spreadSource(source.value, (name, held) => (held && tagNames.has(name)) || later.some((s) => alwaysGives(s, name, ctx)), ctx)
    const decl = recordDecl(value.type, ctx)
    if (decl === undefined && tupleOf(value.type, ctx) !== undefined) return refuse("TSL-E500", "the spread of a tuple into an object literal has no emission (a tuple is a product, not a record)")
    if (decl === undefined) throw new Error("ts-lean internal error: spreadMerge spread of a non-record (the front refuses a spread of anything but a declared record, TSL-E103/E104/E106/E216; a tuple is refused above)")
    const e = ctx.emit.expr(value, ctx, { lands: false })
    const term = arg(e.doc)
    pushAll(bindings, e.bindings)
    if (e.doc.k === "ident") return { k: "spread", name: render(e.doc), decl, value, term }
    // Each `let` holds the ones after it: past this many, a source is read where it is used (T-P6-234). It is a pure term.
    if (flatChains.enabled && named >= JOIN_RUN) return { k: "spread", name: term, decl, value, term }
    const name = ctx.names.fresh("spread")
    lets.push(`let ${name} := ${render(e.doc)}`)
    return { k: "spread", name, decl, value, term }
  }

  /** `taken`: the sources before these on the way to them, which are `done`. */
  const emitFrom = (sources: readonly ObjectSource[], taken: readonly ObjectSource[], done: readonly MergeItem[], doneLets: readonly string[]): Emission => {
    const bindings: string[] = []
    const items = [...done]
    const lets = [...doneLets]
    for (const [index, source] of sources.entries()) {
      if (source.k !== "when") items.push(emitSource(source, sources.slice(index + 1), bindings, lets, lets.length))
      else {
        const test = emitTest(source.test, ctx)
        pushAll(bindings, test.bindings)
        const rest = sources.slice(index + 1)
        const before = [...taken, ...sources.slice(0, index)]
        const a = emitFrom([...source.then, ...rest], before, items, lets)
        const b = emitFrom([...source.else, ...rest], before, items, lets)
        if (a.bindings.length === 0 && b.bindings.length === 0) {
          return { bindings, doc: paren(leanIf(test.doc, a.doc, b.doc)) }
        }
        const bound = bindMonadic("merge", "", ctx)
        const branch = (e: Emission): string[] => [...e.bindings, `pure ${arg(e.doc)}`]
        return { bindings: [...bindings, ...conditionalBinding(bound, test.doc, branch(a), branch(b))], doc: ident(bound.name) }
      }
    }
    // A later source may replace the tag an earlier one gives, so the tag of the record is checked once every source has given its own.
    const made = madeOf([...taken, ...sources])
    const checks = [...made.tags].flatMap(([name, tag]) => mergedTag(items, name, tag, ctx))
    return { bindings: [...bindings, ...checks], doc: mergeTerm(made, items, lets) }
  }

  if (record === undefined || waysThrough(expr.sources) < MERGE_WAYS_MIN || expr.sources.some((source) => source.k === "when" && [...record.tags.keys()].some((name) => mayGive(source, name, ctx)))) return emitFrom(expr.sources, [], [], [])
  return emitConditionals(expr.sources, record.target, record.type, emitSource, [...record.tags], ctx)
}

/** Does `source` give the key `name` whatever its values are? What is before it is then not read. */
const alwaysGives = (source: ObjectSource, name: string, ctx: DeclarationScope): boolean =>
  source.k === "props" ? source.fields.some((f) => f.name === name)
  : source.k === "spread" ? spreadField(source.value, name, ctx)?.field.optional === false
  : [source.then, source.else].every((branch) => branch.some((s) => alwaysGives(s, name, ctx)))

/** May `source` give the key `name`? */
const mayGive = (source: ObjectSource, name: string, ctx: DeclarationScope): boolean =>
  source.k === "props" ? source.fields.some((f) => f.name === name)
  : source.k === "spread" ? fieldNames(source.value.type, ctx).has(name)
  : [...source.then, ...source.else].some((s) => mayGive(s, name, ctx))

/** The sources of a literal, or of a branch of a conditional in it, emitted: the lines of all of them, and the `let`s of the spread values. */
interface Sources {
  readonly items: readonly (MergeItem | Conditional)[]
  readonly bindings: readonly string[]
  readonly lets: readonly string[]
}

/** The spread of a conditional, emitted: the lines after the first `at` of the ones around it run after it. */
interface Conditional {
  readonly k: "when"
  readonly test: LeanTest
  readonly then: Sources
  readonly else: Sources
  readonly at: number
}

/** What sources give a slot: its value, or, where they do not `always` give one, the option of it. */
interface Given {
  readonly always: boolean
  readonly text: string
}

type Slot = RecordDecl["fields"][number]

/** An object literal whose conditionals are each emitted once (T-P6-274). A conditional gives each slot an option of its value, `none`
 * where the branch taken has no such key, and the value of the slot is the last one given.
 *
 * A conditional whose branches have lines is one `if` that runs those of the branch taken and returns what it gives. So is one before
 * lines that write a local, which it may read. Any other is a term at each slot it gives. A source that a later one always
 * replaces is not read. */
function emitConditionals(
  sources: readonly ObjectSource[],
  target: RecordDecl,
  type: string,
  emitSource: EmitSource,
  tags: readonly (readonly [string, TsirTag])[],
  ctx: DeclarationScope,
): Emission {
  const typeOf = (slot: Slot): string => tyOf(fieldValueType(slot), ctx)
  let named = 0
  const emitted = (list: readonly ObjectSource[], after: readonly ObjectSource[] = []): Sources => {
    const bindings: string[] = []
    const lets: string[] = []
    const items = list.map((source, index): MergeItem | Conditional => {
      const later = [...list.slice(index + 1), ...after]
      if (source.k !== "when") {
        const before = lets.length
        const item = emitSource(source, later, bindings, lets, named)
        named += lets.length - before
        return item
      }
      const test = emitTest(source.test, ctx)
      pushAll(bindings, test.bindings)
      return { k: "when", test: test.doc, then: emitted(source.then, later), else: emitted(source.else, later), at: bindings.length }
    })
    return { items, bindings, lets }
  }

  const always = (item: MergeItem | Conditional, slot: Slot): boolean => {
    if (item.k === "props") return item.fields.has(slot.name)
    if (item.k === "spread") return spreadField(item.value, slot.name, ctx)?.field.optional === false
    return [item.then, item.else].every((branch) => branch.items.some((i) => always(i, slot)))
  }
  const gives = (item: MergeItem | Conditional, slot: Slot): boolean => {
    if (item.k === "props") return item.fields.has(slot.name)
    if (item.k === "spread") return spreadField(item.value, slot.name, ctx) !== undefined
    return [item.then, item.else].some((branch) => branch.items.some((i) => gives(i, slot)))
  }
  const hasLines = (all: Sources): boolean => all.bindings.length > 0 || all.items.some((i) => i.k === "when" && (hasLines(i.then) || hasLines(i.else)))

  const writes = (all: Sources): boolean => writesLocal(all.bindings) || all.items.some((i) => i.k === "when" && (writes(i.then) || writes(i.else)))

  /** The last of `given`, in the order of the sources, that is there. Only the first one may be there always: what is before that is not
   * read. */
  const last = (given: readonly Given[], slot: Slot): Given => {
    const base = given[0]!.always ? given[0] : undefined
    const options = given.slice(base === undefined ? 0 : 1).map((g) => g.text).reverse()
    if (base !== undefined && options.length === 0) return base
    const found = options.length === 1 ? options[0]! : `(_root_.List.findSome? (fun (o : _root_.Option ${typeOf(slot)}) => o) [${options.join(", ")}])`
    return base === undefined ? { always: false, text: found } : { always: true, text: `(_root_.Option.getD ${found} ${base.text})` }
  }

  const plain = (item: MergeItem, slot: Slot): Given => {
    if (item.k === "props") return { always: true, text: arg(item.fields.get(slot.name)!.doc) }
    const { field: source, read: from } = spreadField(item.value, slot.name, ctx)!
    const read = from(item.name)
    if (!source.optional) return { always: true, text: spreadReadAt(read, source, slot, ctx) }
    const present = spreadPresentAt(read, source, slot, ctx)
    return { always: false, text: slot.optional ? `(_root_.Option.map ${holdsBothNils(slot) ? "TsLean.Nilable.ofNullOption" : "_root_.Option.some"} ${present})` : present }
  }

  const option = (given: Given | undefined): string => (given === undefined ? "none" : given.always ? `(some ${given.text})` : given.text)

  /** What `all` gives the slots `wanted`, the lines it takes, and the `let`s they are read under. */
  const resolved = (all: Sources, wanted: readonly Slot[]): { readonly lines: readonly string[]; readonly lets: readonly string[]; readonly given: ReadonlyMap<Slot, Given> } => {
    // From the last source to the first: the slots that no later one always gives, and whether it is one `if` of lines.
    const asked = new Map<MergeItem | Conditional, { readonly slots: readonly Slot[]; readonly runs: boolean }>()
    let open = wanted
    // Does a line after it write a local?
    let later = false
    for (const item of [...all.items].reverse()) {
      if (item.k === "when") later ||= writesLocal(all.bindings.slice(item.at))
      const runs = item.k === "when" && (later || hasLines(item.then) || hasLines(item.else))
      asked.set(item, { slots: open.filter((slot) => gives(item, slot)), runs })
      open = open.filter((slot) => !always(item, slot))
      later ||= item.k === "when" && (writes(item.then) || writes(item.else))
    }
    const lines: string[] = []
    const lets = [...all.lets]
    const found = new Map<Slot, Given[]>(wanted.map((slot) => [slot, []]))
    let done = 0
    for (const item of all.items) {
      const { slots, runs } = asked.get(item)!
      if (item.k !== "when") {
        for (const slot of slots) found.get(slot)!.push(plain(item, slot))
        continue
      }
      const [a, b] = [resolved(item.then, slots), resolved(item.else, slots)]
      const both = slots.map((slot) => always(item, slot))
      const parts = (branch: typeof a): readonly string[] => slots.map((slot, i) => (both[i]! ? branch.given.get(slot)!.text : option(branch.given.get(slot))))
      const [inThen, inElse] = [parts(a), parts(b)]
      if (!runs) {
        pushAll(lets, [...a.lets, ...b.lets])
        slots.forEach((slot, i) => found.get(slot)!.push({ always: both[i]!, text: arg(paren(leanIf(item.test, raw(inThen[i]!), raw(inElse[i]!)))) }))
        continue
      }
      pushAll(lines, all.bindings.slice(done, item.at))
      done = item.at
      const bound = slots.length === 0 ? { binding: "let _ ← ", name: "_" } : bindMonadic("given", "", ctx)
      const types = slots.length === 0 ? "Unit" : slots.map((slot, i) => (both[i]! ? typeOf(slot) : `_root_.Option ${typeOf(slot)}`)).join(" × ")
      const branch = (of: typeof a, values: readonly string[]): string[] => [...of.lines, ...of.lets, `pure (${values.length === 1 ? values[0]! : `(${values.join(", ")})`} : ${types})`]
      pushAll(lines, conditionalBinding(bound, item.test, branch(a, inThen), branch(b, inElse)))
      slots.forEach((slot, i) => found.get(slot)!.push({ always: both[i]!, text: tupleProjection(bound.name, i, slots.length) }))
    }
    pushAll(lines, all.bindings.slice(done))
    return { lines, lets, given: new Map([...found].flatMap(([slot, given]) => (given.length === 0 ? [] : [[slot, last(given, slot)] as const]))) }
  }

  const all = emitted(sources)
  const { lines, lets, given } = resolved(all, target.fields)
  const checks = tags.flatMap(([name, tag]) => mergedTag(all.items.filter((i): i is MergeItem => i.k !== "when"), name, tag, ctx))
  const assigns = target.fields.map((slot) => {
    const value = given.get(slot)
    if (value?.always === true) return { name: projName(slot.name), value: value.text }
    if (!slot.optional) return missing(slot.name, sources, ctx)
    return { name: projName(slot.name), value: value === undefined ? absentAt(slot) : `(_root_.Option.getD ${value.text} ${absentAt(slot)})` }
  })
  return { bindings: [...lines, ...checks], doc: raw(`(${lets.map((l) => `${l}; `).join("")}${recordTerm(assigns, type)})`) }
}

/** A key that the type of a literal requires and that no source always gives. The checker says that `...(t && b)` gives the keys of `b`
 * where the type of `t` is a type parameter or a template type, and a falsy `t` gives none (T-P6-790). A key that no conditional spread
 * may give is missing in no program. */
function missing(name: string, sources: readonly ObjectSource[], ctx: DeclarationScope): never {
  if (!sources.some((source) => source.k === "when" && mayGive(source, name, ctx))) throw new Error(`ts-lean internal error: spreadMerge required field ${name} has no source (the checker rejects an object literal that misses a required property)`)
  return refuse("TSL-E500", `an object literal whose type requires the key \`${name}\`, which a conditional spread may leave out, has no emission: JavaScript makes an object without it — write \`...(t ? { ${name}: … } : {})\``)
}
