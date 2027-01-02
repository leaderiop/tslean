/** The Promise/async adapter, front-end half (T-P5-05; EL-COMP-011 §11, ADR-EL-016, ADR-EL-012).
 *
 * Sequential semantics: an `async` function is extracted as the function its body computes, `await` is bind, and the
 * function's result is the awaited type. That is sound exactly when nothing can run between the moment a promise is
 * created and the moment it is awaited, and nothing the function reads changes across an `await`. The adapter keeps the first,
 * and the second for the program's own code; for any other code it is assumed, value by value (`foreign-writes.ts`, T-P6-302):
 *
 * - **a Promise value exists only as the operand of `await`** (TSL-E406): the awaited call lowers to the call itself,
 *   typed by the awaited type; a call of an async function that is not awaited (an expression statement, a binding,
 *   `return f(x)`, an argument), `await` of anything but such a call, an async lambda, an async method, an async
 *   generator, `for await` and a top-level `await` are refused. Only an awaited call can be one of the program's async
 *   functions (an external's promise is refused at the `await`), and a function that returns a Promise without being
 *   `async` is refused, so every surviving awaited call settles by running its callee's body;
 * - **`Promise.all` over independent computations** (TSL-E406 otherwise): `await Promise.all([f(a), g(b)])` lowers to
 *   the tuple of the calls in order. Each element must be a call of an async function of the program whose body has no
 *   `await`: such a call runs to completion (resolved or rejected) before the next element is called, so the first
 *   rejection in time is the first in order, which is the one the sequential model throws. The arguments of every
 *   element after the first must be locals, parameters or literals: every element is called before `Promise.all`
 *   runs, so a later element's argument that throws or awaits would escape before an earlier element's rejection;
 * - **scheduling the model does not run** (TSL-E407): `Promise.race`/`any`/`allSettled`/`resolve`/`reject`/
 *   `withResolvers`/`try`, `new Promise`, `then`/`catch`/`finally`, the timers and `queueMicrotask`, and the event
 *   registrations, keyed by resolved origin (the ES `Promise`) or, for the host globals no ES library declares, by
 *   the name of a global that is neither a local nor a declaration of the program;
 * - **no module-level binding across an `await`** (TSL-E308, spec 007 §10 realm assumption 4): a function that awaits
 *   and reads or writes a module-level mutable binding (`let`/`var`) is refused, located at the reference. The
 *   program writes no other value that is shared (TSL-E300/E313/E314); a caller outside it can write the object it passed.
 *
 * Every async function that survives carries the located assumption `a:realm.4.<name>`: no concurrent interleaving
 * is modelled ({@link asyncAssumptions}). The translator needs no adapter: the lowered body is the sequential one,
 * the `JsResult` bind is `await`, and a rejection is a throw on the model's channel. The DRT runner awaits a function
 * whose `effects.async` is set and captures its rejection as the throw (`packages/drt/src/tsrunner.ts`). */
import { pushAll, type Assumption, type Diagnostic, type SourceSpan, type TsirFunction, type TsirModule, type TsirType } from "@ts-lean/tsir"
import type { BuiltinRef } from "@ts-lean/tsir/builtins"
import { SyntaxKind, bindingKind, certain } from "../tsapi.ts"
import type { Node, SourceFile, TypeRef } from "../tsapi.ts"
import { mapType } from "../types/context.ts"
import type { LowerContext } from "../lower/context.ts"
import { localOf, refuseExpr, resolveModuleDecl, ownSignature } from "../lower/context.ts"
import { children, isFunctionLike, same } from "../lower/syntax-shape.ts"
import { letWrittenAt } from "../lower/written-names.ts"
import { spanOf } from "../span.ts"

/** The `Promise` statics the adapter admits: `all`, only as the operand of `await` (below). Every other static is a
 * scheduling operation (TSL-E407). */
const ADMITTED_STATICS: ReadonlySet<string> = new Set(["all"])

/** Host globals that schedule work the model does not run. No ES library declares them (a Node or DOM project's
 * `@types` does), so they are recognised by name, and only when the name is a global: neither a local nor a
 * declaration of the program. */
