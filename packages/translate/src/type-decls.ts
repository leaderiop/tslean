import { pushAll, metAgain } from "@ts-lean/tsir"
import { docCommentText, lineCommentText } from "./print.ts"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import type { ShapedDecl } from "./shapes.ts"
import type { TypeDecls } from "./types.ts"
import type { LeanNames } from "./lean-names.ts"
import { largeDeclaration } from "./large-types.ts"
import { blamed } from "./defects.ts"
import type { DeclRefusal } from "./program.ts"
import type { TranslatorCode } from "./refusal.ts"
import { canonicalShape, isShaped, structureFields, typeText } from "./shapes.ts"
import { declEdges, declarationGroups, isRecursive, mentionedFirst } from "@ts-lean/tsir"
import { UNION_SITE_LINE, unionHelperLines, unionInductiveLines, unionMemberIdents } from "./unions.ts"
import { assertNever } from "./refusal.ts"
import { TYPEOF_UNION_SITE_LINE, typeofUnionHelperLines, typeofUnionInductiveLines, typeofUnionMemberIdents } from "./typeof-unions.ts"

/** What {@link emitTypes} emits for a module: the lines, the 0-based line of each type declaration (the line holding
 * its site name, or its refusal comment), and the declarations it refused (`TSL-E503`, `TSL-E500`; `TSL-E599` for an error of ours, and `TSL-E507` for what holds such a type) with why. */
export interface TypeEmission {
  readonly lines: readonly string[]
  readonly sites: ReadonlyMap<string, number>
  readonly refused: ReadonlyMap<string, DeclRefusal>
}

/** Type declarations for the module (T-P2-09-F3): function parameters,
 * results and fields are emitted with their MAPPED types, so a field
 * projection on a record-typed parameter is an ordinary Lean structure
 * projection. Records become `structure`s, enums are string-literal unions —
 * `abbrev Enum_X := TsLean.JsString` — aliases abbreviate their target, and
 * a union is an `inductive` with one constructor per member (`unions.ts`,
 * T-P0-29; `typeof-unions.ts`, T-P6-08). A record or a union that does not
 * reach itself is declared once for the program and abbreviated here
 * (`shapes.ts`). Declarations are ordered so every referenced type
 * precedes its users; a RECURSIVE or MUTUALLY RECURSIVE group (a strongly
 * connected component of the declaration graph, `@ts-lean/tsir` groups.ts)
 * is emitted at once: a single self-recursive record as a plain recursive
 * `structure`, anything larger inside one `mutual … end` block. Lean 4.34
 * accepts `structure` and `inductive` members in one `mutual` block and
 * nested occurrences through `List`/`Option`/`×` (measured, T-P0-29
 * frontier report); `deriving` cannot see through a recursive family and is
 * never requested for one. */
