import type { Diagnostic } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TsirField, TsirVariant } from "@ts-lean/tsir"
import type { Node, VariableStatement } from "../tsapi.ts"
import { SyntaxKind, certain } from "../tsapi.ts"
import { cookQuotedLiteral } from "../lower/literal-text.ts"
import { caches, declareType } from "./context.ts"
import type { CheckerType, TypeMapContext } from "./context.ts"
import { isDiagnostic, typeDiagnostic } from "./codes.ts"
import { declIdOrRefusal, propertyNameOf, registerVariantRecords, synthesizedName } from "./naming.ts"
import { unionIdentity, variantRecordIdentity } from "./map-type.ts"
import { objectRecordOf } from "./structural.ts"

// --- Schema.Union-derived alias targets (T-P1-15) ---------------------------
//
// `export type ValueRef = typeof ValueRef.Type` where
// `const ValueRef = Schema.Union([...])`: the schema wrapper hides the
// carried type from every checker relation, so the member structs are read
// off the initializer call's SYNTAX. Members must be
// `Schema.Struct({ _tag: Schema.Literal(tag), ... })` with schema-primitive
// property values; anything else refuses with TSL-E103 (sharp detail).

export function qualifiedTextOf(node: Node | undefined): string | undefined {
  if (node === undefined) return undefined
  // Remote handles serve fields through a proxy trap: direct access works
  // while `in` reports the key absent. QualifiedName uses left/right;
  // PropertyAccess uses expression/name.
  const view = node as unknown as { text?: string; expression?: Node; name?: Node; left?: Node; right?: Node }
  if (view.text !== undefined) return view.text
  if (view.left !== undefined && view.right !== undefined) {
    const base = qualifiedTextOf(view.left)
    const prop = qualifiedTextOf(view.right)
    if (base !== undefined && prop !== undefined) return `${base}.${prop}`
  }
  const left = qualifiedTextOf(view.expression)
  const right = qualifiedTextOf(view.name)
  if (left !== undefined && right !== undefined) return `${left}.${right}`
  return right ?? left
}

interface SchemaStructProperty {
  name: string
  valueText: string
}

/** Split a comma-separated list at depth zero (brackets, braces, parens and
 * string literals respected). */
function splitTopLevel(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let inString: string | undefined
  let escaped = false
  let current = ""
  for (const ch of text) {
    if (inString !== undefined) {
      current += ch
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === inString) inString = undefined
      continue
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inString = ch
      current += ch
      continue
    }
    if (ch === "(" || ch === "[" || ch === "{") depth += 1
    if (ch === ")" || ch === "]" || ch === "}") depth -= 1
    if (ch === "," && depth === 0) {
      parts.push(current)
      current = ""
      continue
    }
    current += ch
  }
  if (current.trim() !== "") parts.push(current)
  return parts
}

function topLevelComma(text: string): number {
  let depth = 0
  let inString: string | undefined
  let escaped = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inString !== undefined) {
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === inString) inString = undefined
      continue
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inString = ch
      continue
    }
    if (ch === "(" || ch === "[" || ch === "{") depth += 1
    if (ch === ")" || ch === "]" || ch === "}") depth -= 1
    if (ch === "," && depth === 0) return i
  }
  return -1
}


/** A union member's tag and fields read from its SCHEMA const initializer
 * (`const SubjectRef = Schema.TaggedStruct("SubjectRef", { … })` /
 * `Schema.Struct({ _tag: …, … })`). The checker's property table on these
 * schema-wrapper types hides the carried fields, so the declaration TEXT is
 * the reliable source (T-P1-17). */