const SCHEDULING_GLOBALS: ReadonlySet<string> = new Set(["setTimeout", "setInterval", "setImmediate", "queueMicrotask", "requestAnimationFrame", "requestIdleCallback"])

/** Event registrations and dispatch: a listener runs when the event fires, which the model does not run. */
const EVENT_MEMBERS: ReadonlySet<string> = new Set(["addEventListener", "removeEventListener", "dispatchEvent"])

/** The id prefix of the per-function interleaving assumption: realm assumption 4 (spec 007 §10), located. */
export const ASYNC_ASSUMPTION_PREFIX = "a:realm.4."

/** The note of {@link asyncAssumptions}. */
export const ASYNC_ASSUMPTION_NOTE =
  "no concurrent interleaving is modelled: `await` is sequential bind, so the function is verified as if every awaited call ran to completion before the next statement (ECMAScript runs the continuation in a later job, and other jobs may run in between: a module-level `let` or `var` that a function which awaits uses is refused, TSL-E308, and every other value that such a job can write and the function reads after an `await` has an entry of its own, `a:unwritten.<declaration>.<n>`)"

// --- state ------------------------------------------------------------------

interface AsyncFrame {
  readonly async: boolean
  /** The body contains an `await` (the E308 rule applies). */
  readonly awaits: boolean
}

export interface AwaitedOperand {
  readonly node: Node
  readonly type: TsirType
  consumed: boolean
}

/** The enclosing function declarations being lowered, innermost last. */
const frames = new WeakMap<LowerContext, AsyncFrame[]>()
/** The calls being lowered as the operand of an `await` (or an element of an awaited `Promise.all`), innermost last. */
export const awaitedOperands = new WeakMap<LowerContext, AwaitedOperand[]>()

export function stackOf<A>(map: WeakMap<LowerContext, A[]>, ctx: LowerContext): A[] {
  let stack = map.get(ctx)
  if (stack === undefined) {
    stack = []
    map.set(ctx, stack)
  }
  return stack
}

export function currentFrame(ctx: LowerContext): AsyncFrame | undefined {
  return frames.get(ctx)?.at(-1)
}

// --- syntax -----------------------------------------------------------------

function hasModifier(node: Node, kind: SyntaxKind): boolean {
  const modifiers = (node as unknown as { modifiers?: readonly Node[] }).modifiers ?? []
  return modifiers.some((m) => m.kind === kind)
}

/** An `async` function-like node (declaration, arrow, function expression or method). */
export function isAsyncFunction(node: Node): boolean {
  return hasModifier(node, SyntaxKind.AsyncKeyword)
}

/** The async functions in `files` that are none of `accepted`: a refused one, one inside another function, a member of a class, one of which no instance is
 * made. Nobody has read what such a function gives back (T-P6-844). */
export function otherAsyncFunctions(files: readonly SourceFile[], accepted: readonly SourceSpan[], repoRoot: string): readonly { readonly name: string; readonly span: SourceSpan }[] {
  return files.flatMap((file) => {
    const found: { readonly name: string; readonly span: SourceSpan }[] = []
    const open = children(file).map((node) => ({ node, name: "an async function without a name", isInside: false }))
    for (let next = open.pop(); next !== undefined; next = open.pop()) {
      const { node, isInside } = next
      const own = (node as Node & { readonly name?: Node }).name
      const name = own === undefined ? next.name : `\`${own.getText(file)}\``
      if (isAsyncFunction(node)) {
        const span = spanOf(node, file, repoRoot)
        if (isInside || !accepted.some((fn) => fn.file === span.file && fn.start <= span.start && span.end <= fn.end)) found.push({ name, span })
      }
      pushAll(open, children(node).map((child) => ({ node: child, name, isInside: isInside || isFunctionLike(node) })))
    }
    return found.sort((a, b) => a.span.start - b.span.start)
  })
}

export function skipParentheses(node: Node): Node {
  let current = node
  while (current.kind === SyntaxKind.ParenthesizedExpression) current = (current as unknown as { expression: Node }).expression
  return current
}

function isFunctionBoundary(node: Node): boolean {
  return (
    node.kind === SyntaxKind.FunctionDeclaration ||
    node.kind === SyntaxKind.FunctionExpression ||
    node.kind === SyntaxKind.ArrowFunction ||
    node.kind === SyntaxKind.MethodDeclaration
  )
}

