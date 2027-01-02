/** The Effect adapter, front-end half (T-P5-02; EL-COMP-011, ADR-EL-016).
 *
 * Effect is a library adapter: everything here is keyed on DECLARATION
 * ORIGIN (a symbol declared in `node_modules/effect/dist/<Module>.d.ts`, plus
 * its export name), never on import text or property-name shape (§1). The
 * adapter owns four things:
 *
 * - **types** (§2, §4, §10): `Effect<A, E, R>` ↦ `lib pkg:effect/Effect#Effect
 *   [A, E, R]`, where a `never` channel is `lib:ts/never#type` and `R` is the
 *   services record, a synthesized record with one field per port KEY (the
 *   runtime identity of a `Context.Service`, EL-COMP-011 §5); `Result.Result`,
 *   `Option.Option` and `Layer.Layer` map to their `lib` types; the tagged data
 *   classes (`Data.TaggedError`/`TaggedClass`/`Class`, `Schema.TaggedError`)
 *   map as the interface of their declared data fields plus `_tag` (§6);
 * - **ports** (§5): the project's `Context.Service` declarations (const and
 *   class form), their static accessors, and the reads/operations on them;
 * - **expressions** (§3, §4, §7): `Effect.gen` blocks, `yield*`, and the
 *   admitted rows in their data-first form, lowered to the encoding of §10;
 * - **refusals** (§9): every other Effect form is a located diagnostic of the
 *   adapter block (TSL-E401…E405), never an opaque external or an
 *   approximation.
 *
 * Lean emission of an Effect computation is the translator's
 * (`packages/translate/src/effect.ts`, EL-COMP-011 §10). Since T-P5-03b no
 * declaration is withheld for using the adapter's runtime surface: the TSL-E400
 * gate is gone, and the translator emits each lowered computation or refuses
 * it, located (TSL-E500), never as something else. */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import type { Assumption, Diagnostic, LibModelId, SourceSpan, TsirConst, TsirExpr, TsirField, TsirFunction, TsirModule, TsirType, TypeId } from "@ts-lean/tsir"
import { allFields, isPrimitiveType, findNode, typeKey } from "@ts-lean/tsir"
import { certain, SyntaxKind } from "../tsapi.ts"
import type { Node, SourceFile, SymbolRef } from "../tsapi.ts"
import { spanOf } from "../span.ts"
import { declarations, mapType, recordClassOf, type TypeMapContext } from "../types/context.ts"
import { typeArgumentsOf } from "../types/substitution.ts"
import type { LowerContext } from "../lower/context.ts"
import type { LibraryApplications } from "../function-sources.ts"
import { freshAssumption, localOf, lowerExpr, refuseExpr, valueDeclId } from "../lower/context.ts"
import { lowerRestArguments, restCallOf } from "../lower/expr/arguments.ts"
import { qualifiedText } from "../lower/expr/syntax.ts"
import type { Lowered } from "../lower/expr/lowered.ts"
import { lowerOpaqueCall } from "../lower/call-flows.ts"
import { EFFECT_ROWS, effectModelLabel, portContractNote } from "../registry/effect.ts"
import { fileNodeLoads } from "./node-resolve.ts"
import { refuseMisplacedBrand } from "./effect-brand.ts"
import { refuseMisplacedMatch } from "./effect-match-place.ts"
import { hasModifier, n, stringLiteral, textOf } from "./effect-syntax.ts"
import { dataClassRecords, EFFECT_TYPE, effectChannels, effectNameAt, effectNameBehind, factsOf, identityOfType, isNeverType, mapChannel, mapRequirements, NEVER, portOfTagReference, servicesRecord, serviceTable, ungovernedDetail, ungovernedEffectAt, ungovernedEffectBehind } from "./effect-types.ts"
import type { EffectName, ServicePort, ServiceTable } from "./effect-types.ts"
export const PORT_READ: LibModelId = "pkg:effect/Context#Service"
export const PORT_OP: LibModelId = "pkg:effect/Context#Service.op"
export const GEN: LibModelId = "pkg:effect/Effect#gen"

/** The functions of Effect whose code was read (T-P6-467), by the module they are in: each reads its argument, keeps no reference to it and
 * gives it to nobody. `functions`: what each calls, which was read too. `sha256`: the file, by version. Any other version or file is code
 * nobody has read. */
const READ_FILES: ReadonlyMap<string, { readonly functions: ReadonlyMap<string, string>; readonly sha256: ReadonlyMap<string, string> }> = new Map([
  ["Record", {
    functions: new Map([
      ["keys", "`Object.keys`"],
      ["size", "`Record.keys`, which calls `Object.keys`"],
    ]),
    sha256: new Map([
      ["4.0.0-rc.117", "c5e031b0b29b02fd1760da23843d04c3d288809c56af47e4443a4b567fc2154d"],
      ["4.1.2", "a696412bf2fe9bd785f5454caa4be6325d0fd927e6b8df86bccc6b21a611ae8b"],
      ["4.2.3", "52d07206631bbd29aaacc3c7bbd919dcd6551055f56e1b99f5a4dac024e2d0b3"],
    ]),
  }],
])

/** The file behind `import … from "effect"`, by version: it gives each module of {@link READ_FILES} under its own name, from the file beside it. */
const READ_INDEX: ReadonlyMap<string, string> = new Map([
  ["4.0.0-rc.117", "4829ecf5d351de9fff1a87d71d4a333d9f42489164098a114377b65ac91520a9"],
  ["4.1.2", "656bed08750f75b3a36dcf47b4d25e23ebf4c4a5b250e7ca472e2ae4b1bc3c76"],
  ["4.2.3", "cf55d7239c0317dc37f582e11d071610861e094ba4da256556ccc9d1fe527bd7"],
])

/** A function of a package that is on the list of read ones. */
export interface ReadFunction {
  /** The function with its package, version, file and what it calls, in words. */
  readonly what: string
  /** Why the code that runs is not the one that was read, or `undefined`: it is. */
  readonly differs: string | undefined
}

