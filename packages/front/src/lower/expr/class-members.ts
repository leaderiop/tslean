import { idModule, idName } from "@ts-lean/tsir"
import type { DeclId, TsirExpr } from "@ts-lean/tsir"
import { SyntaxKind, bindingKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { isErrorClassShape, isRecordClassRefusal, programClassOf, recordClassOf, recordClassShape } from "../../types.ts"
import { refuseExpr, valueDeclId } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { staticPropertyKey } from "../literal-text.ts"
import { userCallType } from "./arguments.ts"
import { ctxSpan, deferredType, typeAt } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { SELF_ID } from "./this.ts"

/* Record classes of the program: their construction, their static methods and their get accessors. */

/** A read of a `get` accessor of an admitted record class (T-P6-09): the accessor is the function `Class.key` over the
 * record. Only a read that runs the class's own accessor is that call: `this.key` in a member of the class being lowered
 * (whose accessor, own or inherited, is that class's `Class.key`), and a read of a FRESH instance, `new C(…).key` or a
 * `const` bound to `new C(…)`. A value of the class type may be an object literal of that type, whose `key` is a plain
 * own field, or an instance of a subclass that overrides the accessor: such a read is refused TSL-E310 (the model would
 * run the class's accessor where JavaScript reads the value's own member). `undefined` when `name` is no accessor of the
 * receiver's record class. */
export function lowerAccessorRead(ctx: LowerContext, node: Node, objNode: Node, obj: TsirExpr, name: string, optionalChain: boolean): Lowered | undefined {
  const receiver = obj.type.k === "option" ? obj.type.some : obj.type
  if (receiver.k !== "ref") return undefined
  const recordClass = recordClassOf(ctx.types, receiver.decl)
  if (recordClass === undefined || !recordClass.getters.has(name)) return undefined
  const ownAccessor = !optionalChain && obj.type.k === "ref" && ((obj.k === "var" && obj.ref === SELF_ID) || freshInstanceOf(ctx, objNode, receiver.decl))
  if (!ownAccessor) {
    return refuseExpr(ctx, "TSL-E310", node, `the get accessor ${recordClass.name}.${name} read through a value of the class type: the value may be an object literal of the type, whose \`${name}\` is a plain field, or an instance of a subclass that overrides the accessor; only \`this.${name}\` in the class and a read of a fresh instance (\`new ${recordClass.name}(…)\` or a \`const\` bound to one) run the class's own accessor`)
  }
  const callee = `v:${idModule(receiver.decl)}#${idName(receiver.decl)}.${name}` as DeclId
  return { k: "call", callee, args: [obj], type: deferredType(typeAt(ctx, node)), span: ctxSpan(ctx, node) }
}

/** Is `node` a fresh instance of the record class `typeId`: `new C(…)` of that class (through parentheses), or a read
 * of a `const` declared with such an initialiser? Its accessors are then the class's own (T-P6-09). */
function freshInstanceOf(ctx: LowerContext, node: Node, typeId: string): boolean {
  let current = node
  while (current.kind === SyntaxKind.ParenthesizedExpression) current = (current as unknown as { readonly expression: Node }).expression
  if (current.kind === SyntaxKind.Identifier) {
    const symbol = certain(() => ctx.adapter.symbolAt(current))
    const declaration = symbol === undefined ? undefined : certain(() => ctx.adapter.primaryDeclaration(symbol))
    if (declaration === undefined || declaration.kind !== SyntaxKind.VariableDeclaration) return false
    const list = certain(() => ctx.adapter.parentOf(declaration))
    const initializer = (declaration as unknown as { readonly initializer?: Node }).initializer
    if (list === undefined || bindingKind(list) !== "const" || initializer === undefined) return false
    if ((declaration as unknown as { readonly name: Node }).name.kind !== SyntaxKind.Identifier) return false
    current = initializer
    while (current.kind === SyntaxKind.ParenthesizedExpression) current = (current as unknown as { readonly expression: Node }).expression
  }
  if (current.kind !== SyntaxKind.NewExpression) return false
  const target = constructedRecordClass(ctx, (current as unknown as { readonly expression: Node }).expression)
  return target !== undefined && `t:${target.rel}#${target.name}` === typeId
}

/** The admitted record class of the program a `new` callee names by an identifier, with its shape and its module; or
 * `undefined` (a refused class, an error class, a library class, a callee that is not the class's own name). */
function constructedRecordClass(ctx: LowerContext, callee: Node) {
  if (callee.kind !== SyntaxKind.Identifier) return undefined
  const symbol = certain(() => ctx.adapter.symbolAt(callee))
  if (symbol === undefined) return undefined
  const program = programClassOf(ctx, certain(() => ctx.adapter.canonicalSymbol(symbol)))
  if (program === undefined) return undefined
  const shape = recordClassShape(program.file, program.declaration, ctx)
  if (isRecordClassRefusal(shape) || isErrorClassShape(shape)) return undefined
  const name = (program.declaration as unknown as { readonly name?: { readonly text?: string } }).name?.text
  if (name === undefined) return undefined
  const rel = idModule(valueDeclId(ctx.repoRoot, program.file.fileName, name))
  return { shape, name, rel, file: program.file, declaration: program.declaration }
}

/** The fields an implicit constructor cannot build (T-P6-09): every field without an initialiser. A class with one and
 * no constructor builds an instance without that key, which its record says it holds. */
export function unbuiltFields(shape: { readonly fields: readonly { readonly key: string; readonly initializer: Node | undefined }[] }): readonly string[] {
  return shape.fields.filter((field) => field.initializer === undefined).map((field) => field.key)
}

/** `new C(…)` of an admitted record class of the program (T-P6-09): the call of its constructor function
 * `C.constructor`, which returns the record (`lowerClass`). Refused TSL-E205, located, when the class has no constructor
 * function: a derived class (its construction runs the base's through `super`), or a class without a constructor whose
 * fields are not all initialised. A constructor the lowering refused refuses its callers (TSL-E217). `undefined` for any
 * other `new`. */
export function lowerClassConstruction(ctx: LowerContext, node: Node, callee: Node, args: readonly TsirExpr[]): Lowered | undefined {
  const target = constructedRecordClass(ctx, callee)
  if (target === undefined) return undefined
  const { shape, name } = target
  if (shape.base !== undefined) return refuseExpr(ctx, "TSL-E205", node, `new ${name}: ${name} extends a program class, and the construction of its base's part (\`super\`) is not modelled`)
  if (shape.ctor === undefined && unbuiltFields(shape).length > 0) {
    return refuseExpr(ctx, "TSL-E205", node, `new ${name}: class ${name} has no constructor and its field ${unbuiltFields(shape)[0]} has no initialiser, so the instance would not hold the field its record declares`)
  }
  const rest = shape.ctor === undefined ? undefined : (shape.ctor as unknown as { readonly parameters: readonly { readonly dotDotDotToken?: unknown }[] }).parameters.find((p) => p.dotDotDotToken !== undefined)
  if (rest !== undefined) return refuseExpr(ctx, "TSL-E205", node, `new ${name}: its constructor has a rest parameter, whose arguments a \`new\` does not pack`)
  const typed = userCallType(ctx, node)
  if ("refusal" in typed) return typed.refusal
  // The constructor function returns the class's record; where the instance type maps to anything else (a class imported
  // from another module is mapped structurally until T-P6-47), the call would not have the type of its callee.
  const record = `t:${target.rel}#${name}`
  if (typed.type.k !== "ref" || typed.type.decl !== record) {
    return refuseExpr(ctx, "TSL-E205", node, `new ${name}: the instance type does not map to the record ${record} here (a class type imported from another module is not its record yet)`)
  }
  return { k: "call", callee: valueDeclId(ctx.repoRoot, target.file.fileName, `${name}.constructor`), args: [...args], type: typed.type, span: ctxSpan(ctx, node) }
}

/** `C.m(…)` where `C` names a class of the program by its own identifier and `m` resolves to a `static` method declared in
 * a class of the program (T-P6-09): the call of the module function `D.m` of the declaring class `D` (`C` itself, or a
 * base it inherits the static from: a static method reads no `this`, so the inherited one is the base's). A class value
 * read through anything but the class's name (`const K = C; K.m()`, a parameter of type `typeof C`) may be a subclass
 * that overrides `m`: not this form. A method the lowering refused (or a refused class, which has none) refuses its
 * callers (TSL-E217). `undefined` for any other call. */
export function lowerStaticMethodCall(ctx: LowerContext, node: Node, callee: Node, args: readonly TsirExpr[]): Lowered | undefined {
  if (callee.kind !== SyntaxKind.PropertyAccessExpression) return undefined
  const view = callee as unknown as { readonly expression: Node; readonly name: Node; readonly questionDotToken?: unknown }
  if (view.expression.kind !== SyntaxKind.Identifier || view.questionDotToken !== undefined) return undefined
  const classSymbol = certain(() => ctx.adapter.symbolAt(view.expression))
  if (classSymbol === undefined || programClassOf(ctx, certain(() => ctx.adapter.canonicalSymbol(classSymbol))) === undefined) return undefined
  const memberSymbol = certain(() => ctx.adapter.symbolAt(view.name))
  const member = memberSymbol === undefined ? undefined : certain(() => ctx.adapter.primaryDeclaration(memberSymbol))
  if (member === undefined || member.kind !== SyntaxKind.MethodDeclaration) return undefined
  if (!((member as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []).some((m) => m.kind === SyntaxKind.StaticKeyword)) return undefined
  const owner = certain(() => ctx.adapter.parentOf(member))
  const ownerName = owner === undefined ? undefined : (owner as unknown as { readonly name?: { readonly text?: string } }).name?.text
  const ownerFile = owner === undefined ? undefined : certain(() => ctx.adapter.sourceFileOf(owner))
  if (owner === undefined || owner.kind !== SyntaxKind.ClassDeclaration || ownerName === undefined || ownerFile === undefined || !ctx.sourceFiles.includes(ownerFile)) return undefined
  const key = staticPropertyKey(ownerFile, (member as unknown as { readonly name: Node }).name)
  if (key === undefined) return undefined
  const rest = (member as unknown as { readonly parameters: readonly { readonly dotDotDotToken?: unknown }[] }).parameters.find((p) => p.dotDotDotToken !== undefined)
  if (rest !== undefined) return refuseExpr(ctx, "TSL-E214", node, `the static method ${ownerName}.${key} has a rest parameter, whose arguments a member call does not pack`)
  const typed = userCallType(ctx, node)
  if ("refusal" in typed) return typed.refusal
  return { k: "call", callee: valueDeclId(ctx.repoRoot, ownerFile.fileName, `${ownerName}.${key}`), args: [...args], type: typed.type, span: ctxSpan(ctx, node) }
}