/** Whether the body of a function-like node contains an `await` (nested functions excluded: an `await` there belongs
 * to the nested function, and a nested async function is refused on its own). */
export function containsAwait(fn: Node): boolean {
  const body = (fn as unknown as { body?: Node }).body
  if (body === undefined) return false
  let found = false
  const visit = (node: Node): void => {
    if (found) return
    if (node.kind === SyntaxKind.AwaitExpression || (node.kind === SyntaxKind.ForOfStatement && (node as unknown as { awaitModifier?: unknown }).awaitModifier !== undefined)) {
      found = true
      return
    }
    if (isFunctionBoundary(node)) return
    node.forEachChild((child) => void visit(child))
  }
  if (body.kind === SyntaxKind.Block) body.forEachChild((child) => void visit(child))
  else visit(body)
  return found
}

export function nameOf(node: Node): string {
  return (node as unknown as { text?: string }).text ?? "<anonymous>"
}

// --- checker ----------------------------------------------------------------

/** Whether a checker type is the ES library's own `Promise<T>` (by the declaration of its symbol, never its name). */
function isEsPromise(ctx: LowerContext, type: TypeRef): boolean {
  return certain(() => ctx.adapter.libraryTypeName(type)) === "Promise"
}

/** Whether a checker type is the ES `Promise<T>` or `PromiseLike<T>`. */
function isEsPromiseLike(ctx: LowerContext, type: TypeRef): boolean {
  const name = certain(() => ctx.adapter.libraryTypeName(type))
  return name === "Promise" || name === "PromiseLike"
}

/** The checker type a function-like node returns: its annotation's, else its own signature's. */
function declaredReturnType(ctx: LowerContext, node: Node): TypeRef | undefined {
  const annotation = (node as unknown as { type?: Node }).type
  if (annotation !== undefined) return certain(() => ctx.adapter.typeAt(annotation))
  const own = ownSignature(ctx, node)
  return own === undefined ? undefined : certain(() => ctx.adapter.signatureShape(own).returnType)
}

/** Whether an identifier names a module-level mutable binding (`let`/`var` at the top of a source file). */
function isModuleMutableBinding(ctx: LowerContext, identifier: Node): boolean {
  const symbol = certain(() => ctx.adapter.symbolAt(identifier))
  if (symbol === undefined) return false
  const declaration = certain(() => ctx.adapter.primaryDeclaration(certain(() => ctx.adapter.canonicalSymbol(symbol))))
  if (declaration === undefined || declaration.kind !== SyntaxKind.VariableDeclaration) return false
  const list = declaration.parent
  const statement = list?.parent
  if (list === undefined || statement === undefined || statement.kind !== SyntaxKind.VariableStatement) return false
  if (statement.parent?.kind !== SyntaxKind.SourceFile) return false
  const declared = bindingKind(list)
  // A `let` that nothing writes is a constant (T-P6-325).
  return declared === "var" || (declared === "let" && letWrittenAt(ctx, declaration) !== undefined)
}

// --- functions --------------------------------------------------------------

/** Does the constant that the async function `node` initialises have a type that says it gives something else than a promise
 * (`const f: () => void = async () => { … }`, T-P6-262)? A call at that type awaits nothing and says so nowhere: the promise is no
 * `undefined`, and what it throws reaches no caller, while the sequential model runs the body in the call. */
function hidesPromise(ctx: LowerContext, node: Node): boolean {
  const { type } = (node.parent ?? {}) as unknown as { readonly type?: Node }
  const declared = type !== undefined ? certain(() => ctx.adapter.typeAt(type)) : undefined
  if (declared === undefined) return false
  const signatures = certain(() => ctx.adapter.callSignatures(declared))
  // A type with no signature of its own (`unknown`, `Cb | undefined`) says nothing of a promise either.
  return signatures.length === 0 || signatures.some((signature) => {
    const result = certain(() => ctx.adapter.signatureShape(signature).returnType)
    return result === undefined || !isEsPromise(ctx, result)
  })
}