/** The function `names` (`["Record", "keys"]`) that the module `from` imports from `specifier`, if it is one of {@link READ_FILES}, judged by
 * the files that Node loads for that import. What the type checker calls it says nothing here: a declaration can name another file. */
export function readFunctionAt(from: string, specifier: string, names: readonly string[]): ReadFunction | undefined {
  const [module, ...rest] = specifier === "effect" ? names : specifier.startsWith("effect/") ? [specifier.slice("effect/".length), ...names] : []
  const name = rest.join(".")
  const row = READ_FILES.get(module ?? "")
  const calls = row?.functions.get(name)
  if (row === undefined || calls === undefined) return undefined
  const loaded = fileNodeLoads(from, "effect", specifier === "effect" ? "." : `./${module}`)
  const said = `\`${module}.${name}\` of effect`
  if (loaded === undefined) return { what: said, differs: "which file runs cannot be decided" }
  const { version } = loaded
  const [path, file] = specifier === "effect" ? [loaded.path, loaded.file].map((index) => join(dirname(index), `${module}.js`)) as [string, string] : [loaded.path, loaded.file]
  const hash = (file: string): string | undefined => {
    try {
      return createHash("sha256").update(readFileSync(file, "utf8")).digest("hex")
    } catch {
      return undefined
    }
  }
  const label = `${said}@${version} (${file}`
  const read = row.sha256.get(version ?? "")
  if (read === undefined) return { what: `${label})`, differs: `it was read in ${[...row.sha256.keys()].join(" and ")}` }
  if (specifier === "effect" && hash(loaded.path) !== READ_INDEX.get(version ?? "")) return { what: `${label})`, differs: "the file behind `effect` is another one" }
  const found = hash(path)
  return found === read
    ? { what: `${label}, SHA-256 ${read}; it calls ${calls})`, differs: undefined }
    : { what: `${label})`, differs: found === undefined ? "the file cannot be read" : `the file has the SHA-256 ${found}` }
}
const capitalize = (s: string): string => (s === "" ? s : s.charAt(0).toUpperCase() + s.slice(1))

// --- channel embedding (EL-COMP-011 §4 "Composition widens the channels") ---

const shapeKey = (type: TsirType): string => typeKey(type, true)
const sameType = (a: TsirType, b: TsirType): boolean => shapeKey(a) === shapeKey(b)

/** Whether an error type `sub` embeds into `sup` by a union injection: `never`,
 * the same type, a string literal or enum inside a wider enum or `string`, a
 * number literal inside `number`, a variant (or a named record equal to one)
 * of a `_tag` union, or a sub-union of it. */
export function embedsError(ctx: TypeMapContext, sub: TsirType, sup: TsirType): boolean {
  if (isNeverType(sub) || sameType(sub, sup)) return true
  const members = (type: TsirType): readonly string[] | undefined => {
    if (type.k === "lit" && typeof type.value === "string") return [type.value]
    if (type.k !== "ref") return undefined
    const decl = declarations(ctx).get(type.decl)
    return decl?.k === "enum" ? decl.members : undefined
  }
  const subMembers = members(sub)
  if (subMembers !== undefined) {
    if (sup.k === "str") return true
    const supMembers = members(sup)
    return supMembers !== undefined && subMembers.every((m) => supMembers.includes(m))
  }
  if (sub.k === "lit" && typeof sub.value === "number") return sup.k === "num"
  if (sup.k !== "ref" || sub.k !== "ref") return false
  const union = declarations(ctx).get(sup.decl)
  if (union?.k !== "union") return false
  const variantOf = (record: TypeId): boolean => {
    if (union.variants.some((v) => v.record === record)) return true
    const decl = declarations(ctx).get(record)
    if (decl?.k !== "record") return false
    const tag = allFields(decl).find((f) => f.name === union.tagField)
    const tagType = tag?.type
    if (tagType === undefined || tagType.k !== "lit" || typeof tagType.value !== "string") return false
    const tagValue = tagType.value
    const variant = union.variants.find((v) => v.tag === tagValue)
    const own = variant === undefined ? undefined : declarations(ctx).get(variant.record)
    if (own?.k !== "record") return false
    const besideTag = (record: typeof decl): readonly TsirField[] => allFields(record).filter((f) => f.name !== union.tagField)
    const [rest, wanted] = [besideTag(decl), besideTag(own)]
    return rest.length === wanted.length && wanted.every((f) => rest.some((g) => g.name === f.name && g.optional === f.optional && sameType(g.type, f.type)))
  }
  const subDecl = declarations(ctx).get(sub.decl)
  if (subDecl?.k === "union") return subDecl.tagField === union.tagField && subDecl.variants.every((v) => union.variants.some((w) => w.tag === v.tag))
  return variantOf(sub.decl)
}

/** Whether a requirement channel `sub` embeds into `sup` by record projection. */
export function embedsRequirements(ctx: TypeMapContext, sub: TsirType, sup: TsirType): boolean {
  if (isNeverType(sub) || sameType(sub, sup)) return true
  if (sub.k !== "ref" || sup.k !== "ref") return false
  const a = declarations(ctx).get(sub.decl)
  const b = declarations(ctx).get(sup.decl)
  if (a?.k !== "record" || b?.k !== "record") return false
  return a.fields.every((f) => b.fields.some((g) => g.name === f.name && sameType(g.type, f.type)))
}

export function spanIn(node: Node, sf: SourceFile, repoRoot: string): SourceSpan {
  return spanOf(node, sf, repoRoot)
}

// --- what the adapter's calls apply (EL-COMP-013 §3) -----------------------

/** The calls that neither call nor run what they are handed. */
const HOLDING_CALLS: ReadonlySet<LibModelId> = new Set(["pkg:effect/Effect#succeed", "pkg:effect/Effect#fail", GEN])