export function schemaMemberShape(
  ctx: TypeMapContext,
  member: CheckerType,
  tagField: string,
  at: Node,
  depth: number,
  memberName?: string,
): { tag: string; fields: TsirField[] } | undefined {
  const memberSymbol = certain(() => ctx.adapter.typeSymbol(member))
  const symbolName = memberName ?? (memberSymbol === undefined ? undefined : ctx.adapter.symbolName(memberSymbol))
  if (symbolName === undefined || symbolName === "") return undefined
  const constText = schemaConstTextOf(ctx, symbolName)
  if (constText === undefined) return undefined
  const trimmed = constText.trim()
  let tagValue: string | undefined
  let fields: TsirField[] = []
  if (trimmed.startsWith("Schema.TaggedStruct(")) {
    const tagged = schemaTaggedStruct(trimmed)
    if (tagged === undefined) return undefined
    tagValue = tagged.tag
    fields.push({ name: "_tag", type: { k: "lit", value: tagged.tag }, optional: false })
    for (const prop of tagged.props) {
      const mapped = mapSchemaTypeText(ctx, prop.valueText, at, depth + 1)
      if (mapped === undefined || isDiagnostic(mapped)) return undefined
      fields.push({ name: prop.name, type: mapped, optional: false })
    }
  } else if (trimmed.startsWith("Schema.Struct(")) {
    const props = schemaStructProperties(trimmed)
    if (props === undefined) return undefined
    for (const prop of props) {
      if (prop.name === tagField) {
        const rawTag = schemaLiteralValue(prop.valueText)
        if (typeof rawTag !== "string") return undefined
        tagValue = rawTag
        continue
      }
      const mapped = mapSchemaTypeText(ctx, prop.valueText, at, depth + 1)
      if (mapped === undefined || isDiagnostic(mapped)) return undefined
      fields.push({ name: prop.name, type: mapped, optional: false })
    }
    if (tagValue === undefined) return undefined
  } else {
    return undefined
  }
  return { tag: tagValue, fields }
}

function schemaStructProperties(structText: string): readonly SchemaStructProperty[] | undefined {
  const open = structText.indexOf("(")
  const close = structText.lastIndexOf(")")
  if (open === -1 || close <= open) return undefined
  const body = structText.slice(open + 1, close).trim()
  return schemaObjectProperties(body)
}

/** `Schema.TaggedStruct("Tag", { … })` read from its initializer text
 * (T-P2-52): the tag is the first argument as ONE whole quoted literal,
 * cooked (`"\uD800"` is one code unit, `"a\"b"` three), and the second
 * argument an object literal of plain or quoted keys. A non-literal tag, a
 * spread or computed field, a `_tag` field of its own, or any trailing text
 * (`.pipe(…)`) is outside the subset: `undefined`, which the callers refuse. */
function schemaTaggedStruct(text: string): { tag: string; props: readonly SchemaStructProperty[] } | undefined {
  const trimmed = text.trim()
  const head = "Schema.TaggedStruct("
  if (!trimmed.startsWith(head) || !trimmed.endsWith(")")) return undefined
  const inner = trimmed.slice(head.length, -1).trim()
  const comma = topLevelComma(inner)
  if (comma === -1) return undefined
  const tag = cookQuotedLiteral(inner.slice(0, comma).trim())
  if (tag === undefined) return undefined
  const props = schemaObjectProperties(inner.slice(comma + 1).trim())
  if (props === undefined || props.some((p) => p.name === "_tag")) return undefined
  return { tag, props }
}

function schemaObjectProperties(body: string): readonly SchemaStructProperty[] | undefined {
  if (!(body.startsWith("{") && body.endsWith("}"))) return undefined
  const inner = body.slice(1, -1)
  const out: SchemaStructProperty[] = []
  for (const part of splitTopLevel(inner)) {
    // The key is an identifier or ONE quoted literal, cooked (a quoted key
    // may hold `:`; its body is source text, T-P2-48). Anything else
    // (computed, numeric, shorthand) is outside the subset.
    const trimmed = part.trim()
    const quoted = /^("(?:[^"\\\n\r]|\\[\s\S])*"|'(?:[^'\\\n\r]|\\[\s\S])*')\s*:/.exec(trimmed)
    const plain = quoted === null ? /^([A-Za-z_$][A-Za-z0-9_$]*)\s*:/.exec(trimmed) : null
    const keyText = quoted?.[1] ?? plain?.[1]
    if (keyText === undefined) return undefined
    const name = quoted === null ? keyText : cookQuotedLiteral(keyText)
    const valueText = trimmed.slice((quoted ?? plain)![0].length).trim()
    if (name === undefined || name === "" || valueText === "") return undefined
    out.push({ name, valueText })
  }
  return out
}