/** The refusal of an async function-like node the adapter does not lower: an async generator, an async method
 * (`self` is the method's receiver), or one whose promise its constant hides ({@link hidesPromise}). `undefined` for every other node. */
export function asyncFunctionRefusal(ctx: LowerContext, node: Node, name: string, method: boolean): Diagnostic | undefined {
  if (!isAsyncFunction(node)) return undefined
  if ((node as unknown as { asteriskToken?: unknown }).asteriskToken !== undefined) {
    return refuseExpr(ctx, "TSL-E406", node, `${name} is an async generator: its values are produced across awaits on demand, which the sequential model does not run`)
  }
  if (method) return refuseExpr(ctx, "TSL-E406", node, `${name} is an async method: its receiver is shared state across every await of its body`)
  if (hidesPromise(ctx, node)) return refuseExpr(ctx, "TSL-E406", node, `${name} is an async function whose declared type does not say that it gives a promise, so its callers cannot await it: declare the result as a Promise`)
  return undefined
}

/** Lower the body of a function-like declaration inside its async frame. */
export function withAsyncFrame<A>(ctx: LowerContext, node: Node, body: () => A): A {
  const async = isAsyncFunction(node)
  const stack = stackOf(frames, ctx)
  stack.push({ async, awaits: async && containsAwait(node) })
  try {
    return body()
  } finally {
    stack.pop()
  }
}

/** The result type of a lowered function. `declared` is the type mapper's answer for a non-async function's declared
 * result, returned as is unless it is refused because the function returns a Promise without being `async`
 * (TSL-E406); for an async function (`declared` is `undefined`) it is the awaited type of its `Promise<T>`: the body
 * returns `T`. */
export function asyncResultType(ctx: LowerContext, node: Node, name: string, declared: TsirType | Diagnostic | undefined): TsirType | Diagnostic {
  if (declared !== undefined && !("code" in declared)) return declared
  const returned = declaredReturnType(ctx, node)
  const promise = returned !== undefined && isEsPromise(ctx, returned)
  if (declared !== undefined) return promise ? refuseExpr(ctx, "TSL-E406", node, `${name} returns a Promise without being async: the promise is not awaited where it is created`) : declared
  const inner = promise ? certain(() => ctx.adapter.typeArguments(returned))?.[0] : undefined
  if (inner === undefined) return refuseExpr(ctx, "TSL-E406", node, `the result of the async function ${name} is not a Promise of one type`)
  return mapType(ctx.types, inner, node, 0)
}

/** The located interleaving assumption of every async function of a module that survived extraction. */
export function asyncAssumptions(module: TsirModule): Assumption[] {
  return module.functions.filter((fn: TsirFunction) => fn.effects.async).map((fn) => ({
    id: `${ASYNC_ASSUMPTION_PREFIX}${fn.name}` as Assumption["id"],
    k: "realm" as const,
    span: fn.span,
    note: ASYNC_ASSUMPTION_NOTE,
  }))
}

// --- expressions ------------------------------------------------------------

/** An async lambda (an arrow or function expression inside a declaration): its promise is a value. */
export function asyncLambdaRefusal(ctx: LowerContext, node: Node): Diagnostic | undefined {
  if (!isAsyncFunction(node)) return undefined
  return refuseExpr(ctx, "TSL-E406", node, "an async lambda creates a promise that is a value (it is not awaited where it is created): declare an async function and await its call")
}

/** `for await (…)`: refused (it awaits each element on its own schedule). */
export function forAwaitRefusal(ctx: LowerContext, node: Node): Diagnostic | undefined {
  if ((node as unknown as { awaitModifier?: unknown }).awaitModifier === undefined) return undefined
  return refuseExpr(ctx, "TSL-E406", node, "for await awaits every element of the iterable: iterate the awaited values with for…of instead")
}

/** A reference to a module-level mutable binding inside a function that awaits (TSL-E308). Called for every
 * identifier the lowering resolves to a module declaration. */
