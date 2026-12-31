import { forEachNode, isUnknownType } from "@ts-lean/tsir"
import type { Diagnostic, LocalId, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { builtinRefOfOrigin, builtinRow } from "@ts-lean/tsir/builtins"
import { resolveOrigin } from "../../origin.ts"
import { assignedIdentifiers } from "../../ownership/captures.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { mapType, restListOf } from "../../types.ts"
import { bindCarrierName, bindLocal, bindPartName, lowerExpr, refuseExpr, refuseOtherRestParameter, refuseTupleRestParameter, withLocalScope } from "../context.ts"
import { findEmbeddedDiagnostic } from "../../types/codes.ts"
import { localSourceName } from "../../tsir-scope.ts"
import type { LowerContext } from "../context.ts"
import { bindingOf, closure } from "../closure.ts"
import { lowerDefaultParameter, lowerPatternParameter, prependHeadBindings } from "../default-params.ts"
import { completesNormally } from "../../tsir-completion.ts"
import { landedFunctionType, landsIf } from "./landing.ts"
import { deferredType, typeAt } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { MAYBE_TEXT, takesText, unknownCallbackParam } from "./unknown-elements.ts"
import { widerRecordClassValue } from "./wider-record.ts"

/* Arrow functions and function expressions, and what they capture. */

/** Lambdas lower with an expression body or a block body. A block body lowers
 * through the statement lowering (`lowerFunctionBody`) inside the lambda's own
 * scope: a `return` in it returns from the lambda (the TSIR `lambda` node
 * carries `body: TsirStmt[] | TsirExpr`, and the translator emits a statement
 * body as `fun … => do …` with its own early-return structure), and a local it
 * declares is local to it. Captures are the lambda's free identifiers that
 * resolve to enclosing locals.
 *
 * Two writes the emitted `fun … => do …` cannot carry are refused, never
 * lowered to a snapshot (R-Capture, spec 007 §9): an assignment to a CAPTURED
 * local (TSL-E302: JS mutates the shared binding, the model would mutate a
 * copy inside the callback and the enclosing function would still read the old
 * value) and an assignment to the lambda's own PARAMETER (an immutable binder
 * in Lean). Writes through a field or an element of a local object are a
 * different matter (ownership, T-P3-08) and are not touched here. */
export function lowerLambda(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as {
    parameters: readonly { name: Node; type?: Node; initializer?: Node; dotDotDotToken?: unknown }[]
    body: Node
    asteriskToken?: unknown
  }
  // Generators lower only as arguments of registered block owners (gen.ts).
  if (view.asteriskToken !== undefined) {
    return refuseExpr(ctx, "TSL-E251", node, "generator function outside a registered block owner")
  }
  const blockBody = view.body.kind === SyntaxKind.Block
  const params: { id: LocalId; name: string; type: TsirType; rest?: true }[] = []
  // The head bindings, in parameter order: T-P6-31's default (a `T | undefined` parameter and `x := x' ?? e`,
  // `default-params.ts`) and T-P6-45's pattern names (a parameter `l:pat'` and the reads of `const <pattern> = pat'`).
  const head: Extract<TsirStmt, { k: "let" }>[] = []
  // The head bindings that stand for the source's parameters: a default's name (any write into or through it is a write
  // into the lambda's parameter) and a pattern's names, not its temps (`foreignWrite`).
  const boundAsParameter = new Set<LocalId>()
  const patternNames = new Set<LocalId>()
  let nextPosition = 0
  // The lambda's own scope: its parameters and locals end with it.
  /** The parameters that hold an element of a match array, by their position. */
  const parts = new Set<number>()
  const body = withLocalScope(ctx, (): TsirExpr | readonly TsirStmt[] | Diagnostic => {
    for (const parameter of view.parameters) {
      // T-P6-45: a binding pattern binds the names inside it: one parameter `l:pat'` of the parameter's type, and a head
      // that reads each name from it as `const <pattern> = pat'` does (T-P6-19). It is never `this`.
      if (parameter.name.kind !== SyntaxKind.Identifier) {
        const destructured = lowerPatternParameter(ctx, node, nextPosition++, parameter)
        if ("code" in destructured) return destructured
        params.push(destructured.param)
        for (const binding of destructured.head) {
          head.push(binding)
          if (!binding.name.endsWith("'")) patternNames.add(binding.id)
        }
        continue
      }
      const name = (parameter.name as unknown as { readonly text: string }).text
      // A `this` parameter (`function (this: void, x) {..}`; `this` is a reserved word, so a parameter of that name is
      // always this one, and the checker allows it only first) is a type annotation, not an argument: JS never passes
      // it, and the checker's signature (so the lambda's `fn` type) omits it. Dropped, the params agree with that type
      // (T-P0-66: kept, `fun (this : Unit) (x : JsNum)` did not elaborate). A body that reads `this` is still refused
      // at the read (TSL-E211): the front end has no `this` model.
      if (name === "this") continue
      // The parameter's index in the checker's signature, which omits `this`.
      const position = nextPosition++
      if (parameter.initializer !== undefined) {
        const defaulted = lowerDefaultParameter(ctx, node, position, { name: parameter.name, initializer: parameter.initializer }, name)
        if ("code" in defaulted) return defaulted
        params.push(defaulted.param)
        head.push(defaulted.binding)
        boundAsParameter.add(defaulted.binding.id)
        continue
      }
      const id = bindLocal(ctx, parameter.name, name)
      const declared = certain(() => ctx.adapter.typeAt(parameter.name))
      if (declared === undefined) return refuseExpr(ctx, "TSL-E214", parameter.name, "parameter has no checker type")
      const mapped = mapType(ctx.types, declared, parameter.name, 0)
      // An element of a list of `unknown` values the checker types `any` (T-P0-45): the carrier.
      const carried = "code" in mapped && mapped.code === "TSL-E100" ? unknownCallbackParam(ctx, node, parameter) : undefined
      if (carried !== undefined) bindCarrierName(ctx, id, carried)
      // An element of a match array, which may be `undefined` where the checker says `string` (T-P6-356).
      const part = !("code" in mapped) && mapped.k === "str" && parameter.dotDotDotToken === undefined && takesText(ctx, node, position) ? MAYBE_TEXT : undefined
      if (part !== undefined) {
        bindPartName(ctx, id)
        parts.add(position)
      }
      const mappedParam = carried ?? part ?? mapped
      // A refused parameter type refuses the lambda by its kind (T-BLT-24: never a diagnostic-shaped type in the IR).
      const paramType = deferredType("code" in mappedParam ? { refusal: mappedParam } : { type: mappedParam })
      // A rest lambda is a closure of ONE list parameter flagged `rest`, as a declaration is (`tsir/0.6`, T-CHK-25, mirrors
      // module.ts); a tuple rest is refused by kind.
      if (parameter.dotDotDotToken !== undefined) {
        if ("code" in mappedParam) return mappedParam
        const list = restListOf(ctx.types, paramType)
        if (list.k === "tuple") return refuseTupleRestParameter(ctx, parameter.name, name)
        if (list.k === "other") return refuseOtherRestParameter(ctx, parameter.name, name)
        params.push({ id, name, type: list.type, rest: true })
        continue
      }
      params.push({ id, name, type: paramType })
    }
    return blockBody ? ctx.lowerers.body(ctx, view.body) : lowerExpr(ctx, view.body)
  })

  if ("code" in body) return body

  // Captures and the late-write check read the ENCLOSING scope (the lambda's
  // own bindings are gone again).
  // A parameter default is read by the lowered body (its head binding `let k := k' ?? e`, T-P6-31), so its
  // enclosing locals are captures too: the initializers first, in parameter order, then the body (source order).
  const captures = collectCaptures(view.parameters.flatMap((parameter) => (parameter.initializer === undefined ? [] : [parameter.initializer])), view.body, ctx)
  let landed: TsirType | undefined
  const made = closure(ctx, node, { what: "lambda", inPlace: consumedInPlace(ctx, node) }, () => {
    if (blockBody) {
      // Block bodies, unlike expression bodies, can write. Refuse what the emitted
      // `fun … => do …` would mishandle instead of lowering it to a snapshot.
      // By binding first: an assignment (`n = …`, `n += …`, `n ??= …`, `n++`, a
      // destructuring or a `for…of` head) whose target's checker symbol is a
      // local of the enclosing scope (T-P0-56/T-P0-58: by name, a lambda-local
      // `let t` shadowing a captured `t` was refused when the lambda assigned it).
      const write = assignedIdentifiers(view.body as never).find((target) => {
        const ref = bindingOf(ctx, target as unknown as Node)
        return ref !== undefined && ctx.locals.has(ref.id)
      })
      if (write !== undefined) {
        return refuseExpr(ctx, "TSL-E302", view.body, `the lambda assigns the captured local "${write.text ?? ""}": JS mutates the shared binding, the model would mutate a copy inside the callback`)
      }
      // Then by place, over the lowered body: a write rooted at a local the body
      // does not declare is a write through a capture (`o.n = …`, `a[i] = …`), and
      // one rooted at the lambda's own parameter is a write through a borrowed
      // argument. Neither is an effect the function summary could carry.
      // A defaulted parameter's binding is the parameter (it may be the caller's value): its writes are refused alike.
      const foreign = foreignWrite(body as readonly TsirStmt[], new Set([...params.map((p) => p.id), ...boundAsParameter]), patternNames)
      if (foreign !== undefined) {
        const name = localSourceName(foreign.root)
        return foreign.viaParameter
          ? refuseExpr(ctx, "TSL-E230", view.body, `the lambda assigns its own parameter "${name}" or a field of it; bind a new local (\`const y = …\`) and return it`)
          : refuseExpr(ctx, "TSL-E302", view.body, `the lambda writes through the captured local "${name}": JS mutates the shared object, the model would mutate a copy inside the callback`)
      }
    }

    const typed = typeAt(ctx, node)
    const withParts = (type: TsirType): TsirType => (parts.size === 0 || type.k !== "fn" ? type : { ...type, params: type.params.map((param, i) => (parts.has(i) ? MAYBE_TEXT : param)) })
    // A callback over a list of `unknown` values (T-P0-45): the checker's type names `any` for the parameter the lowering
    // typed as the carrier; the lambda's type is its own parameters' and the checker's result.
    const own = "refusal" in typed && params.some((p) => isUnknownType(p.type)) ? (unknownLambdaType(ctx, node, params) ?? deferredType(typed)) : withParts(deferredType(typed))
    landed = landedFunctionType(ctx, node, params, body as TsirExpr | readonly TsirStmt[], blockBody && completesNormally(body as readonly TsirStmt[]))
    // The default bindings run first, in parameter order; an expression body becomes the block that returns it.
    const withDefaults: TsirExpr | readonly TsirStmt[] = head.length === 0
      ? (body as TsirExpr | TsirStmt[])
      : prependHeadBindings(head, blockBody ? (body as readonly TsirStmt[]) : [{ k: "return", value: body as TsirExpr }])
    // After its body, so a wider value it returns is refused where it is returned (T-P6-103).
    const wider = widerRecordClassValue(ctx, node)
    if (wider !== undefined) return wider
    return { params, body: withDefaults, captures, type: landed ?? own }
  })
  return "code" in made ? made : landsIf(landed !== undefined, made)
}

/** The `fn` type of a lambda whose parameters the lowering typed (an `unknown` callback parameter, T-P0-45): those
 * parameters, and the result of its single call signature as the mapper maps it; `undefined` when the result does not map. */
function unknownLambdaType(ctx: LowerContext, node: Node, params: readonly { readonly type: TsirType; readonly rest?: true }[]): TsirType | undefined {
  const own = certain(() => ctx.adapter.typeAt(node))
  const signatures = own === undefined ? [] : certain(() => ctx.adapter.callSignatures(own))
  if (signatures.length !== 1) return undefined
  const returned = certain(() => ctx.adapter.signatureShape(signatures[0]!).returnType)
  const result = returned === undefined ? undefined : mapType(ctx.types, returned, node, 0)
  if (result === undefined || "code" in result || findEmbeddedDiagnostic(result) !== undefined) return undefined
  return { k: "fn", params: params.map((p) => p.type), result, throws: null }
}

/** A closure that has finished running before the next statement starts: the callee of an immediate call, or what a built-in is handed that
 * only calls it (`onlyCalls` of the catalogue: `xs.map(f)`, and not `xs.push(f)`, which keeps it; T-P6-778). Any other function may keep it and call
 * it later. An `async` one goes on after its call, and behind a spread nobody knows which argument it is: both are refused elsewhere. */
function consumedInPlace(ctx: LowerContext, node: Node): boolean {
  let child: Node = node
  let parent = node.parent
  while (parent !== undefined && parent.kind === SyntaxKind.ParenthesizedExpression) {
    child = parent
    parent = parent.parent
  }
  if (parent === undefined || parent.kind !== SyntaxKind.CallExpression) return false
  const call = parent as unknown as { expression: Node; arguments: readonly Node[] }
  if (call.expression === child) return true
  const place = call.arguments.indexOf(child)
  if (place < 0) return false
  const origin = resolveOrigin(ctx.adapter, ctx.program, call.expression)
  const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
  return ref !== undefined && builtinRow(ref).facts.onlyCalls.includes(place)
}

/** The first `assign` statement under `body` (nested lambdas included) whose
 * place is rooted at a local that is not declared under `body` (a capture) or
 * at one of the lambda's own parameters. A name of a destructuring parameter
 * (`names`, T-P6-45) is a parameter for a write INTO it (`a = …`) and a local of
 * the lambda for a write THROUGH it (`o.f = …`): that one is left to the passes
 * that refuse it for any destructured name (`TSL-E313`/`TSL-E314`, T-P6-19). */
function foreignWrite(body: readonly TsirStmt[], own: ReadonlySet<LocalId>, names: ReadonlySet<LocalId> = new Set()): { readonly root: LocalId; readonly viaParameter: boolean } | undefined {
  const declared = new Set<string>()
  const writes: { readonly root: LocalId; readonly into: boolean }[] = []
  forEachNode(body, (node) => {
    if (node["k"] === "let") declared.add(String(node["id"]))
    if (node["k"] === "forOf") declared.add(String(node["binding"]))
    if (node["k"] === "try" && node["catchBinding"] !== null && node["catchBinding"] !== undefined) declared.add(String(node["catchBinding"]))
    if (node["k"] === "assign") {
      let place = node["target"] as { k: string; base?: unknown; local?: LocalId }
      const into = place.k === "local"
      while (place.k !== "local") place = place.base as typeof place
      writes.push({ root: place.local!, into })
    }
  })
  for (const { root, into } of writes) {
    if (own.has(root)) return { root, viaParameter: true }
    if (names.has(root)) {
      if (into) return { root, viaParameter: true }
      continue
    }
    if (!declared.has(String(root))) return { root, viaParameter: false }
  }
  return undefined
}

/** The enclosing locals a lambda reads or writes, in source order, each once: the identifiers in its parameter
 * initializers (each visited from the initializer itself, so a bare `(k = n) => …` is one; T-P6-31, the lowered head
 * binding `let k := k' ?? n` reads them) and then under its `body`, whose checker symbol (the value's, at a shorthand
 * property) is a binding of the scope the lambda is created in. By symbol, so
 * a property name, the lambda's own parameter or local of the same spelling,
 * or a name some earlier function bound, is never a capture (T-P0-54). The body is visited by its children only, as
 * before T-P6-31: a bare-identifier expression body (`() => n`) is not counted (pre-existing; reported in T-P6-31's
 * handoff, since counting it changes a committed TSIR golden another task owns). */
function collectCaptures(initializers: readonly Node[], body: Node, ctx: LowerContext): LocalId[] {
  const captures: LocalId[] = []
  const outerNames = new Set([...ctx.locals.values()].map(localSourceName))
  for (const initializer of initializers) visit(initializer)
  body.forEachChild(visit)
  return captures
  function visit(child: Node): void {
    if (child.kind === SyntaxKind.Identifier) {
      const text = (child as unknown as { text: string }).text
      // Spelling pre-filter (no checker call for a name no enclosing local has).
      if (text !== "" && outerNames.has(text)) {
        const ref = bindingOf(ctx, child)
        const id = ref === undefined ? undefined : ctx.locals.get(ref.id)
        if (id !== undefined && !captures.includes(id)) captures.push(id)
      }
    }
    child.forEachChild(visit)
  }
}