/** What the adapter's calls apply (T-P6-91), read by `external-reads.ts#functionInputAssumptions`. An Effect is a
 * function of its services in the model (EL-COMP-011 §2). A port operation is the handler a Layer binds, whatever its
 * arguments. A row calls its function operands and runs its Effect operands (`Effect.all`'s are the items of its tuple
 * literal) and the Effect a function operand answers; `succeed` and `fail` only hold theirs, and a generator block's body is
 * the program's own, whose `yield*`s are judged one by one. */
export const EFFECT_APPLICATIONS: LibraryApplications = {
  noun: "Effect",
  computation: (model) => model === EFFECT_TYPE,
  applied: (call) => {
    if (!call.model.startsWith("pkg:effect/")) return undefined
    if (call.model === PORT_OP) return { handler: call.receiver?.k === "field" ? call.receiver.name : "op" }
    const by = `\`${effectModelLabel(call.model)}\``
    if (HOLDING_CALLS.has(call.model)) return { operands: [], by }
    return { operands: call.args.flatMap((arg) => (arg.k === "array" ? arg.items.map((item) => item.value) : [arg])), by }
  },
}

// --- the sequential-only assumption (EL-COMP-011 §7) ------------------------

/** The id prefix of the per-declaration sequential-only assumption (EL-COMP-011 §7), located at the declaration:
 * `a:effect.sequential.<name>`, kind `realm` (a fact of the execution the model assumes, like the async adapter's
 * `a:realm.4.<name>`, EL-COMP-011 §11). */
export const EFFECT_SEQUENTIAL_PREFIX = "a:effect.sequential."

/** The note of {@link effectAssumptions}: EL-COMP-011 §7's statement, verbatim. */
export const EFFECT_SEQUENTIAL_NOTE =
  "sequential semantics only: no fibers, no concurrency, no `Scope`/resource lifetimes, no `Stream`s — a verified function runs its `EffM` to completion on one logical thread."

/** Whether a TSIR value (a type, an expression, a body) holds the Effect carrier type anywhere: an Effect computation
 * is built, returned, taken or bound there. Spans and other strings never match: only a `lib` node of `EFFECT_TYPE`. */
const holdsEffect = (value: unknown): boolean => findNode(value, (node) => node["k"] === "lib" && node["model"] === EFFECT_TYPE) !== undefined

/** The located sequential-only assumption of every declaration of a module that survived extraction and builds or
 * returns an Effect computation (its type, a parameter or a node of its body holds the carrier type): one per
 * declaration, at its span, whose note is EL-COMP-011 §7's statement verbatim, so every report of a module using the
 * adapter states it through the assumption register (T-P5-17). Functions first, then constants, each in module order. */
export function effectAssumptions(module: TsirModule): Assumption[] {
  const decls = [
    ...module.functions.filter((fn: TsirFunction) => holdsEffect([fn.result, fn.params, fn.body])),
    ...module.constants.filter((c: TsirConst) => holdsEffect([c.type, c.value])),
  ]
  return decls.map((d) => ({
    id: `${EFFECT_SEQUENTIAL_PREFIX}${d.name}` as Assumption["id"],
    k: "realm" as const,
    span: d.span,
    note: EFFECT_SEQUENTIAL_NOTE,
  }))
}

// --- expressions (EL-COMP-011 §3, §4, §5, §7, §10) --------------------------


const isLowerRefusal = (value: Lowered | Diagnostic | TsirType): value is Diagnostic => (value as Diagnostic).code !== undefined

function typeAtNode(ctx: LowerContext, node: Node): TsirType | Diagnostic {
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) throw new Error(`ts-lean internal error: no checker type at SyntaxKind ${node.kind}`)
  return mapType(ctx.types, type, node, 0)
}

/** The callee's name in a relation refusal for an adapter call. */
function adapterCalleeName(callee: Node): string {
  return qualifiedText(callee) ?? "an adapter call"
}

function spanAt(ctx: LowerContext, node: Node): SourceSpan {
  return spanOf(node, ctx.sf, ctx.repoRoot)
}

/** The enclosing `Effect.gen` blocks' effect types, innermost last: a `yield*`
 * operand's channels must embed into the block's (composition widening). */
const genStacks = new WeakMap<LowerContext, TsirType[]>()

export function enterGenBlock(ctx: LowerContext, effect: TsirType): void {
  const stack = genStacks.get(ctx) ?? []
  stack.push(effect)
  genStacks.set(ctx, stack)
}

export function leaveGenBlock(ctx: LowerContext): void {
  genStacks.get(ctx)?.pop()
}

/** A port read: the tag evaluated as an effect (`yield* Tag`), typed
 * `Effect<Shape, never, Services{key}>`. */
function portRead(ctx: LowerContext, port: ServicePort, at: Node): Lowered {
  const shape = mapType(ctx.types, port.shapeType, at, 0)
  if (isLowerRefusal(shape)) return shape
  const services = servicesRecord(ctx.types, [port], at, 0)
  if (isLowerRefusal(services)) return services
  const span = spanAt(ctx, at)
  return lowerOpaqueCall(
    ctx,
    { synthesized: "yield* Tag port read" },
    {
      libCall: {
        model: PORT_READ,
        form: null,
        receiver: null,
        args: [{ k: "lit", value: port.key, type: { k: "lit", value: port.key }, span }],
        type: { k: "lib", model: EFFECT_TYPE, args: [shape, NEVER, services] },
      },
    },
    at,
    "a port read",
  )
}

/** A reference to a service tag: legal only as the operand of `yield*` (a port
 * read). Undefined when the identifier is not a tag. */
export function lowerTagReference(ctx: LowerContext, node: Node): Lowered | undefined {
  const table = serviceTable(ctx.adapter, ctx.sourceFiles)
  const port = portOfTagReference(ctx.adapter, table, node)
  if (port === undefined) return undefined
  const parent = node.parent as Node | undefined
  if (parent !== undefined && parent.kind === SyntaxKind.YieldExpression && n(parent)["asteriskToken"] !== undefined) {
    return portRead(ctx, port, node)
  }
  return refuseExpr(ctx, "TSL-E403", node, `the service tag ${textOf(node) ?? port.key} is used as a value outside \`yield*\`, a static accessor or Tag.use/useSync`)
}