export function emitTypes(mod: TsirModule, program: TypeDecls, names: LeanNames): TypeEmission {
  const decls: TypeDecls = new Map(mod.types.map((d) => [d.id as string, d]))
  const lines: string[] = []
  const sites = new Map<string, number>()
  const refused = new Map<string, DeclRefusal>()
  /** A declaration without an emission is a type nothing is known of, so that its name exists; what uses it is refused too. */
  const refuseType = (decl: TsirTypeDecl, code: TranslatorCode, detail: string, because?: string): void => {
    mark(decl.id)
    refused.set(decl.id, { code, detail, ...(because === undefined ? {} : { because }) })
    lines.push(`-- ${code}: ${detail}`, `opaque ${names.site(decl.id, decl.k)} : Type`)
  }
  /** The declaration `id` is placed `offset` lines after the next line pushed. */
  const mark = (id: string, offset = 0): void => {
    sites.set(id, lines.length + offset)
  }
  const byId = new Map(mod.types.map((d) => [d.id as string, d]))
  const graph = new Map(mod.types.map((d) => [d.id, d]))
  const groups = declarationGroups(graph)
  // Every type a declaration mentions is a qualified reference (`LeanNames.ref`,
  // T-P2-55); `program` names the kind of another module's declaration.
  const tctx = { decls, program, names, err: "TsLean.TslValue" }
  const depsOf = (decl: TsirTypeDecl): string[] => declEdges(decl).map((edge) => edge.id)

  const structureLines = (decl: Extract<TsirTypeDecl, { k: "record" }>, indent: string): string[] => {
    const out = [`${indent}structure ${names.site(decl.id, "record")} where`]
    for (const field of structureFields(decl.fields, names.root, (type, captured) => typeText(type, { ...tctx, captured }))) out.push(`${indent}  ${field.line}`)
    if (decl.fields.length === 0) out.push(`${indent}  unit : Unit := ()`)
    return out
  }

  /** The declaration as an abbreviation of its canonical shape, with an alias for each of the names `under` it; `false` when it has none. */
  const abbreviated = (decl: ShapedDecl, under: readonly string[] = []): boolean => {
    const shape = canonicalShape(decl, program, names)
    if (shape === undefined) return false
    const name = names.site(decl.id, decl.k)
    lines.push(`/-- \`${docCommentText(decl.name)}\`: the canonical shape \`${shape.name}\` (structural identity, ${decl.k === "record" ? "T-P2-09-F4" : "T-P6-295"}). -/`)
    mark(decl.id)
    lines.push(`abbrev ${name} := ${shape.qualified}`)
    if (under.length > 0) lines.push(`namespace ${name}`, `export ${shape.qualified} (${under.join(" ")})`, `end ${name}`)
    return true
  }

  const emitDecl = (decl: TsirTypeDecl): void => {
    switch (decl.k) {
      case "record": {
        if (abbreviated(decl)) break
        mark(decl.id)
        pushAll(lines, structureLines(decl, ""))
        break
      }
      case "enum":
        lines.push(`/-- \`${docCommentText(decl.name)}\`: a union of string literals (${decl.members.map(docCommentText).join(" | ")}). -/`)
        mark(decl.id)
        lines.push(`abbrev ${names.site(decl.id, "enum")} := TsLean.JsString`)
        break
      case "alias":
        mark(decl.id)
        lines.push(`abbrev ${names.site(decl.id, "alias")} := ${typeText(decl.target, tctx)}`)
        break
      case "union":
        if (abbreviated(decl, unionMemberIdents(decl))) break
        mark(decl.id, UNION_SITE_LINE)
        pushAll(lines, unionInductiveLines(names, decl))
        pushAll(lines, unionHelperLines(names, decl))
        break
      case "typeofUnion":
        if (abbreviated(decl, typeofUnionMemberIdents(decl, program))) break
        mark(decl.id, TYPEOF_UNION_SITE_LINE)
        pushAll(lines, typeofUnionInductiveLines(names, decl, program))
        pushAll(lines, typeofUnionHelperLines(names, decl, program))
        break
      default:
        assertNever(decl, "TSIR type declaration")
    }
  }

  // Each member asks for its group, which can be all the types of the program.
  const known = new Map<readonly string[], readonly string[]>()
  const groupOf = (id: string): readonly string[] => {
    const group = groups.get(id)
    if (group === undefined) return byId.has(id) ? [id] : []
    let own = known.get(group)
    if (own === undefined) known.set(group, (own = group.filter((member) => byId.has(member))))
    return own
  }
  // A group is known by its first member. What it mentions outside itself comes before it.
  const headOf = (id: string): string => groupOf(id)[0]!
  const mentioned = (head: string): readonly string[] => groupOf(head).flatMap((member) => depsOf(byId.get(member)!)).filter((dep) => byId.has(dep)).map(headOf)
  const emitGroupOf = (head: string): void => {
    const decl = byId.get(head)!
    // Lean does not build it (T-P6-448). The members of a group reach each other, so they have one answer.
    if (largeDeclaration(decl.id, program) !== undefined) {
      for (const member of groupOf(head)) {
        const { code, detail, because } = largeDeclaration(member, program)!
        refuseType(byId.get(member)!, code, lineCommentText(`type ${byId.get(member)!.name}${code === "TSL-E599" ? ":" : ""} ${detail}`), because)
      }
      return
    }
    if (!isRecursive(graph, groups, decl.id)) return emitDecl(decl)
    const members = groupOf(head).map((id) => byId.get(id)!)
    // The whole recursive group at once, in module declaration order.
    const ordered = mod.types.filter((d) => members.includes(d))
    // An alias cannot be a member of a `mutual` block (an `abbrev` is not an
    // inductive family). Where it sits on a cycle, the members that mention it
    // get its target expanded in place, and the alias is emitted after the block
    // as the abbreviation it is. An alias that reaches itself through aliases
    // and containers ONLY (`type J = ReadonlyArray<J>`) denotes no inductive
    // family: it is refused (`TSL-E503`) and stays an `opaque` type (the
    // front-end never produces an alias declaration; this is the guard for a
    // foreign TSIR). These are the alias DECLARATIONS of the group being emitted (a kind dispatch over the group, and a
    // declaration-graph walk through containers in `reachesAlias`/`expandAliases`), not a reference resolved to its
    // target: the declaration lens does not apply (T-VAL-08).
    const aliases = new Map(ordered.filter((d): d is Extract<TsirTypeDecl, { k: "alias" }> => d.k === "alias").map((d) => [d.id as string, d]))
    const cyclic = new Set([...aliases.values()].filter((a) => reachesAlias(a.target, a.id as string, aliases, new Set())).map((a) => a.id as string))
    for (const a of aliases.values()) {
      if (!cyclic.has(a.id as string)) continue
      refuseType(a, "TSL-E503", `type alias ${lineCommentText(a.name)} is recursive through aliases and containers only; that denotes no inductive family and is not emitted`)
    }
    emitGroup(ordered.filter((d) => !cyclic.has(d.id as string)), new Map([...aliases].filter(([id]) => !cyclic.has(id))))
  }

  /** One `mutual` group (or a single recursive record), with the aliases of
   * the group expanded inside its members and emitted after it. */
  const emitGroup = (ordered: readonly TsirTypeDecl[], aliases: ReadonlyMap<string, Extract<TsirTypeDecl, { k: "alias" }>>): void => {
    const nonAliases = ordered.filter(isShaped).map((d) => (d.k === "record" ? { ...d, fields: d.fields.map((f) => ({ ...f, type: expandAliases(f.type, aliases) })) } : d))
    // The members of a group have a shape together: each reaches the others.
    if (nonAliases.length > 0 && canonicalShape(nonAliases[0]!, program, names) !== undefined) {
      for (const member of nonAliases) emitDecl(member)
    } else if (nonAliases.length === 1 && nonAliases[0]!.k === "record") {
      mark(nonAliases[0]!.id)
      pushAll(lines, structureLines(nonAliases[0]!, ""))
    } else if (nonAliases.length > 0) {
      lines.push("mutual")
      for (const member of nonAliases) {
        mark(member.id, member.k === "union" ? UNION_SITE_LINE : member.k === "typeofUnion" ? TYPEOF_UNION_SITE_LINE : 0)
        if (member.k === "record") pushAll(lines, structureLines(member, "  "))
        else if (member.k === "union") pushAll(lines, unionInductiveLines(names, member, "  "))
        else pushAll(lines, typeofUnionInductiveLines(names, member, program, "  "))
      }
      lines.push("end")
      for (const member of nonAliases) {
        if (member.k === "union") pushAll(lines, unionHelperLines(names, member))
        else if (member.k === "typeofUnion") pushAll(lines, typeofUnionHelperLines(names, member, program))
      }
    }
    for (const a of aliases.values()) {
      if (ordered.includes(a)) {
        mark(a.id)
        lines.push(`abbrev ${names.site(a.id, "alias")} := ${typeText(a.target, tctx)}`)
      }
    }
  }
  mentionedFirst(mod.types.map((decl) => headOf(decl.id)), mentioned).forEach((head) => blamed(head, mod.path, () => emitGroupOf(head)))
  return { lines, sites, refused }
}

