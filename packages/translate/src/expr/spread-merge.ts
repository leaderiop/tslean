import { pushAll } from "@ts-lean/tsir"
import type { ObjectSource, TsirExpr } from "@ts-lean/tsir"
import { spreadPresentAt, spreadReadAt } from "../convert.ts"
import { ident, leanIf, paren, raw } from "../leandoc.ts"
import type { LeanDoc } from "../leandoc.ts"
import { projName } from "../names.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { recordDecl, tupleOf } from "./declared-types.ts"
import type { RecordDecl } from "./declared-types.ts"
import { arg, bindMonadic, conditionalBinding, recordTerm, render, tyOf } from "./emission.ts"
import type { Emission } from "./emission.ts"
import { emitExpr } from "./emit.ts"
import { FLAT_CHAIN_MIN, JOIN_RUN, flatChains } from "./flat-chains.ts"
import { requireField } from "./held.ts"
import { mergedTag } from "./tags.ts"
import type { GivenField, MergeItem } from "./tags.ts"
import { recordTags } from "./type-relations.ts"

/* Object literals with several sources. */

/** One source's contribution to one slot of a `spreadMerge`: an explicit property's value, or a spread record's field, whose
 * `read` is refused where the record does not hold it ({@link requireField}). */
type Supplier =
  | { readonly k: "props"; readonly doc: LeanDoc }
  | { readonly k: "spread"; readonly read: () => string; readonly source: RecordDecl["fields"][number] }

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
 * sources itself, so a fallible term of the untaken branch never runs. */
export function emitSpreadMerge(expr: Extract<TsirExpr, { readonly k: "spreadMerge" }>, ctx: DeclarationScope): Emission {
  const target = recordDecl(expr.type, ctx)
  if (target === undefined) throw new Error("ts-lean internal error: spreadMerge needs a record type (the front lowers an object literal only at a declared record type)")
  const type = tyOf(expr.type, ctx)

  const mergeTerm = (items: readonly MergeItem[], lets: readonly string[]): LeanDoc => {
    const assigns = target.fields.map((slot) => {
      // The sources that supply this slot, in source order.
      const suppliers = items.flatMap((item): readonly Supplier[] => {
        if (item.k === "props") {
          const f = item.fields.get(slot.name)
          return f === undefined ? [] : [{ k: "props", doc: f.doc }]
        }
        const source = item.decl.fields.find((f) => f.name === slot.name)
        return source === undefined ? [] : [{ k: "spread", read: () => { requireField(item.value, slot.name, ctx); return `${item.name}.${projName(slot.name)}` }, source }]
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
        const items = refining.map((s) => spreadPresentAt(s.read(), s.source, slot, ctx)).reverse()
        if (slot.optional && acc !== undefined) items.push(acc)
        const found = `(_root_.List.findSome? (fun o => o) [${items.join(", ")}])`
        acc = slot.optional ? found : `(${found}.getD ${acc})`
      } else for (const s of refining) acc = spreadReadAt(s.read(), s.source, slot, ctx, acc)
      if (acc === undefined) {
        if (!slot.optional) throw new Error(`ts-lean internal error: spreadMerge required field ${slot.name} has no source (the checker rejects an object literal that misses a required property)`)
        acc = "none"
      }
      return { name: projName(slot.name), value: acc }
    })
    return raw(`(${lets.map((l) => `${l}; `).join("")}${recordTerm(assigns, type)})`)
  }

  const emitFrom = (sources: readonly ObjectSource[], done: readonly MergeItem[], doneLets: readonly string[]): Emission => {
    const bindings: string[] = []
    const items = [...done]
    const lets = [...doneLets]
    for (const [index, source] of sources.entries()) {
      if (source.k === "props") {
        const fields = new Map<string, GivenField>()
        for (const f of source.fields) {
          const e = emitExpr(f.value, ctx)
          pushAll(bindings, e.bindings)
          fields.set(f.name, { ...f, doc: e.doc })
        }
        items.push({ k: "props", fields })
      } else if (source.k === "spread") {
        const decl = recordDecl(source.value.type, ctx)
        if (decl === undefined && tupleOf(source.value.type, ctx) !== undefined) return refuse("TSL-E500", "the spread of a tuple into an object literal has no emission (a tuple is a product, not a record)")
        if (decl === undefined) throw new Error("ts-lean internal error: spreadMerge spread of a non-record (the front refuses a spread of anything but a declared record, TSL-E103/E104/E106/E216; a tuple is refused above)")
        const e = emitExpr(source.value, ctx, { lands: false })
        const term = arg(e.doc)
        pushAll(bindings, e.bindings)
        if (e.doc.k === "ident") {
          items.push({ k: "spread", name: render(e.doc), decl, value: source.value, term })
        } else if (flatChains.enabled && lets.length >= JOIN_RUN) {
          // Each `let` holds the ones after it: past this many, a source is read where it is used (T-P6-234). It is a pure term.
          items.push({ k: "spread", name: term, decl, value: source.value, term })
        } else {
          const name = ctx.names.fresh("spread")
          lets.push(`let ${name} := ${render(e.doc)}`)
          items.push({ k: "spread", name, decl, value: source.value, term })
        }
      } else {
        const test = emitExpr(source.test, ctx)
        pushAll(bindings, test.bindings)
        const rest = sources.slice(index + 1)
        const a = emitFrom([...source.then, ...rest], items, lets)
        const b = emitFrom([...source.else, ...rest], items, lets)
        if (a.bindings.length === 0 && b.bindings.length === 0) {
          return { bindings, doc: paren(leanIf(test.doc, a.doc, b.doc)) }
        }
        const bound = bindMonadic("merge", "", ctx)
        const branch = (e: Emission): string[] => [...e.bindings, `pure ${arg(e.doc)}`]
        return { bindings: [...bindings, ...conditionalBinding(bound, render(test.doc), branch(a), branch(b))], doc: ident(bound.name) }
      }
    }
    // A later source may replace the tag an earlier one gives, so the tag of the record is checked once every source has given its own.
    const checks = [...recordTags(expr.type, ctx)].flatMap(([name, tag]) => mergedTag(items, name, tag, ctx))
    return { bindings: [...bindings, ...checks], doc: mergeTerm(items, lets) }
  }

  return emitFrom(expr.sources, [], [])
}