/** Calls the adapter owns: members of a service tag (`Tag.use(f)`,
 * `Tag.useSync(f)`, a class-form static accessor), the operations of a port
 * value (`db.findUser(id)`), and every call whose callee is an Effect export
 * other than `Effect.gen` (the block owner, `lower/gen.ts`) and `Schema.*`
 * (§6, the type mapper's). Undefined when the call is none of these. */
export function lowerEffectCall(ctx: LowerContext, node: Node): Lowered | undefined {
  if (node.kind !== SyntaxKind.CallExpression) return undefined
  const call = n(node)
  const callee = call["expression"] as Node
  const args = (call["arguments"] as readonly Node[] | undefined) ?? []
  // A call of an un-governed `effect` package's export (T-P5-15): refused before any row, the block owner `gen` included
  // (`lowerCall` asks the adapter before the registry), never lowered by the major-4 rows nor an opaque external.
  const ungoverned = ungovernedEffectAt(ctx.adapter, callee)
  if (ungoverned !== undefined) return refuseExpr(ctx, "TSL-E408", callee, ungovernedDetail(adapterCalleeName(callee), ungoverned))
  const table = serviceTable(ctx.adapter, ctx.sourceFiles)
  if (callee.kind === SyntaxKind.PropertyAccessExpression && table.ports.length > 0) {
    const receiver = n(callee)["expression"] as Node
    const member = textOf(n(callee)["name"] as Node) ?? ""
    const port = portOfTagReference(ctx.adapter, table, receiver)
    if (port !== undefined) return lowerTagMember(ctx, node, callee, port, member, args)
    const operation = lowerPortOperation(ctx, node, callee, receiver, args, table)
    if (operation !== undefined) return operation
  }
  const name = effectNameAt(ctx.adapter, callee)
  if (name === undefined || name.module === "schema") return undefined
  // `pipe` and the other members every Effect value inherits: on a Schema
  // value they are §6's (the type mapper's and its refusals), not the
  // runtime surface's.
  if ((name.module === "pipeable" || name.module === "inspectable") && callee.kind === SyntaxKind.PropertyAccessExpression) {
    const receiverType = certain(() => ctx.adapter.typeAt(n(callee)["expression"] as Node))
    if (receiverType !== undefined && factsOf(ctx.adapter, receiverType).name?.module === "schema") return undefined
  }
  if (name.module === "effect" && name.name === "gen") return undefined
  const misplaced = refuseMisplacedMatch(ctx, node, name) ?? refuseMisplacedBrand(ctx, node, name)
  if (misplaced !== undefined) return misplaced
  if (name.module === "effect" && Object.hasOwn(EFFECT_ROWS, name.name)) return lowerRow(ctx, node, name.name, args)
  if (name.module === "layer") {
    return refuseExpr(ctx, "TSL-E402", node, `Layer.${name.name}(…) binds a concrete value to a port (EL-COMP-011 §5)`)
  }
  if (name.module === "context") {
    return refuseExpr(ctx, "TSL-E403", node, `Context.${name.name}(…) outside a module-level service declaration`)
  }
  return refuseExpr(ctx, "TSL-E401", callee, `${effectLabel(name)} is not a row of EL-COMP-011 §4`)
}

function effectLabel(name: EffectName): string {
  return name.module === "effect" ? `Effect.${name.name}` : `${capitalize(name.module)}.${name.name}`
}

function lowerArgs(ctx: LowerContext, args: readonly Node[]): TsirExpr[] | Diagnostic {
  const out: TsirExpr[] = []
  for (const arg of args) {
    const lowered = lowerExpr(ctx, arg)
    if (isLowerRefusal(lowered)) return lowered
    out.push(lowered)
  }
  return out
}

/** The arguments of a call of a function that the program declares, an operation of a port or a static accessor, as that function takes
 * them: those from a rest parameter on are its one list, as in every call of the program (`lowerRestArguments`, T-P6-249). */
function lowerDeclaredArgs(ctx: LowerContext, node: Node, callee: Node, args: readonly Node[]): TsirExpr[] | Diagnostic {
  const rest = restCallOf(ctx, node)
  return rest === undefined ? lowerArgs(ctx, args) : lowerRestArguments(ctx, node, args, rest, adapterCalleeName(callee))
}

function lowerTagMember(ctx: LowerContext, node: Node, callee: Node, port: ServicePort, member: string, args: readonly Node[]): Lowered {
  if (member === "use" || member === "useSync") {
    // Context.js: `use(f) = withFiber(fiber => f(get(fiber.context, this)))` —
    // the port read followed by `f` (a flatMap); `useSync` wraps `f`'s value
    // (a map). A JavaScript exception inside `f` is a defect either way.
    if (args.length !== 1) return refuseExpr(ctx, "TSL-E403", node, `Tag.${member} takes exactly one function`)
    const read = portRead(ctx, port, n(callee)["expression"] as Node)
    if (isLowerRefusal(read)) return read
    const f = lowerExpr(ctx, args[0]!)
    if (isLowerRefusal(f)) return f
    const type = typeAtNode(ctx, node)
    if (isLowerRefusal(type)) return type
    const model: LibModelId = member === "use" ? "pkg:effect/Effect#flatMap" : "pkg:effect/Effect#map"
    return lowerOpaqueCall(ctx, { call: node }, { libCall: { model, form: null, receiver: null, args: [read, f], type } }, node, adapterCalleeName(callee))
  }
  if (port.form === "class" && port.accessors.has(member) && port.className !== undefined) {
    const lowered = lowerDeclaredArgs(ctx, node, callee, args)
    if (!Array.isArray(lowered)) return lowered as Diagnostic
    const type = typeAtNode(ctx, node)
    if (isLowerRefusal(type)) return type
    return { k: "call", callee: valueDeclId(ctx.repoRoot, port.file.fileName, `${port.className}.${member}`), args: lowered, type, span: spanAt(ctx, node) }
  }
  return refuseExpr(ctx, "TSL-E403", callee, `${textOf(n(callee)["expression"] as Node) ?? port.key}.${member} is neither Tag.use/useSync nor a static accessor of the service class`)
}