function schemaLiteralValue(literalText: string): string | number | boolean | undefined {
  const open = literalText.indexOf("(")
  const close = literalText.lastIndexOf(")")
  if (open === -1 || close <= open) return undefined
  const raw = literalText.slice(open + 1, close).trim()
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw)
  if (raw === "true") return true
  if (raw === "false") return false
  // The quoted text is SOURCE: cooked, never its body (`"\uD800"` is one code
  // unit; T-P2-48). Anything not one whole literal is outside the subset.
  if (raw.startsWith('"') || raw.startsWith("'")) return cookQuotedLiteral(raw)
  return undefined
}

/** Schema value text → TsirType (T-P1-15). `undefined` = outside the
 * subset → the caller refuses with TSL-E103. */
export function mapSchemaTypeText(
  ctx: TypeMapContext,
  text: string,
  at: Node,
  depth: number,
  resolving: Set<string> = new Set<string>(),
): TsirType | Diagnostic | undefined {
  if (depth > 16) return typeDiagnostic(ctx, "TSL-E118", at, "type nesting exceeded the mapper depth bound")
  const trimmed = text.trim()
  // Schema.Unknown and friends: name the construct in the refusal so the
  // residual census class is attributed per-shape (T-P1-17).
  if (trimmed.startsWith("Schema.Unknown")) {
    return typeDiagnostic(ctx, "TSL-E103", at, "Schema.Unknown field — the v0 dialect has no unknown")
  }
  // A bare identifier names a SIBLING schema const: resolve its initializer
  // recursively (cycles fail honestly — the resolving set refuses re-entry).
  if (/^[A-Z][A-Za-z0-9]*$/.test(trimmed)) {
    if (resolving.has(trimmed)) {
      return typeDiagnostic(ctx, "TSL-E103", at, `recursive schema const ${trimmed}`)
    }
    if (resolving.size > 16) return undefined
    const inner = schemaConstTextOf(ctx, trimmed)
    if (inner === undefined) return undefined
    const next = new Set(resolving)
    next.add(trimmed)
    return mapSchemaTypeText(ctx, inner, at, depth + 1, next)
  }
  if (trimmed === "Schema.String") return { k: "str" }
  if (trimmed === "Schema.Finite" || trimmed === "Schema.Number") return { k: "num" }
  if (trimmed === "Schema.Boolean") return { k: "bool" }
  if (trimmed.startsWith("Schema.Literal(")) {
    const value = schemaLiteralValue(trimmed)
    if (value === undefined) return undefined
    return { k: "lit", value }
  }
  if (trimmed.startsWith("Schema.Array(")) {
    const inner = trimmed.slice("Schema.Array(".length, -1).trim()
    const mapped = mapSchemaTypeText(ctx, inner, at, depth + 1)
    if (mapped === undefined || isDiagnostic(mapped)) return mapped
    return { k: "array", elem: mapped, readonly: false }
  }
  // A Struct or TaggedStruct used as a FIELD (or reached through an
  // identifier) is the record the checker path gives the field's type
  // (`objectRecordOf`): a collected union's variant, a named interface, or
  // the anonymous record of these fields. A TaggedStruct carries its cooked
  // tag as a `_tag` literal field, as its `.Type` does (T-P2-62).
  let fields: TsirField[] | undefined
  let props: readonly SchemaStructProperty[] | undefined
  const constructor = trimmed.startsWith("Schema.TaggedStruct(") ? "Schema.TaggedStruct" : "Schema.Struct"
  if (trimmed.startsWith("Schema.TaggedStruct(")) {
    const tagged = schemaTaggedStruct(trimmed)
    if (tagged === undefined) return undefined
    fields = [{ name: "_tag", type: { k: "lit", value: tagged.tag }, optional: false }]
    props = tagged.props
  } else if (trimmed.startsWith("Schema.Struct(")) {
    props = schemaStructProperties(trimmed)
    if (props === undefined) return undefined
    fields = []
  }
  if (fields === undefined || props === undefined) return undefined
  for (const prop of props) {
    const mapped = mapSchemaTypeText(ctx, prop.valueText, at, depth + 1, resolving)
    if (mapped === undefined) {
      return typeDiagnostic(ctx, "TSL-E103", at, `${constructor} property ${prop.name}: outside the schema subset`)
    }
    if (isDiagnostic(mapped)) return mapped
    fields.push({ name: prop.name, type: mapped, optional: false })
  }
  const record = objectRecordOf(ctx, fields, at)
  if (isDiagnostic(record)) return record
  return { k: "ref", decl: record }
}