/** Whether `type` reaches the alias `target` through aliases and containers
 * (`array`/`option`/`tuple`/`map`/`set`/`fn`/`lib`) without passing a record or
 * a union: the alias-only recursion that denotes no inductive family. */
function reachesAlias(type: TsirType, target: string, aliases: ReadonlyMap<string, Extract<TsirTypeDecl, { k: "alias" }>>, visited: Set<string | object>): boolean {
  if (metAgain(type, visited)) return false
  switch (type.k) {
    case "ref": {
      if (type.decl === target) return true
      const next = aliases.get(type.decl)
      if (next === undefined || visited.has(type.decl)) return false
      visited.add(type.decl)
      return reachesAlias(next.target, target, aliases, visited)
    }
    case "array": return reachesAlias(type.elem, target, aliases, visited)
    case "option": return reachesAlias(type.some, target, aliases, visited)
    case "set": return reachesAlias(type.elem, target, aliases, visited)
    case "tuple": return type.elems.some((e) => reachesAlias(e, target, aliases, visited))
    case "map": return reachesAlias(type.key, target, aliases, visited) || reachesAlias(type.value, target, aliases, visited)
    case "fn": return type.params.some((p) => reachesAlias(p, target, aliases, visited)) || reachesAlias(type.result, target, aliases, visited)
    case "lib": return type.args.some((a) => reachesAlias(a, target, aliases, visited))
    default: return false
  }
}

/** `type` with every reference to one of `aliases` replaced by the alias's
 * target (recursively): what a member of a `mutual` group mentions in place of
 * an alias it cannot reference by name. The caller excludes the aliases that
 * cycle among themselves, so this terminates. */
function expandAliases(type: TsirType, aliases: ReadonlyMap<string, Extract<TsirTypeDecl, { k: "alias" }>>, made: Map<TsirType, TsirType> = new Map()): TsirType {
  const known = made.get(type)
  if (known !== undefined) return known
  const expanded = expandParts(type, aliases, (part) => expandAliases(part, aliases, made))
  made.set(type, expanded)
  return expanded
}

function expandParts(type: TsirType, aliases: ReadonlyMap<string, Extract<TsirTypeDecl, { k: "alias" }>>, expand: (part: TsirType) => TsirType): TsirType {
  switch (type.k) {
    case "ref": {
      const alias = aliases.get(type.decl)
      return alias === undefined ? type : expand(alias.target)
    }
    case "array": return { ...type, elem: expand(type.elem) }
    case "option": return { ...type, some: expand(type.some) }
    case "set": return { ...type, elem: expand(type.elem) }
    case "tuple": return { ...type, elems: type.elems.map(expand) }
    case "map": return { ...type, key: expand(type.key), value: expand(type.value) }
    case "fn": return { ...type, params: type.params.map(expand), result: expand(type.result) }
    case "lib": return { ...type, args: type.args.map(expand) }
    default: return type
  }
}