/** `port.op(args)` on a value whose type is a port's operations record. */
function lowerPortOperation(ctx: LowerContext, node: Node, callee: Node, receiver: Node, args: readonly Node[], table: ServiceTable): Lowered | undefined {
  const receiverType = certain(() => ctx.adapter.typeAt(receiver))
  const identity = receiverType === undefined ? undefined : identityOfType(ctx.adapter, receiverType)
  if (identity === undefined || (table.byShapeIdentity.get(identity) ?? []).length === 0) return undefined
  if (n(callee)["questionDotToken"] !== undefined || n(node)["questionDotToken"] !== undefined) {
    return refuseExpr(ctx, "TSL-E403", callee, "an optional-chained port operation")
  }
  const member = textOf(n(callee)["name"] as Node) ?? ""
  const obj = lowerExpr(ctx, receiver)
  if (isLowerRefusal(obj)) return obj
  const fnType = typeAtNode(ctx, callee)
  if (isLowerRefusal(fnType)) return fnType
  if (fnType.k !== "fn") return refuseExpr(ctx, "TSL-E403", callee, `${member} is not an operation (a function-typed member) of the port`)
  const lowered = lowerDeclaredArgs(ctx, node, callee, args)
  if (!Array.isArray(lowered)) return lowered as Diagnostic
  const type = typeAtNode(ctx, node)
  if (isLowerRefusal(type)) return type
  const field: TsirExpr = { k: "field", obj, name: member, optionalChain: false, type: fnType, span: spanAt(ctx, callee) }
  // The port operation's contract (`PORT_OPERATION_CONTRACT`, EL-COMP-011 §5; T-P6-72) is the Layer binding's ASSUMED one:
  // recorded here, at the call's own span, whenever an operand could hold a slot the handler might write, so it reaches
  // the assumption register; R-External applies the contract only to a call that carries this record. Like a cast's, the
  // record stays when the call is refused below (`TSL-E305`): its declaration is refused with it, and an assumption of a
  // refused declaration supports no claim.
  // The list of a rest parameter is made for this call, so a handler can write only what its elements hold.
  const handed = lowered.flatMap((arg, i) => (fnType.rest !== true || i !== fnType.params.length - 1 ? [arg.type] : arg.k === "array" && arg.items.length === 0 ? [] : [restElement(arg.type)]))
  if (handed.some(mayHoldSlot)) freshAssumption(ctx, node, "external", portContractNote([...new Set((table.byShapeIdentity.get(identity) ?? []).map((port) => `${port.key}.${member}`))].sort()))
  return lowerOpaqueCall(ctx, { call: node }, { libCall: { model: PORT_OP, form: null, receiver: field, args: lowered, type } }, node, adapterCalleeName(callee))
}

/** What the elements of the list that a rest parameter takes are declared as. */
const restElement = (list: TsirType): TsirType => (list.k === "array" ? list.elem : list)

/** Whether a value of this type might hold a slot a callee could write: a superset of R-External's own test
 * (`ownership/external.ts#holdsWritable`, which also resolves references), so a port operation call R-External would
 * judge always carries its assumption. A primitive, an option of one and a function hold none. */
function mayHoldSlot(type: TsirType): boolean {
  if (type.k === "option") return mayHoldSlot(type.some)
  return type.k !== "fn" && !isPrimitiveType(type)
}

