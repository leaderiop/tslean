import { allFields, recordOf, resolveDecl } from "./decls.ts"
import type { DeclTable } from "./decls.ts"
import type { ObjectSource, TsirTag, TsirType, TsirTypeDecl } from "./schema.ts"

/* Which variant of a tagged union an object literal with several sources is (T-P6-462, T-P6-346). The front end, the emission and the
 * reference run ask it here, so they give one answer. */

type UnionDecl = Extract<TsirTypeDecl, { readonly k: "union" }>

/** The tag these sources give a value of the tagged union `union` that has the tag `before`: that of the last one that has it. `null`
 * when the program does not fix it: a value that is no literal, a spread of a value that may not have it, or a conditional whose
 * sides end with different ones. `undefined` when none of them has it. */
export function writtenTag(sources: readonly ObjectSource[], union: UnionDecl, decls: DeclTable, before?: TsirTag | null): TsirTag | null | undefined {
  const literalOf = (type: TsirType): TsirTag | null => (type.k === "lit" && typeof type.value !== "number" ? type.value : null)
  let tag = before
  for (const source of sources) {
    if (source.k === "when") {
      const [then, other] = [writtenTag(source.then, union, decls, tag), writtenTag(source.else, union, decls, tag)]
      tag = then === other ? then : null
    } else if (source.k === "props") {
      const written = source.fields.findLast((field) => field.name === union.tagField)
      if (written !== undefined) tag = literalOf(written.value.type)
    } else {
      const record = recordOf(source.value.type, decls)
      const field = record === undefined ? undefined : allFields(record).find((each) => each.name === union.tagField)
      if (field !== undefined) tag = field.optional ? null : literalOf(field.type)
    }
  }
  return tag
}

/** The record of the variant of `union` that a literal with these sources is, by the tag they give it. */
export function writtenVariant(sources: readonly ObjectSource[], union: UnionDecl, decls: DeclTable): UnionDecl["variants"][number] | undefined {
  const tag = writtenTag(sources, union, decls)
  return union.variants.find((variant) => variant.tag === tag)
}

/** How many ways there are through the conditionals of `sources`. */
export const waysThrough = (sources: readonly ObjectSource[]): number => sources.reduce((ways, s) => (s.k === "when" ? ways * (waysThrough(s.then) + waysThrough(s.else)) : ways), 1)

/** Each way through the conditionals of `sources`, as the sources taken on it, in their order. */
export function waysOf(sources: readonly ObjectSource[]): readonly (readonly ObjectSource[])[] {
  return sources.reduce<readonly (readonly ObjectSource[])[]>((ways, source) => {
    const taken = source.k === "when" ? [...waysOf(source.then), ...waysOf(source.else)] : [[source]]
    return ways.flatMap((way) => taken.map((more) => [...way, ...more]))
  }, [[]])
}

/** A `spreadMerge` at a tagged union as the ways through it, each with the record of the variant it makes; one way for a merge that makes a record. */
export function mergesOf(sources: readonly ObjectSource[], type: TsirType, decls: DeclTable): readonly { readonly sources: readonly ObjectSource[]; readonly type: TsirType }[] {
  const decl = resolveDecl(type, decls)
  if (decl?.k !== "union") return [{ sources, type }]
  return waysOf(sources).flatMap((way) => {
    const variant = writtenVariant(way, decl, decls)
    return variant === undefined ? [] : [{ sources: way, type: { k: "ref", decl: variant.record } as TsirType }]
  })
}