export function crossAwaitStateRefusal(ctx: LowerContext, identifier: Node): Diagnostic | undefined {
  const frame = currentFrame(ctx)
  if (frame === undefined || !frame.awaits) return undefined
  if (!isModuleMutableBinding(ctx, identifier)) return undefined
  return refuseExpr(ctx, "TSL-E308", identifier, `the module-level mutable binding \`${nameOf(identifier)}\` is used by a function that awaits: another job may change it between the await and its resumption`)
}

/** The type a contextual `T | PromiseLike<T>` demands inside an async function (a returned value's contextual type):
 * the one part that is not the ES `Promise`/`PromiseLike`; `undefined` outside an async function, or when the parts
 * left are not exactly one. */
export function awaitedContextualType(ctx: LowerContext, contextual: TypeRef): TypeRef | undefined {
  if (currentFrame(ctx)?.async !== true) return undefined
  const parts = certain(() => ctx.adapter.unionParts(contextual))
  if (parts.length < 2) return undefined
  const values = parts.filter((part) => !isEsPromiseLike(ctx, part))
  return values.length === 1 && values.length < parts.length ? values[0] : undefined
}

/** The awaited type of a call of one of the program's functions (the lowering's user-call branches), when the call is
 * the operand being awaited; else the refusal of a promise that is not awaited, when the call's type did not map
 * because it is a Promise; `undefined` when the call is not about promises. `mapped` says whether the call's own type
 * mapped. */
export function awaitedCallType(ctx: LowerContext, call: Node, mapped: boolean): TsirType | Diagnostic | undefined {
  const top = awaitedOperands.get(ctx)?.at(-1)
  const awaited = top !== undefined && !top.consumed && same(top.node, call)
  if (mapped && !awaited) return undefined
  const type = certain(() => ctx.adapter.typeAt(call))
  if (type === undefined || !isEsPromise(ctx, type)) return undefined
  if (awaited) {
    // Only a call that returns the ES Promise is an awaited operand (`await plusTwo(a)` of a number is not).
    top.consumed = true
    return top.type
  }
  const callee = (call as unknown as { expression: Node }).expression
  return refuseExpr(ctx, "TSL-E406", call, `the promise of ${nameOf(callee)}(…) is not awaited where it is created: write \`await ${nameOf(callee)}(…)\` (a promise kept as a value runs its callee concurrently with what follows)`)
}

/** A `Promise.all` call that reaches the ordinary call lowering is not awaited (the awaited one is lowered by
 * {@link lowerAwait}); every other scheduling operation is refused, keyed by resolved origin (the ES `Promise`) or by
 * the name of a host global. `ref` is the call's resolved ES built-in, if any. */
export function schedulingRefusal(ctx: LowerContext, call: Node, ref: BuiltinRef | undefined, isNew: boolean): Diagnostic | undefined {
  if (ref !== undefined && (ref.owner === "Promise" || ref.owner === "PromiseLike")) {
    if (isNew || ref.placement === "constructor") return refuseExpr(ctx, "TSL-E407", call, "`new Promise` runs its executor's callbacks on a schedule the model does not run")
    if (ref.placement === "static" && ADMITTED_STATICS.has(ref.member)) {
      return refuseExpr(ctx, "TSL-E406", call, "the Promise.all is not awaited where it is created: write `await Promise.all([…])`")
    }
    const label = ref.placement === "static" ? `Promise.${ref.member}` : ref.member
    return refuseExpr(ctx, "TSL-E407", call, `\`${label}\` schedules a continuation the model does not run: await the call of an async function instead`)
  }
  const callee = (call as unknown as { expression: Node }).expression
  if (callee.kind === SyntaxKind.Identifier && SCHEDULING_GLOBALS.has(nameOf(callee)) && resolveModuleDecl(ctx, callee) === undefined && localOf(ctx, callee) === undefined) {
    return refuseExpr(ctx, "TSL-E407", call, `\`${nameOf(callee)}\` schedules a callback the model does not run (timers and microtasks are outside the sequential model)`)
  }
  if (callee.kind === SyntaxKind.PropertyAccessExpression) {
    const member = nameOf((callee as unknown as { name: Node }).name)
    if (EVENT_MEMBERS.has(member)) return refuseExpr(ctx, "TSL-E407", call, `\`${member}\` registers or fires an event listener, which runs on a schedule the model does not run`)
  }
  return undefined
}