function lowerRow(ctx: LowerContext, node: Node, name: string, args: readonly Node[]): Lowered {
  const { arity, dataFirst } = EFFECT_ROWS[name]!
  if (args.length < arity) {
    return refuseExpr(ctx, "TSL-E401", node, `Effect.${name} in its data-last (curried) form: v0 admits the data-first call ${dataFirst}`)
  }
  if (args.length > arity) {
    return refuseExpr(ctx, "TSL-E401", node, `Effect.${name} with ${args.length} arguments: v0 admits ${dataFirst} only (no options, no array of tags, no fallback handler)`)
  }
  if (name === "catchTag" && stringLiteral(ctx.adapter, args[1]) === undefined) {
    return refuseExpr(ctx, "TSL-E401", args[1]!, "Effect.catchTag with a tag that is not one string literal (an array of tags, or a computed tag)")
  }
  if (name === "all") {
    const list = args[0]!
    const elements = list.kind === SyntaxKind.ArrayLiteralExpression ? ((n(list)["elements"] as readonly Node[] | undefined) ?? []) : undefined
    if (elements === undefined || elements.some((e) => e.kind === SyntaxKind.SpreadElement)) {
      return refuseExpr(ctx, "TSL-E401", list, "Effect.all over something other than a tuple literal of effects (a record, an iterable, a spread)")
    }
  }
  const lowered = name === "all" ? lowerTuple(ctx, args[0]!) : lowerArgs(ctx, args)
  if (!Array.isArray(lowered)) return lowered as Diagnostic
  const type = name === "all" ? allResultType(ctx, node, lowered[0]!) : typeAtNode(ctx, node)
  if (isLowerRefusal(type)) return type
  const channels = effectChannels(type)
  if (channels === undefined) return refuseExpr(ctx, "TSL-E401", node, `Effect.${name} whose result is not an Effect`)
  const effectArg = (i: number): readonly [TsirType, TsirType, TsirType] | undefined => effectChannels(lowered[i]!.type)
  switch (name) {
    case "sync": {
      const thunk = lowered[0]!
      if (thunk.type.k !== "fn" || thunk.type.params.length !== 0) {
        return refuseExpr(ctx, "TSL-E401", args[0]!, "Effect.sync takes a zero-argument thunk")
      }
      break
    }
    case "map":
    case "flatMap":
    case "result":
    case "option":
    case "catch":
    case "catchTag": {
      const protectedEffect = effectArg(0)
      if (protectedEffect === undefined) return refuseExpr(ctx, "TSL-E401", args[0]!, `the first argument of Effect.${name} is not an Effect`)
      if (name === "catchTag" || name === "catch") {
        const handler = lowered[name === "catchTag" ? 2 : 1]!
        const handled = handler.type.k === "fn" ? effectChannels(handler.type.result) : undefined
        if (handled === undefined) return refuseExpr(ctx, "TSL-E401", args[name === "catchTag" ? 2 : 1]!, `the handler of Effect.${name} does not return an Effect`)
        const [a] = protectedEffect
        if (!isNeverType(handled[0]) && !sameType(handled[0], a)) {
          return refuseExpr(ctx, "TSL-E405", node, `the handler of Effect.${name} succeeds with another type than the protected effect (the model keeps one success type A)`)
        }
        if (!embedsRequirements(ctx.types, handled[2], channels[2]) || !embedsRequirements(ctx.types, protectedEffect[2], channels[2])) {
          return refuseExpr(ctx, "TSL-E405", node, `the requirements of Effect.${name}'s operands do not embed into its own`)
        }
        if (name === "catchTag") {
          const tag = stringLiteral(ctx.adapter, args[1])!
          const e = protectedEffect[1]
          const union = e.k === "ref" ? declarations(ctx.types).get(e.decl) : undefined
          if (union?.k !== "union" || union.tagField !== "_tag" || !union.variants.some((v) => v.tag === tag)) {
            return refuseExpr(ctx, "TSL-E405", args[1]!, `Effect.catchTag("${tag}") on an error type that is not a _tag union with a "${tag}" variant (the runtime matches the _tag field only)`)
          }
          if (!embedsError(ctx.types, handled[1], e)) {
            return refuseExpr(ctx, "TSL-E405", node, "the handler of Effect.catchTag fails with an error type that is not never or a sub-union of the protected effect's (the model keeps E)")
          }
        }
      }
      break
    }
    case "all": {
      if (lowered[0]!.k !== "array" || lowered[0]!.items.some((item) => effectChannels(item.value.type) === undefined)) {
        return refuseExpr(ctx, "TSL-E401", args[0]!, "Effect.all over a tuple whose members are not all effects")
      }
      break
    }
  }
  return lowerOpaqueCall(ctx, { call: node }, { libCall: { model: `pkg:effect/Effect#${name}` as LibModelId, form: null, receiver: null, args: lowered, type } }, node, adapterCalleeName(n(node)["expression"] as Node))
}

/** The tuple literal `[ea, eb, …]` of `Effect.all`, lowered member by member
 * and typed as the tuple of the members' types (the literal's own checker type
 * would go through the type mapper's tuple rule, which refuses every tuple
 * today, T-P0-53). */
function lowerTuple(ctx: LowerContext, list: Node): TsirExpr[] | Diagnostic {
  const elements = (n(list)["elements"] as readonly Node[] | undefined) ?? []
  const items = lowerArgs(ctx, elements)
  if (!Array.isArray(items)) return items
  const array: TsirExpr = {
    k: "array",
    items: items.map((value) => ({ k: "item" as const, value })),
    type: { k: "tuple", elems: items.map((item) => item.type), readonly: false },
    span: spanAt(ctx, list),
  }
  return [array]
}

/** The type of `Effect.all([ea, eb, …])`: the checker's success type is a
 * mapped tuple type (`{ -readonly [K in keyof Arg]: … }`) with no element
 * flags, so the success channel is the tuple of the members' successes, while
 * the error and requirement channels are the checker's. */
function allResultType(ctx: LowerContext, node: Node, list: TsirExpr): TsirType | Diagnostic {
  if (list.k !== "array") return refuseExpr(ctx, "TSL-E401", node, "Effect.all over something other than a tuple literal of effects")
  const elems: TsirType[] = []
  for (const item of list.items) {
    const channels = effectChannels(item.value.type)
    if (item.k !== "item" || channels === undefined) return refuseExpr(ctx, "TSL-E401", node, "Effect.all over a tuple whose members are not all effects")
    elems.push(channels[0])
  }
  const checkerType = certain(() => ctx.adapter.typeAt(node))
  const args = checkerType === undefined ? undefined : typeArgumentsOf(ctx.types, checkerType)
  if (args === undefined || args.length !== 3) return refuseExpr(ctx, "TSL-E401", node, "Effect.all whose result is not an Effect")
  const e = mapChannel(ctx.types, args[1]!, node, 0)
  if (isLowerRefusal(e)) return e
  const r = mapRequirements(ctx.types, args[2]!, node, 0)
  if (isLowerRefusal(r)) return r
  return { k: "lib", model: EFFECT_TYPE, args: [{ k: "tuple", elems, readonly: false }, e, r] }
}

/** `yield* operand` inside an `Effect.gen` block: the operand must be an effect
 * whose channels embed into the block's; the bound value has type `A`. */
export function lowerYieldStar(ctx: LowerContext, node: Node, arg: TsirExpr): Lowered {
  const channels = effectChannels(arg.type)
  if (channels === undefined) {
    return refuseExpr(ctx, "TSL-E401", node, "yield* of a value that is not an Effect (a yieldable error, an Option or Result value, an iterable)")
  }
  const stack = genStacks.get(ctx) ?? []
  const block = stack.length === 0 ? undefined : effectChannels(stack[stack.length - 1]!)
  if (block !== undefined) {
    if (!embedsError(ctx.types, channels[1], block[1])) {
      return refuseExpr(ctx, "TSL-E405", node, "the yielded effect's error type is not never or a sub-union of the Effect.gen block's")
    }
    if (!embedsRequirements(ctx.types, channels[2], block[2])) {
      return refuseExpr(ctx, "TSL-E405", node, "the yielded effect's requirements are not a subset of the Effect.gen block's")
    }
  }
  return { k: "yieldStar", arg, type: channels[0], span: spanAt(ctx, node) }
}