export function schemaConstTextOf(ctx: TypeMapContext, head: string): string | undefined {
  for (const statement of ctx.sourceFile.statements ?? []) {
    if (statement.kind !== SyntaxKind.VariableStatement) continue
    for (const declaration of (statement as VariableStatement).declarationList.declarations) {
      const nameNode: Node | undefined = declaration.name
      if (nameNode === undefined || propertyNameOf(ctx.adapter, nameNode) !== head) continue
      const initializer: Node | undefined = declaration.initializer
      if (initializer === undefined) return undefined
      return certain(() => ctx.adapter.nodeText(initializer))
    }
  }
  return undefined
}

export function mapSchemaUnionMembers(
  ctx: TypeMapContext,
  unionText: string,
  at: Node,
  depth: number,
  nameHint?: string,
  resolving: Set<string> = new Set<string>(),
): TsirType | Diagnostic {
  // Schema.Union([m1, m2, …]) — the members array literal between the
  // outer parens' first "[" and its matching "]".
  const openBracket = unionText.indexOf("[")
  const closeParen = unionText.lastIndexOf(")")
  if (openBracket === -1 || closeParen <= openBracket) {
    return typeDiagnostic(ctx, "TSL-E103", at, "Schema.Union without a member array literal")
  }
  const arrayText = unionText.slice(openBracket + 1, unionText.lastIndexOf("]", closeParen))
  const memberTexts = splitTopLevel(arrayText)
  const tagField = "_tag"
  const tagValues: string[] = []
  const memberList: (readonly SchemaStructProperty[])[] = []
  for (const memberText of memberTexts) {
    let props = schemaStructProperties(memberText.trim())
    // A TaggedStruct member carries its tag as a cooked VALUE (T-P2-52),
    // never re-encoded as text.
    let taggedTag: string | undefined
    if (props === undefined) {
      // Identifier member: the sibling const's own initializer is the
      // member shape (Schema.Struct) or a nested union (mapped as a named
      // union ref). Cycles refuse honestly via the resolving set.
      const trimmedMember = memberText.trim()
      if (/^[A-Z][A-Za-z0-9]*$/.test(trimmedMember) && !resolving.has(trimmedMember)) {
        const inner = schemaConstTextOf(ctx, trimmedMember)
        if (inner !== undefined && inner.startsWith("Schema.Union(")) {
          const next = new Set(resolving)
          next.add(trimmedMember)
          const nested = mapSchemaUnionMembers(ctx, inner, at, depth + 1, trimmedMember, next)
          if (isDiagnostic(nested)) {
            memberList.length = 0
            break
          }
          const unionDecl = caches(ctx).decls.get((nested as { k: "ref"; decl: string }).decl)
          const tagOfNested = unionDecl !== undefined && unionDecl.k === "union" ? unionDecl.tagField : "_tag"
          void tagOfNested
          // A nested union member keeps its OWN union: the outer union
          // records a variant per nested tag is ambiguous — refuse with a
          // sharp detail instead of guessing.
          memberList.length = 0
          break
        }
        if (inner !== undefined && inner.startsWith("Schema.TaggedStruct(")) {
          // The member const carries its tag as the first argument.
          const tagged = schemaTaggedStruct(inner)
          props = tagged?.props
          taggedTag = tagged?.tag
        } else if (inner !== undefined && inner.startsWith("Schema.Struct(")) {
          props = schemaStructProperties(inner.trim())
        }
      }
    }
    if (props === undefined) {
      memberList.length = 0
      break
    }
    const tagProperty = props.find((p) => p.name === tagField)
    const tagValue: string | number | boolean | undefined =
      taggedTag ?? (tagProperty === undefined ? undefined : schemaLiteralValue(tagProperty.valueText))
    if (typeof tagValue !== "string" || tagValues.includes(tagValue)) {
      tagValues.length = 0
      break
    }
    tagValues.push(tagValue)
    memberList.push(props)
  }
  if (memberList.length === 0) {
    return typeDiagnostic(ctx, "TSL-E103", at, "Schema.Union without literal _tag members")
  }
  const name = nameHint ?? synthesizedName("Union", tagValues)
  // As in `mapDiscriminatedUnion`: only a named union has its id before its members map.
  const namedId = nameHint === undefined ? undefined : declIdOrRefusal(ctx, ctx.sourceFile, name, at)
  if (namedId !== undefined && isDiagnostic(namedId)) return namedId
  if (namedId !== undefined) caches(ctx).ids.set(name, namedId)
  const variants: TsirVariant[] = []
  const tags: string[] = []
  const memberDecls: TsirTypeDecl[] = []
  // This path has no transaction: a refusal undoes the pre-registered name and the variant names reserved so far.
  const abandon = (): void => {
    if (namedId !== undefined) caches(ctx).ids.delete(name)
    for (const decl of memberDecls) caches(ctx).reservedNames.delete(decl.name)
  }
  for (const [index, props] of memberList.entries()) {
    const fields: TsirField[] = []
    let usable = true
    for (const prop of props) {
      if (prop.name === tagField) continue
      const mapped = mapSchemaTypeText(ctx, prop.valueText, at, depth + 1, resolving)
      if (mapped === undefined) {
        usable = false
        break
      }
      if (isDiagnostic(mapped)) {
        usable = false
        break
      }
      fields.push({ name: prop.name, type: mapped, optional: false })
    }
    if (!usable) {
      abandon()
      const tagValue = tagValues[index] ?? "?"
      return typeDiagnostic(ctx, "TSL-E103", at, `Schema.Union member ${tagValue} has a property outside the schema subset`)
    }
    const tagValue = tagValues[index]!
    const variantRecord = variantRecordIdentity(ctx, nameHint, namedId, tagValue, fields, at)
    if (isDiagnostic(variantRecord)) {
      abandon()
      return variantRecord
    }
    const { id: recordId, name: recordName } = variantRecord
    variants.push({ tag: tagValue, record: recordId })
    tags.push(tagValue)
    memberDecls.push({ k: "record", id: recordId, name: recordName, fields, exact: true })
  }
  const identity = unionIdentity(ctx, nameHint, name, tagField, variants, at)
  if (isDiagnostic(identity)) {
    abandon()
    return identity
  }
  const taken = registerVariantRecords(ctx, namedId, variants, memberDecls, at, [])
  if (taken !== undefined) {
    abandon()
    return taken
  }
  caches(ctx).ids.set(identity.name, identity.id)
  declareType(ctx, { k: "union", id: identity.id, name: identity.name, tagField, variants }, at)
  return { k: "ref", decl: identity.id }
}

// --- end Schema.Union-derived alias targets// --- end Schema.Union-derived alias targets ---------------------------------
