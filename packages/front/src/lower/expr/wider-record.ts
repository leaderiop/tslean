import { UNKNOWN_TYPE, alignFunctionParams, unaliased } from "@ts-lean/tsir"
import type { Diagnostic, TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { effectChannels } from "../../adapters/effect.ts"
import { RelatedPairs, noteArgumentNarrowings } from "../../ownership/exact.ts"
import type { ArgumentNarrowing } from "../../ownership/exact.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { declarations, recordClassOf, variantTagFields, withDetachedMapper } from "../../types.ts"
import type { CheckerType, DetachedMapper, RecordClassMembers } from "../../types.ts"
import { variantClassesOf } from "../../types/context.ts"
import { unionMembers } from "../../types/substitution.ts"
import { refuseExpr, resolveModuleDecl } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { ctxSpan } from "./lowered.ts"

/* A value of a wider record type at a record class type (T-P6-67). */

/** T-P6-67: the expression kinds whose value is judged by `widerRecordClassValue` before it is lowered. A literal
 * (object, array), a conditional and a parenthesized or `satisfies` expression are not: their parts are judged where they
 * are lowered, at the part's own position (an element, a branch), and an object literal after its own members
 * (`lowerObjectLiteral`), so T-P6-62's located refusal of a member key stays first. A binary expression is not either:
 * TypeScript gives its operands (`a ?? b`, `a || b`, `p = o`, `(f(), o)`) the contextual type, so each is judged. Nor
 * `new`: a `new C(…)` at a record class type is the class itself or a subclass, whose construction is refused TSL-E205.
 * A function literal is judged too, after its body (`lowerLambda`, `lowerFunctionLike` of a constant, T-P6-103): what it
 * returns is judged at the returned expression, but its parameters' annotations, and a result annotation, are types of its
 * own. */
export const WIDER_VALUE_KINDS: ReadonlySet<number> = new Set<number>([
  SyntaxKind.Identifier,
  SyntaxKind.PropertyAccessExpression,
  SyntaxKind.ElementAccessExpression,
  SyntaxKind.CallExpression,
  SyntaxKind.AwaitExpression,
  SyntaxKind.AsExpression,
  SyntaxKind.TypeAssertionExpression,
  SyntaxKind.NonNullExpression,
])

/** One own property a record class's record would drop: the class, the value's type, the key, and where below the
 * value (`""` the value itself, `[]` an element, `.f` a field, `(param n)` an argument a function takes, `()` its result,
 * `(success)` an Effect's success value). `below`: a value that drops a key itself (`path` is `""`) and has a flow below it
 * too, the first one (T-P6-83). */
interface WiderRecordFlow {
  readonly cls: RecordClassMembers
  readonly key: string
  readonly path: string
  readonly below?: WiderRecordFlow
}

/** T-P6-67: a value whose type is a record with a key beyond the fields of an admitted record class (T-P6-05, T-P6-09),
 * flowing to a position of that class type, is refused TSL-E214, located at the value. TypeScript does not excess-check
 * a value that is not a fresh literal, so `const o = { x: 1, y: 2, z: 3 }; return o` type-checks as a `Pt`, and the
 * translation would convert `o` to the record of `Pt`, dropping `z`, an own property the JavaScript object keeps (the DRT
 * compares an instance of a record class by its own data properties, T-P6-49). The position is the value's contextual
 * type (a return, an argument, an annotated binding, an assignment, a field, an element, an assertion), so one check
 * judges every syntax site; below it the flow is followed through an option, an array, a tuple, a `Set`, a `Map`'s
 * values, a function's parameters and result, an Effect's success value, a record's fields and the variant of a union a
 * record is rebuilt as (T-P6-95). Each part of the value's type is related only to the parts of the
 * contextual type it is assignable to (`TagB` is no `TagA` of `TagA | TagB`). The types are mapped in a detached session,
 * so the check registers no declaration. A key beyond the record is a field of the value's record, or the tag of a union
 * it is a variant of (the variant record leaves the tag out; the object holds it). `undefined` when nothing is dropped. */
export function widerRecordClassValue(ctx: LowerContext, node: Node): Diagnostic | undefined {
  const flows = widerRecordClassFlows(ctx, node)
  const found = flows[0]
  if (found === undefined) return undefined
  const messageOf = ({ cls, key, path }: WiderRecordFlow, type: string): string => {
    const where = path === "" ? "" : ` (at \`${path}\` of the value)`
    return `a value of type \`${type}\` with its own property \`${key}\`${where} flows to the class type ${cls.name}: TypeScript does not excess-check a value that is not a fresh literal, and the record of ${cls.name} holds only its readonly fields (${[...cls.fields].join(", ")}), so it would drop the own property the object keeps; build the value with \`new ${cls.name}(…)\`, or give the position an interface or alias type`
  }
  const message = messageOf(found, found.type)
  // T-P6-70: the value itself (no flow below it) at an argument of a program function's call is judged after lowering,
  // by the callee's TSIR (`argumentNarrowingRefusals`, `ownership/exact.ts`): not refused here, a refusal cannot be withdrawn.
  // A flow below such a value is not excused by the callee (T-P6-83), as it is not when the value itself drops nothing.
  if (DEFERRABLE_ARGUMENTS.has(node) && flows.every((flow) => flow.path === "")) {
    const below = flows.flatMap((flow) => (flow.below === undefined ? [] : [messageOf(flow.below, flow.type)]))[0]
    PENDING_NARROWINGS.set(node, { message, span: ctxSpan(ctx, node), ...(below === undefined ? {} : { below }) })
    return undefined
  }
  return refuseExpr(ctx, "TSL-E214", node, message)
}

/** T-P6-67: every flow of the value at `node` to a record class (`widerRecordFlow`), one per union part of the value and
 * contextual part it is assignable to, in that order; `[]` when nothing is dropped. */
function widerRecordClassFlows(ctx: LowerContext, node: Node): readonly (WiderRecordFlow & { readonly type: string })[] {
  const contextual = certain(() => ctx.adapter.contextualType(node))
  if (contextual === undefined) return []
  const value = certain(() => ctx.adapter.typeAt(node))
  if (value === undefined) return []
  return withDetachedMapper(ctx.types, (scratch): (WiderRecordFlow & { readonly type: string })[] => {
    const found: (WiderRecordFlow & { readonly type: string })[] = []
    const targets = unionMembers(ctx.adapter, contextual)
    for (const part of unionMembers(ctx.adapter, value)) {
      for (const target of targets) {
        if (certain(() => ctx.adapter.isAssignable(part, target)) !== true) continue
        const to = scratch.map(target, node) ?? elementwiseTarget(ctx, scratch, target, node) ?? signatureParts(ctx, scratch, target, node)
        const from = to === undefined ? undefined : scratch.map(part, node) ?? signatureParts(ctx, scratch, part, node)
        if (to === undefined || from === undefined) continue
        const flow = widerRecordFlow(ctx, from, to, declarations(ctx.types), "", new RelatedPairs())
        if (flow !== undefined) found.push({ ...flow, type: certain(() => ctx.adapter.typeText(part, node)) })
      }
    }
    return found
    // A part that holds an `unknown` is related too (T-P6-103): the predicate `filter` takes answers `unknown`.
  }, true)
}

/** T-P6-70: the argument nodes of the call being lowered whose wider record value is judged after lowering: every
 * argument of a call that `lowerCall` turns into a `call` of a program function declaration (`deferrableProgramCall`). */
export const DEFERRABLE_ARGUMENTS = new WeakSet<Node>()

/** T-P6-70: a deferrable argument found wider (`widerRecordClassValue`), until its call node is built: its refusal text
 * and its span, and the refusal text of a flow below it (T-P6-83). */
const PENDING_NARROWINGS = new WeakMap<Node, Omit<ArgumentNarrowing, "callee" | "index">>()

/** T-P6-70: whether `lowerCall` lowers the call `node`, of no rest parameter (its caller's branch: a rest call's arguments
 * are packed), to a `call` of a program function declaration with its arguments one for one: a call whose callee is an
 * identifier naming a collected module-level declaration (a function or a variable: never a class, so a `new` is never
 * one), of no monomorphized instance (a generic's argument is judged at lowering, as before). Exactly the conditions of the `resolveModuleDecl` arm of `lowerCall`, so a deferred argument always reaches a
 * call node that carries it (`noteNarrowedArguments`), or the call is refused. */
export function deferrableProgramCall(ctx: LowerContext, node: Node, callee: Node): boolean {
  if (callee.kind !== SyntaxKind.Identifier) return false
  if (ctx.mono?.instanceByCall.get(node) !== undefined) return false
  return resolveModuleDecl(ctx, callee) !== undefined
}

/** T-P6-70: hands the deferred arguments of `argumentNodes` to the post-lowering judgement, on the call node built. */
export function noteNarrowedArguments(argumentNodes: readonly Node[], call: Extract<TsirExpr, { readonly k: "call" }>): void {
  const narrowings: Omit<ArgumentNarrowing, "callee">[] = []
  for (const [index, arg] of argumentNodes.entries()) {
    const pending = PENDING_NARROWINGS.get(arg)
    if (pending === undefined) continue
    PENDING_NARROWINGS.delete(arg)
    narrowings.push({ index, ...pending })
  }
  noteArgumentNarrowings(call, narrowings)
}

/** The iterable library types an unmappable contextual part is read through as its first type argument's array
 * (`elementwiseTarget`). */
const ITERABLE_REFERENCES: ReadonlySet<string> = new Set(["Iterable", "IterableIterator", "IteratorObject", "Iterator", "ArrayIterator", "SetIterator", "MapIterator", "Generator", "AsyncIterable", "AsyncIterableIterator", "AsyncGenerator"])

/** T-P6-67: a contextual part the mapper has no TSIR type for, read as the array a conversion to it builds, so the wider
 * value is still judged: a type with a number index (`ConcatArray<T>` of `Array#concat`, `ArrayLike<T>` of `Array.from`)
 * as a `readonly T[]` of its index's value, an iterable (`Iterable<T>` of `Array.from`) as a `readonly T[]` of its type
 * argument. The lowering converts the value to the external's or library call's own parameter type, which holds `T`, so
 * a record class `T` drops what a wider element keeps (`ps.concat(os)` with `os: W[]`). `undefined` for any other
 * unmappable part: a value can only flow through a part it is assignable to, and every other unmappable contextual type
 * (a type parameter, a mapped or conditional type, an object with call signatures) is one the call is refused at already. */
function elementwiseTarget(ctx: LowerContext, scratch: DetachedMapper, target: CheckerType, node: Node): TsirType | undefined {
  const index = certain(() => ctx.adapter.indexInfos(target)).find((info) => info.key === "number")
  const iterated = index !== undefined ? undefined : ITERABLE_REFERENCES.has(certain(() => ctx.adapter.libraryTypeName(target)) ?? "") ? certain(() => ctx.adapter.typeArguments(target))?.[0] : undefined
  const elem = index?.value ?? iterated
  const mapped = elem === undefined ? undefined : scratch.map(elem, node)
  return mapped === undefined ? undefined : { k: "array", elem: mapped, readonly: true }
}

/** T-P6-103: a function type the mapper has no TSIR type for as a whole, read as its parameters and its result (the
 * awaited type of a promise), so a part the value narrows is still judged: the callback of `Array#flatMap` answers a
 * `U | readonly U[]`, a union that is not discriminated, and an async function a `Promise`, which only `await` reads. A
 * part that does not map is an `unknown`, to which nothing is related. */
function signatureParts(ctx: LowerContext, scratch: DetachedMapper, type: CheckerType, node: Node): TsirType | undefined {
  const signature = certain(() => ctx.adapter.callSignatures(type))[0]
  if (signature === undefined) return undefined
  const parameters = certain(() => ctx.adapter.signatureShape(signature).parameters)
  const rest = certain(() => ctx.adapter.signatureShape(signature).rest)
  const returned = certain(() => ctx.adapter.signatureShape(signature).returnType)
  const promise = returned !== undefined && certain(() => ctx.adapter.libraryTypeName(returned)) === "Promise"
  const result = promise ? certain(() => ctx.adapter.typeArguments(returned))?.[0] : returned
  const mapped = (part: CheckerType | undefined): TsirType => (part === undefined ? undefined : scratch.map(part, node)) ?? UNKNOWN_TYPE
  const params = parameters.map((parameter) => mapped(certain(() => ctx.adapter.typeOfSymbol(parameter))))
  return { k: "fn", params, result: mapped(result), throws: null, ...(rest ? { rest: true } : {}) }
}

/** The first key the conversion of a value of type `from` to `to` would drop at a record class (T-P6-67), or `undefined`.
 * A walk relates a pair of types once (`pairs`, new for each walk), so a recursive type ends it and no depth does (T-P6-82).
 * A record class's fields are related as a plain record's are (T-P6-83). A key dropped at the value itself can be excused
 * (T-P6-70), one below it cannot: `below` is what a new walk finds from the fields, where the value's own pair can recur.
 * A function's arguments are narrowed too, from the target's parameter types to the value's (T-P6-95): refused whatever the
 * function does with them, since its type does not say whether it lets one out. */
function widerRecordFlow(ctx: LowerContext, from: TsirType, to: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, path: string, pairs: RelatedPairs): WiderRecordFlow | undefined {
  const source = unaliased(from, decls)
  const target = unaliased(to, decls)
  if (!pairs.firstVisit(source, target)) return undefined
  switch (target.k) {
    case "ref": {
      if (source.k !== "ref" || source.decl === target.decl) return undefined
      const record = decls.get(source.decl)
      const into = decls.get(target.decl)
      // An Effect's success is the one place below a value where a union is rebuilt as a record, each variant in turn.
      if (record?.k === "union" && into?.k === "record") {
        for (const variant of record.variants) {
          const flow = widerRecordFlow(ctx, { k: "ref", decl: variant.record }, target, decls, path, pairs)
          if (flow !== undefined) return flow
        }
      }
      // A union with a record member lands in another one (T-P6-108): its record is that one's.
      if (record?.k === "typeofUnion") {
        const member = record.members.find((m) => m.k === "ref" && decls.get(m.decl)?.k === "record")
        return member === undefined ? undefined : widerRecordFlow(ctx, member, target, decls, path, pairs)
      }
      if (record?.k !== "record") return undefined
      if (into?.k === "union") {
        for (const variant of variantsForRecord(record, into, decls)) {
          // The variant's record names no class: the union's members do (T-P6-103).
          const flow = droppedKey(ctx, record, variantClassesOf(ctx.types, into.id, variant.tag), path) ?? widerRecordFlow(ctx, source, { k: "ref", decl: variant.record }, decls, path, pairs)
          if (flow !== undefined) return flow
        }
        return undefined
      }
      // Into the record member of a union of primitive members (`string | Options`, T-P6-108), which is the record itself.
      if (into?.k === "typeofUnion") {
        const member = into.members.find((m) => m.k === "ref" && decls.get(m.decl)?.k === "record")
        return member === undefined ? undefined : widerRecordFlow(ctx, source, member, decls, path, pairs)
      }
      const cls = recordClassOf(ctx.types, target.decl)
      const own = cls === undefined ? undefined : droppedKey(ctx, record, [cls], path)
      if (own !== undefined && path !== "") return own
      if (into?.k !== "record") return own
      const walk = own === undefined ? pairs : new RelatedPairs()
      for (const field of into.fields) {
        const given = record.fields.find((f) => f.name === field.name)
        const flow = given === undefined ? undefined : widerRecordFlow(ctx, given.type, field.type, decls, `${path}.${field.name}`, walk)
        if (flow !== undefined) return own === undefined ? flow : { ...own, below: flow }
      }
      return own
    }
    case "option":
      return widerRecordFlow(ctx, source.k === "option" ? source.some : source, target.some, decls, path, pairs)
    case "array":
      if (source.k === "array") return widerRecordFlow(ctx, source.elem, target.elem, decls, `${path}[]`, pairs)
      // A `Set` or a `Map` at an iterable (`elementwiseTarget`): its elements, or its `[key, value]` entries.
      if (source.k === "set") return widerRecordFlow(ctx, source.elem, target.elem, decls, `${path}[]`, pairs)
      if (source.k === "map") return widerRecordFlow(ctx, { k: "tuple", elems: [source.key, source.value], readonly: true }, target.elem, decls, `${path}[]`, pairs)
      if (source.k !== "tuple") return undefined
      for (const elem of source.elems) {
        const flow = widerRecordFlow(ctx, elem, target.elem, decls, `${path}[]`, pairs)
        if (flow !== undefined) return flow
      }
      return undefined
    case "tuple":
      if (source.k !== "tuple") return undefined
      for (const [index, elem] of source.elems.entries()) {
        const into = target.elems[index]
        const flow = into === undefined ? undefined : widerRecordFlow(ctx, elem, into, decls, `${path}[${index}]`, pairs)
        if (flow !== undefined) return flow
      }
      return undefined
    case "set":
      return source.k === "set" ? widerRecordFlow(ctx, source.elem, target.elem, decls, `${path}[]`, pairs) : undefined
    case "map":
      return source.k === "map" ? widerRecordFlow(ctx, source.value, target.value, decls, `${path}[]`, pairs) : undefined
    case "fn":
      if (source.k !== "fn") return undefined
      for (const pair of alignFunctionParams(source, target)) {
        const flow = widerRecordFlow(ctx, pair.dst, pair.src, decls, `${path}${pair.label}`, pairs)
        if (flow !== undefined) return flow
      }
      return widerRecordFlow(ctx, source.result, target.result, decls, `${path}()`, pairs)
    case "lib": {
      // An Effect into another Effect type: the success value is the only channel converted. Any other library type's
      // arguments are no part a conversion rebuilds: an opaque one is passed as it is, or the translator refuses it.
      const given = effectChannels(source)?.[0]
      const into = effectChannels(target)?.[0]
      return given === undefined || into === undefined ? undefined : widerRecordFlow(ctx, given, into, decls, `${path}(success)`, pairs)
    }
    default:
      return undefined
  }
}

/** The first own property of a value of the record `record` that the record of one of `classes` would drop, or `undefined`. */
function droppedKey(ctx: LowerContext, record: Extract<TsirTypeDecl, { readonly k: "record" }>, classes: readonly RecordClassMembers[], path: string): WiderRecordFlow | undefined {
  for (const cls of classes) {
    const key = [...record.fields.map((field) => field.name), ...variantTagFields(ctx.types, record.id)].find((name) => !cls.fields.has(name))
    if (key !== undefined) return { cls, key, path }
  }
  return undefined
}

type UnionTypeDecl = Extract<TsirTypeDecl, { readonly k: "union" }>

/** T-P6-95: the variants of `union` a record of another declaration can be rebuilt as below a value: the one its
 * discriminant names, which is its own literal field or, when it is itself a variant record (it leaves its tag out), the
 * tag it has in its union; every variant when neither names one. The tag, which the variant's record leaves out, is no
 * dropped key: the union's constructor holds it. */
function variantsForRecord(record: Extract<TsirTypeDecl, { readonly k: "record" }>, union: UnionTypeDecl, decls: ReadonlyMap<string, TsirTypeDecl>): UnionTypeDecl["variants"] {
  const own = record.fields.find((field) => field.name === union.tagField)?.type
  const tags = own?.k === "lit" ? [own.value] : [...decls.values()].flatMap((decl) => (decl.k === "union" && decl.tagField === union.tagField ? decl.variants.filter((variant) => variant.record === record.id).map((variant) => variant.tag) : []))
  return tags.length === 0 ? union.variants : union.variants.filter((variant) => tags.includes(variant.tag))
}