/** A property read the adapter refuses before its receiver lowers: a value
 * member of an Effect module (`Effect.void`, `Context.empty`…, Schema
 * excepted) or a member of a service tag. Undefined otherwise. */
export function refuseEffectMember(ctx: LowerContext, node: Node): Diagnostic | undefined {
  const receiver = n(node)["expression"] as Node
  const member = textOf(n(node)["name"] as Node) ?? ""
  if (receiver.kind === SyntaxKind.Identifier && localOf(ctx, receiver) === undefined) {
    const table = serviceTable(ctx.adapter, ctx.sourceFiles)
    if (portOfTagReference(ctx.adapter, table, receiver) !== undefined) {
      return refuseExpr(ctx, "TSL-E403", node, `the member ${member} of a service tag is read as a value`)
    }
    return refuseEffectValue(ctx, node, qualifiedText(node) ?? `the Effect value ${member}`, certain(() => ctx.adapter.symbolAt(n(node)["name"] as Node)))
  }
  return undefined
}

/** A name of the program that stands for a value of an Effect module, imported under its own name or another (`import { void as unit } from "effect/Effect"`),
 * is refused as the member of the module is (T-P6-288). `shorthand`: the property `{ unit }` that reads it. */
export function refuseEffectName(ctx: LowerContext, node: Node, shorthand: Node | undefined): Diagnostic | undefined {
  const symbol = certain(() => (shorthand === undefined ? ctx.adapter.symbolAt(node) : ctx.adapter.shorthandValueSymbol(shorthand)))
  return refuseEffectValue(ctx, node, `the Effect value ${textOf(node)}`, symbol)
}

/** `symbol` is what the program reads at `node`, and `what` the words for it where its package is not governed. Undefined when it is no value of Effect. */
function refuseEffectValue(ctx: LowerContext, node: Node, what: string, symbol: SymbolRef | undefined): Diagnostic | undefined {
  const ungoverned = ungovernedEffectBehind(ctx.adapter, symbol)
  if (ungoverned !== undefined) return refuseExpr(ctx, "TSL-E408", node, ungovernedDetail(what, ungoverned))
  const name = effectNameBehind(ctx.adapter, symbol)
  if (name === undefined) return undefined
  return refuseExpr(ctx, "TSL-E401", node, name.module === "schema"
    ? `the Effect Schema value ${effectLabel(name)} is read in code: a schema is a declaration the adapter reads (EL-COMP-011 §6), not a value the model runs`
    : `the Effect value ${effectLabel(name)} is not a row of EL-COMP-011 §4`)
}

/** A member read on a class instance outside the fields its record holds, refused instead of naming a field the record
 * lacks (the projection would not elaborate in Lean). A tagged data class instance (`e.message`, `e.pipe`): the Error and
 * Pipeable members are not modelled (TSL-E401). An admitted user record class (T-P6-05): a method read as a value
 * (`t.m`, `const { m } = t`, `t["m"]`, `t?.m`) is the function `Class.method` over `self`, not a field (TSL-E214).
 * Every member read of a class instance comes here: a property access, a destructuring property and an element key. */
export function refuseDataClassMember(ctx: LowerContext, node: Node, obj: TsirExpr, member: string): Diagnostic | undefined {
  const receiver = obj.type.k === "option" ? obj.type.some : obj.type
  const recordClass = receiver.k === "ref" ? recordClassOf(ctx.types, receiver.decl) : undefined
  if (recordClass !== undefined && !recordClass.fields.has(member)) {
    return refuseExpr(ctx, "TSL-E214", node, `\`.${member}\` of an instance of class ${recordClass.name} read as a value: the record of the class holds only its readonly fields, and a method is the function \`${recordClass.name}.${member}\` over \`self\`, not a field`)
  }
  if (obj.type.k !== "ref") return undefined
  const data = dataClassRecords.get(ctx.adapter)?.get(obj.type.decl)
  if (data === undefined || data.fields.has(member)) return undefined
  return refuseExpr(ctx, "TSL-E401", node, `the member ${member} of a ${data.kind} instance is not one of its declared data fields (the Error and Pipeable members are not modelled)`)
}

// --- schema input domains (T-P5-07, EL-COMP-011 §6) -------------------------

/** The Effect Schema const a parameter's declared type is the decoded `Type` of. */
export interface SchemaRef {
  /** The repository-relative path of the module that declares the const. */
  readonly module: string
  /** The const's name (its export name when `exported`). */
  readonly name: string
  /** Declared with `export`: a harness can import it by name. A const that is
   * not exported has no runtime value outside its module, so DRT cannot draw
   * from it and the domain stays ASSUMED. */
  readonly exported: boolean
}

/** A top-level function parameter declared with a schema's decoded type,
 * `typeof S.Type`, directly or through same-module type aliases
 * (`type RoleName = typeof RoleName.Type`). Such a value is what
 * `Schema.decodeUnknown…(S)` hands its caller: the schema's checks
 * (`Schema.isPattern`, `Schema.brand`, bounds…) hold of it, while the TSIR type
 * the mapper gives it (§6: a type-level definition) keeps only its shape. The
 * decode itself, of an `unknown`, is refused in verified code (TSL-E101), so
 * the declared type is where the schema is visible.
 *
 * This is a CANDIDATE domain, read from syntax only (no checker query: it runs
 * outside the lowering, beside it): `S` is the const of that name declared at
 * the top level of the same module. Whether `S` is an Effect Schema is decided
 * by ORIGIN where its value exists: the DRT harness loads it and accepts it
 * only when `Schema.isSchema` holds of it under the pinned `effect`
 * (`packages/drt/src/schema.ts`, `SchemaModules`); anything else stays ASSUMED.
 * Missing a domain is the conservative answer (the parameter keeps its
 * type-derived inputs and its assumption), so the recognizer stays narrow: an
 * imported alias or schema, a generic alias, and a name a type parameter or a
 * parameter of the function shadows are not followed. */
export interface SchemaInputDomain {
  /** The function's TSIR id, `v:<module>#<name>`. */
  readonly decl: string
  readonly fn: string
  /** The parameter's position. */
  readonly param: number
  readonly paramName: string
  readonly schema: SchemaRef
  readonly span: SourceSpan
}

/** The module's top-level type aliases (non-generic) and consts, by name. */
interface ModuleNames {
  readonly aliases: ReadonlyMap<string, Node>
  readonly consts: ReadonlyMap<string, { readonly exported: boolean }>
}

function moduleNames(sf: SourceFile): ModuleNames {
  const aliases = new Map<string, Node>()
  const consts = new Map<string, { readonly exported: boolean }>()
  for (const statement of sf.statements ?? []) {
    if (statement.kind === SyntaxKind.TypeAliasDeclaration) {
      const name = textOf(n(statement)["name"] as Node | undefined)
      const generic = ((n(statement)["typeParameters"] as readonly Node[] | undefined) ?? []).length > 0
      if (name !== undefined && !generic && n(statement)["type"] !== undefined) aliases.set(name, n(statement)["type"] as Node)
    } else if (statement.kind === SyntaxKind.VariableStatement) {
      const exported = hasModifier(statement, SyntaxKind.ExportKeyword)
      const list = n(statement)["declarationList"] as { declarations?: readonly Node[] } | undefined
      for (const declaration of list?.declarations ?? []) {
        const nameNode = n(declaration)["name"] as Node | undefined
        if (nameNode?.kind === SyntaxKind.Identifier && n(declaration)["initializer"] !== undefined) consts.set(textOf(nameNode) ?? "", { exported })
      }
    }
  }
  return { aliases, consts }
}

/** The schema const a declared type node is the decoded type of, or undefined. */
function schemaOfTypeNode(names: ModuleNames, module: string, node: Node | undefined, shadowed: ReadonlySet<string>, seen: Set<string>): SchemaRef | undefined {
  if (node === undefined) return undefined
  if (node.kind === SyntaxKind.TypeQuery) {
    const exprName = n(node)["exprName"] as Node | undefined
    if (exprName === undefined || exprName.kind !== SyntaxKind.QualifiedName) return undefined
    const left = n(exprName)["left"] as Node
    if (left.kind !== SyntaxKind.Identifier || textOf(n(exprName)["right"] as Node | undefined) !== "Type") return undefined
    const name = textOf(left) ?? ""
    const declared = shadowed.has(name) ? undefined : names.consts.get(name)
    return declared === undefined ? undefined : { module, name, exported: declared.exported }
  }
  if (node.kind !== SyntaxKind.TypeReference) return undefined
  if (((n(node)["typeArguments"] as readonly Node[] | undefined) ?? []).length > 0) return undefined
  const typeName = n(node)["typeName"] as Node | undefined
  if (typeName?.kind !== SyntaxKind.Identifier) return undefined
  const name = textOf(typeName) ?? ""
  if (shadowed.has(name) || seen.has(name)) return undefined
  seen.add(name)
  return schemaOfTypeNode(names, module, names.aliases.get(name), shadowed, seen)
}

/** The candidate schema input domains of the project's top-level functions
 * (`function f`, `const f = (…) => …`, `const f = function (…) {…}`), in
 * source order (see `SchemaInputDomain`). */
export function schemaInputDomains(sourceFiles: readonly SourceFile[], repoRoot: string): SchemaInputDomain[] {
  const out: SchemaInputDomain[] = []
  for (const sf of sourceFiles) {
    if (sf.isDeclarationFile) continue
    const names = moduleNames(sf)
    const module = spanOf(sf, sf, repoRoot).file
    const visit = (name: string, fn: Node): void => {
      const params = (n(fn)["parameters"] as readonly Node[] | undefined) ?? []
      const typeParams = (n(fn)["typeParameters"] as readonly Node[] | undefined) ?? []
      const shadowed = new Set([...params, ...typeParams].map((p) => textOf(n(p)["name"] as Node | undefined)).filter((x): x is string => x !== undefined))
      params.forEach((param, index) => {
        const nameNode = n(param)["name"] as Node | undefined
        if (nameNode?.kind !== SyntaxKind.Identifier) return
        const schema = schemaOfTypeNode(names, module, n(param)["type"] as Node | undefined, shadowed, new Set())
        if (schema === undefined) return
        out.push({ decl: `v:${module}#${name}`, fn: name, param: index, paramName: textOf(nameNode) ?? `#${index}`, schema, span: spanOf(param, sf, repoRoot) })
      })
    }
    for (const statement of sf.statements ?? []) {
      if (statement.kind === SyntaxKind.FunctionDeclaration) {
        // An overload signature is not the function (T-P6-85): a call from outside reaches the implementation's parameters,
        // so a schema only an overload names is no input domain of it.
        if (n(statement)["body"] === undefined) continue
        const name = textOf(n(statement)["name"] as Node | undefined)
        if (name !== undefined) visit(name, statement)
      } else if (statement.kind === SyntaxKind.VariableStatement) {
        const list = n(statement)["declarationList"] as { declarations?: readonly Node[] } | undefined
        for (const declaration of list?.declarations ?? []) {
          const nameNode = n(declaration)["name"] as Node | undefined
          const init = n(declaration)["initializer"] as Node | undefined
          if (nameNode?.kind !== SyntaxKind.Identifier || init === undefined) continue
          if (init.kind === SyntaxKind.ArrowFunction || init.kind === SyntaxKind.FunctionExpression) visit(textOf(nameNode) ?? "", init)
        }
      }
    }
  }
  return out
}
