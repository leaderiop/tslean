import { NATIVE_ERROR_CONSTRUCTORS } from "@ts-lean/tsir/builtins"
import { staticPropertyKey } from "../literal-text.ts"
import { writtenAt, writtenDetail } from "../lower/written-names.ts"
import { isEsGlobalAt } from "../origin.ts"
import type { CheckerAdapter, Node, SourceFile, SymbolRef, TypeRef } from "../tsapi.ts"
import { certain, SyntaxKind } from "../tsapi.ts"
import { declarationNames, memberText, symbolKeyOf } from "./names.ts"

/* What a class declares, read from its syntax and symbols: a record with methods, an error class, or why it is neither. No
 * type is mapped. */

/** Why a class is outside the record+methods shape: the code the class lowering refuses it with, the node it locates, and
 * the detail that follows `class <name> ` in its message. */
export interface RecordClassRefusal {
  readonly code: "TSL-E242" | "TSL-E253" | "TSL-E121" | "TSL-E122"
  readonly node: Node
  readonly detail: string
}

/** A method of a record class: its declaration, its JavaScript key, the file that declares it, and whether the class
 * inherits it from a program class it extends (T-P6-06: not overridden, the base's method over the subclass's record). */
export interface RecordClassMethod {
  readonly node: Node
  readonly key: string
  readonly file: SourceFile
  readonly inherited: boolean
}

/** A readonly data field of a record class: its name node, its JavaScript key, whether it is optional, its initialiser
 * (`readonly k = e`, T-P6-09: part of the constructor's assignments), `undefined` without one, and whether it has `declare`, which says
 * that other code gives it. */
export interface RecordClassField {
  readonly name: Node
  readonly key: string
  readonly optional: boolean
  readonly initializer: Node | undefined
  readonly isDeclared: boolean
}

/** A class inside the record+methods shape: its readonly data fields (the record) and its methods (each a function
 * `Class.method` over `self`), keyed by their JavaScript keys. A class that extends an admitted program class (T-P6-06)
 * holds its base's fields first, then its own; its methods are its own, then every base method it does not override.
 * T-P6-09: its `get` accessors are functions `Class.key` over `self` too (own, then every base accessor it does not
 * override); its `static` methods are module functions `Class.key` without `self` (own only: an inherited static is the
 * base's declaration, which the checker resolves a call to); `ctor` is its own constructor's implementation (the function
 * `Class.constructor` returning the record), `undefined` when the class declares none; `base` is the program class it
 * extends; `merged` says an interface of its own file merges with it, so
 * the type of an instance of a class that extends it may have members that no class body declares (T-P6-142); `chain` is
 * the declaration of the class and those of the classes it extends, whose bodies declare every member the shape holds. */
export interface RecordClassShape {
  readonly fields: readonly RecordClassField[]
  readonly methods: readonly RecordClassMethod[]
  readonly getters: readonly RecordClassMethod[]
  readonly statics: readonly RecordClassMethod[]
  readonly ctor: Node | undefined
  readonly base: RecordClassBase | undefined
  readonly merged: boolean
  readonly chain: readonly Node[]
}

/** The program class that a record class extends. */
export interface RecordClassBase {
  readonly shape: RecordClassShape
  readonly declaration: Node
  readonly file: SourceFile
}

/** T-P6-06: a class whose heritage reaches the built-in `Error` or a NativeError (`class E extends Error {}`, through any
 * chain of such classes) and that adds nothing to the instance: no member but a constructor that only forwards its
 * parameters to `super`. Its instance is the modelled error value of `native` (`new E(m)` builds what `new native(m)`
 * builds, ECMA-262 §20.5.1.1: `name` is inherited from the native prototype, `message` is the argument); the class has no
 * record and no function of its own. */
export interface ErrorClassShape {
  readonly error: string
}

/** What the shape test needs beyond the statement: the checker, to resolve an `extends` target, and the program's files,
 * the only ones whose classes are program classes. */
export interface ClassShapeEnv {
  readonly adapter: CheckerAdapter
  readonly sourceFiles: readonly SourceFile[]
  readonly repoRoot: string
}

/** T-P6-05: the ONE shape test of a user class (not an Effect adapter class, which the caller sets aside first), read by the
 * class lowering (`lowerClass`, which refuses the class with the returned code) and by the type mapper (which declares an
 * admitted class as the record of its fields `t:<file>#<Class>` and refuses the rest TSL-E107 naming this code). A class
 * is admitted when it has no decorator, no type parameters, and only methods with a static key and readonly fields
 * without an initialiser, none of them a private name: a plain record value has no private slot, so an instance's `#x` is
 * not a field the record can carry. Heritage (T-P6-06): `implements` changes no run-time behaviour and is admitted;
 * `extends B` is admitted when `B` is named by an identifier without type arguments and is an admitted program class (the
 * record is B's fields then the class's; a field may not be redeclared, a method may be overridden) or `Error`/a
 * NativeError or such an error class (the {@link ErrorClassShape}); every other `extends` (an expression, a generic base, a
 * library class, a mixin) is refused TSL-E121, located at the heritage clause. A class to whose type another declaration adds
 * a member is refused TSL-E121 at the class (T-P6-142, {@link addedMember}). */
export function recordClassShape(sf: SourceFile, statement: Node, env: ClassShapeEnv): RecordClassShape | ErrorClassShape | RecordClassRefusal {
  const view = statement as unknown as { readonly heritageClauses?: readonly Node[]; readonly members: readonly Node[] }
  // A decorator runs when the module loads and may replace the class or the member it decorates: the model would describe
  // the undecorated one (T-P2-56).
  const decorated = [statement, ...view.members, ...view.members.flatMap((m) => (m as unknown as { readonly parameters?: readonly Node[] }).parameters ?? [])]
  const decorator = decorated.flatMap((node) => ((node as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []).filter((m) => m.kind === SyntaxKind.Decorator))[0]
  if (decorator !== undefined) return { code: "TSL-E242", node: decorator, detail: "is decorated: a decorator runs when the module loads and may replace the class or its member; the model does not run it" }
  const write = writtenAt(env, statement)
  if (write !== undefined) return { code: "TSL-E253", node: statement, detail: writtenDetail(write) }
  // Heritage is judged before genericity (the order of the refusals before T-P6-06): a generic class with an `extends`
  // outside the admitted shapes keeps its heritage refusal.
  const extended = extendsBase(statement, env)
  if (extended !== undefined && "code" in extended) return extended
  if (((statement as unknown as { readonly typeParameters?: readonly Node[] }).typeParameters?.length ?? 0) > 0) {
    return { code: "TSL-E122", node: statement, detail: "is generic: only generic functions and types are instantiated, so write the class at the concrete type, or use an interface with plain functions" }
  }
  if (extended !== undefined && "error" in extended) return errorClassShape(statement, extended, env.adapter)
  const base = extended?.shape
  const fields: RecordClassField[] = []
  const methods: RecordClassMethod[] = []
  const getters: RecordClassMethod[] = []
  const statics: RecordClassMethod[] = []
  const constructors: Node[] = []
  for (const member of view.members) {
    if ((member as unknown as { readonly name?: Node }).name?.kind === SyntaxKind.PrivateIdentifier) {
      return { code: "TSL-E121", node: member, detail: "has a private member — a record value has no private slot" }
    }
    const modifiers = new Set(((member as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []).map((m) => m.kind))
    const isStatic = modifiers.has(SyntaxKind.StaticKeyword)
    if (member.kind === SyntaxKind.SemicolonClassElement) continue
    if (member.kind === SyntaxKind.MethodDeclaration) {
      // A member's name is its JavaScript key: a quoted name's exact value (the API's text drops a leading U+FEFF), never a
      // computed name's text (T-P2-50).
      const key = staticPropertyKey(sf, (member as unknown as { readonly name: Node }).name)
      if (key === undefined) return { code: "TSL-E121", node: member, detail: "has a method whose name is not a static key (a computed or non-canonical numeric name)" }
      // T-P6-09: a static method is a module function `Class.key` without `self`. Its id shares the namespace of the
      // instance members' and of the constructor's (`Class.constructor`), so a static of one of those keys is refused.
      if (isStatic) statics.push({ node: member, key, file: sf, inherited: false })
      else methods.push({ node: member, key, file: sf, inherited: false })
      continue
    }
    if (member.kind === SyntaxKind.GetAccessor && !isStatic) {
      const key = staticPropertyKey(sf, (member as unknown as { readonly name: Node }).name)
      if (key === undefined) return { code: "TSL-E121", node: member, detail: "has a get accessor whose name is not a static key (a computed or non-canonical numeric name)" }
      getters.push({ node: member, key, file: sf, inherited: false })
      continue
    }
    if (member.kind === SyntaxKind.Constructor) {
      constructors.push(member)
      continue
    }
    if (member.kind === SyntaxKind.PropertyDeclaration && !isStatic && !modifiers.has(SyntaxKind.AccessorKeyword)) {
      // The native AST holds a field's `?` (or `!`) as its postfix token.
      const memberView = member as unknown as { readonly name: Node; readonly initializer?: Node; readonly postfixToken?: Node }
      const key = staticPropertyKey(sf, memberView.name)
      if (key === undefined) return { code: "TSL-E121", node: member, detail: "has a field whose name is not a static key (a computed or non-canonical numeric name)" }
      if (!modifiers.has(SyntaxKind.ReadonlyKeyword)) {
        return { code: "TSL-E121", node: member, detail: `member is a mutable field (${key}): a write to it mutates the instance (TSL-E311), which a record value does not model` }
      }
      // A redeclared field may narrow the base's type (the checker admits it where class fields are not defined, TS2612
      // otherwise), so the record would disagree with the base's: refused. A field over an inherited method, or a method
      // over an inherited field, is ill-typed (TS2425, TS2426) and never reaches the lowering.
      if (base?.fields.some((field) => field.key === key) === true) {
        return { code: "TSL-E121", node: member, detail: `redeclares the inherited field ${key}` }
      }
      fields.push({ name: memberView.name, key, optional: memberView.postfixToken?.kind === SyntaxKind.QuestionToken, initializer: memberView.initializer, isDeclared: modifiers.has(SyntaxKind.DeclareKeyword) })
      continue
    }
    return { code: "TSL-E121", node: member, detail: `member is ${memberKindPhrase(member, isStatic)}` }
  }
  // T-P6-09: the constructor. Its body is judged by the lowering (`Class.constructor`, refused alone and located); what the
  // record cannot hold is judged here: a parameter property declares a field outside the class body, an overloaded
  // constructor is several signatures of one function, and a derived class's constructor must call `super(...)`, which
  // builds the base's part of the instance (not modelled).
  const ctor = constructors.find((c) => (c as unknown as { readonly body?: Node }).body !== undefined)
  if (constructors.length > 1) return { code: "TSL-E121", node: constructors[0]!, detail: "member is a constructor with overload signatures" }
  if (ctor !== undefined) {
    const parameters = (ctor as unknown as { readonly parameters: readonly Node[] }).parameters
    const property = parameters.find((p) => ((p as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []).length > 0)
    if (property !== undefined) return { code: "TSL-E121", node: property, detail: "member is a constructor with a parameter property: the field it declares is outside the class body" }
    if (base !== undefined) return { code: "TSL-E121", node: ctor, detail: "member is a constructor of a derived class: its `super(...)` call builds the base's part of the instance, which is not modelled" }
  }
  const instanceKeys = new Set([...fields, ...methods, ...getters].map((member) => member.key))
  for (const fn of statics) {
    if (fn.key === "constructor" || instanceKeys.has(fn.key)) {
      return { code: "TSL-E121", node: fn.node, detail: `has a static method ${fn.key} whose function \`${(statement as unknown as { readonly name?: { readonly text?: string } }).name?.text ?? "<anonymous>"}.${fn.key}\` would share its name with ${fn.key === "constructor" ? "the constructor's" : "an instance member's"}` }
    }
  }
  const ownMerged = mergesWithOwnFile(sf, statement)
  const chain = [statement, ...(base?.chain ?? [])]
  const added = ownMerged ? undefined : addedMember(statement, env.adapter, chain, base?.merged === true)
  if (added !== undefined) {
    return { code: "TSL-E121", node: statement, detail: `has ${added} that its class body does not define: an interface of its name adds it (a module augmentation, another file, or one merged with a base), and the record of an instance does not hold it` }
  }
  if (base === undefined) return { fields, methods, getters, statics, ctor, base: undefined, merged: ownMerged, chain }
  const own = new Set([...methods, ...getters].map((method) => method.key))
  const inherited = base.methods.filter((method) => !own.has(method.key)).map((method) => ({ ...method, inherited: true }))
  const inheritedGetters = base.getters.filter((getter) => !own.has(getter.key)).map((getter) => ({ ...getter, inherited: true }))
  return { fields: [...base.fields, ...fields], methods: [...methods, ...inherited], getters: [...getters, ...inheritedGetters], statics, ctor, base: extended, merged: ownMerged, chain }
}

/** Whether `new` of the class certainly runs no code that gives a field a value (`noConstruction` of its record, T-P6-659): neither the class nor
 * one that it extends has a constructor or an initialiser, also not one that the lowering refuses. `false` where the shape does not decide it:
 * a `declare` field, an accessor with the name of a field, and an interface that merges with a class of the chain. */
export function constructsNothing(shape: RecordClassShape): boolean {
  const classes = (one: RecordClassShape): readonly RecordClassShape[] => [one, ...(one.base === undefined ? [] : classes(one.base.shape))]
  const fields = new Set(shape.fields.map(({ key }) => key))
  return fields.size > 0 && classes(shape).every((one) => one.ctor === undefined && !one.merged) &&
    shape.fields.every(({ initializer, isDeclared }) => initializer === undefined && !isDeclared) && shape.getters.every(({ key }) => !fields.has(key))
}

/** Whether an interface at the top level of the class's file merges with it: one of its name, or the default export beside a
 * class that is the default export too, whatever each is called (`declarationNames`, T-P6-148). Its record is then
 * that of the whole instance type (T-P6-106, T-P6-120), with the members any other declaration adds. */
function mergesWithOwnFile(sf: SourceFile, statement: Node): boolean {
  const { interfaces } = topLevelOf(sf)
  return declarationNames(statement).some((name) => interfaces.has(name))
}

interface TopLevel {
  readonly statements: ReadonlySet<Node>
  /** The names of its interfaces ({@link declarationNames}). */
  readonly interfaces: ReadonlySet<string>
}

const topLevels = new WeakMap<SourceFile, TopLevel>()

/** The top level of a file, read once: each class, and each type that is one, asks for it (T-P6-484). */
export function topLevelOf(sf: SourceFile): TopLevel {
  let known = topLevels.get(sf)
  if (known === undefined) {
    const statements = [...(sf.statements ?? [])]
    known = { statements: new Set(statements), interfaces: new Set(statements.filter((one) => one.kind === SyntaxKind.InterfaceDeclaration).flatMap((one) => [...declarationNames(one)])) }
    topLevels.set(sf, known)
  }
  return known
}

/** T-P6-142: what the type of an instance has beyond the members that the class body, or that of a class it extends, declares:
 * an index signature, a call signature or a property, named for the refusal. An interface of the class's name adds it, from
 * `declare module`, `declare global` or another script file, or merged with the base (`mergedBase`; when one merged further
 * up adds a member, the base is refused itself). TypeScript then types a read, a call or a widening of an instance by a
 * member that no code gives it. A member the interface only declares again (an overload of a method, a field with its type)
 * adds nothing. An interface may extend a class, so a member is judged by the class that declares it (one of `chain`), not
 * by being declared in some class. The checker is asked only when there is such a declaration. */
function addedMember(statement: Node, adapter: CheckerAdapter, chain: readonly Node[], mergedBase: boolean): string | undefined {
  // A class without a name has no record, and nothing can name it to add a member.
  const name = (statement as unknown as { readonly name?: Node }).name
  const symbol = name === undefined ? undefined : certain(() => adapter.symbolAt(name))
  if (name === undefined || symbol === undefined) return undefined
  if (!mergedBase && adapter.declarationPaths(symbol).length === 1) return undefined
  const type = certain(() => adapter.typeAt(name))
  if (type === undefined) return undefined
  if (certain(() => adapter.indexInfos(type)).length > 0) return "an index signature"
  if (certain(() => adapter.callSignatures(type)).length > 0) return "a call signature"
  const inChain = (member: Node): boolean => {
    const owner = certain(() => adapter.parentOf(member))
    return chain.some((declaration) => declaration === owner)
  }
  const property = certain(() => adapter.properties(type)).find((p) => !certain(() => adapter.declarationsOf(p)).some(inChain))
  return property === undefined ? undefined : memberPhrase(adapter, property)
}

/** A member of an object type, named for a refusal. The checker's name of a symbol-keyed member (`symbolKeyOf`) and of a
 * private name (`__#<symbol id>@#x`) holds a symbol id, which differs between runs, so neither reaches the message. */
export function memberPhrase(adapter: CheckerAdapter, property: SymbolRef): string {
  const symbolKey = symbolKeyOf(adapter, property)
  return symbolKey === undefined ? `the member ${memberText(adapter, property)}` : `the member keyed by the symbol \`${symbolKey}\``
}

/** The member kind a class member outside the record+methods shape is (T-P6-09), named so the refusal says which kind:
 * the census groups refusals by their message, so each kind is its own group. */
function memberKindPhrase(member: Node, isStatic: boolean): string {
  switch (member.kind) {
    case SyntaxKind.SetAccessor:
      return "a set accessor: a write through it runs code, which a record value does not hold"
    case SyntaxKind.GetAccessor:
      return "a static get accessor: it runs code on the class, which is not a value of the model"
    case SyntaxKind.ClassStaticBlockDeclaration:
      return "a static block: it runs when the class is defined, as module state"
    case SyntaxKind.IndexSignature:
      return "an index signature: a record has a fixed set of keys"
    case SyntaxKind.PropertyDeclaration:
      return isStatic ? "a static field: it is module state, not a field of the instance" : "an auto-accessor field: its storage is private and reached through an accessor"
    default:
      return "neither a readonly field, a method, a get accessor nor a constructor"
  }
}

/** The shape a class's `extends` clause contributes: `undefined` without one, the base's record shape or error shape, or the
 * refusal of a base outside both (located at the clause). `implements` clauses are skipped: they only check the class. */
function extendsBase(statement: Node, env: ClassShapeEnv): RecordClassBase | ErrorClassShape | RecordClassRefusal | undefined {
  const clauses = (statement as unknown as { readonly heritageClauses?: readonly Node[] }).heritageClauses ?? []
  const clause = clauses.find((c) => (c as unknown as { readonly token: SyntaxKind }).token === SyntaxKind.ExtendsKeyword)
  if (clause === undefined) return undefined
  const target = (clause as unknown as { readonly types: readonly Node[] }).types[0]
  const refused = (detail: string): RecordClassRefusal => ({ code: "TSL-E121", node: clause, detail: `has heritage — ${detail}` })
  if (target === undefined) return refused("an `extends` clause without a class")
  const targetView = target as unknown as { readonly expression: Node; readonly typeArguments?: readonly Node[] }
  if ((targetView.typeArguments?.length ?? 0) > 0) return refused("it extends a generic base (type arguments), which the record model does not instantiate")
  if (targetView.expression.kind !== SyntaxKind.Identifier) return refused("it extends an expression (a call, a member or a mixin), not a class named by an identifier")
  const name = (targetView.expression as unknown as { readonly text: string }).text
  const symbol = certain(() => env.adapter.symbolAt(targetView.expression))
  if (symbol === undefined) return refused(`its base ${name} does not resolve`)
  const canonical = certain(() => env.adapter.canonicalSymbol(symbol))
  if (isEsGlobalAt(env.adapter, targetView.expression)) {
    const global = env.adapter.symbolName(canonical)
    if (NATIVE_ERROR_CONSTRUCTORS.includes(global)) return { error: global }
    return refused(`it extends the built-in ${global}, which only Error and the NativeErrors are modelled for`)
  }
  const program = programClassOf(env, canonical)
  if (program === undefined) return refused(`its base ${name} is not a class of the program (a library class, an ambient class or a value)`)
  const { declaration, file } = program
  // A class that extends itself, directly or through others, is ill-typed (TS2506) and never reaches the lowering, so the
  // recursion ends at a class without `extends`.
  const shape = recordClassShape(file, declaration, env)
  if (isRecordClassRefusal(shape)) return refused(`its base ${name} is outside the record+methods shape (${shape.code}: class ${name} ${shape.detail})`)
  return isErrorClassShape(shape) ? shape : { shape, declaration, file }
}

/** The class declaration a (canonical) symbol names when it is a class of the program: declared by a class statement with
 * run-time code (not ambient) in one of the project's own source files (not a declaration file, not an installed package).
 * `undefined` for any other symbol. */
export function programClassOf(env: ClassShapeEnv, symbol: SymbolRef): { readonly declaration: Node; readonly file: SourceFile } | undefined {
  const declaration = certain(() => env.adapter.primaryDeclaration(symbol))
  const file = declaration === undefined ? undefined : certain(() => env.adapter.sourceFileOf(declaration))
  if (declaration === undefined || declaration.kind !== SyntaxKind.ClassDeclaration || file === undefined || file.isDeclarationFile || !env.sourceFiles.includes(file) || isAmbientClass(declaration)) {
    return undefined
  }
  return { declaration, file }
}

/** The shape of a class whose base is an error class: admitted when the class adds nothing to the instance (no member,
 * or a constructor that only forwards its parameters to `super` in order, which is what the implicit one does). */
function errorClassShape(statement: Node, base: ErrorClassShape, adapter: CheckerAdapter): ErrorClassShape | RecordClassRefusal {
  const members = (statement as unknown as { readonly members: readonly Node[] }).members
  for (const member of members) {
    if (member.kind === SyntaxKind.Constructor && isForwardingConstructor(member, adapter)) continue
    const detail =
      member.kind === SyntaxKind.Constructor
        ? `extends ${base.error} with a constructor that does more than forward its parameters to super`
        : `extends ${base.error} and declares a member: the modelled error value holds only name and message`
    return { code: "TSL-E121", node: member, detail }
  }
  return base
}

/** `constructor(a, b) { super(a, b) }`: plain parameters (no default, rest, modifier or pattern) passed to `super` in order,
 * the body's only statement. An argument is its parameter by the checker's symbol, never by its spelling. */
function isForwardingConstructor(member: Node, adapter: CheckerAdapter): boolean {
  const view = member as unknown as {
    readonly parameters: readonly { readonly name: Node; readonly initializer?: Node; readonly modifiers?: readonly Node[] }[]
    readonly body?: { readonly statements: readonly Node[] }
  }
  for (const parameter of view.parameters) {
    // A rest parameter can only be spread into `super` (an argument that is not an identifier), so it needs no test here.
    if (parameter.name.kind !== SyntaxKind.Identifier || parameter.initializer !== undefined || (parameter.modifiers?.length ?? 0) > 0) return false
  }
  const statements = view.body?.statements ?? []
  if (statements.length !== 1 || statements[0]!.kind !== SyntaxKind.ExpressionStatement) return false
  const call = (statements[0] as unknown as { readonly expression: Node }).expression
  if (call.kind !== SyntaxKind.CallExpression) return false
  const callView = call as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
  if (callView.expression.kind !== SyntaxKind.SuperKeyword || callView.arguments.length !== view.parameters.length) return false
  return callView.arguments.every((argument, index) => {
    if (argument.kind !== SyntaxKind.Identifier) return false
    const [passed, declared] = certain(() => adapter.symbolsAt([argument, view.parameters[index]!.name]))
    return passed !== undefined && declared !== undefined && adapter.symbolId(passed) === adapter.symbolId(declared)
  })
}

/** Whether a class is ambient (`declare class`): it has no run-time code, so the class lowering gives it no verdict (its
 * outcome is `typeOnly`). A declaration file is never collected (the extraction lowers only the program's own modules). */
export function isAmbientClass(statement: Node): boolean {
  return ((statement as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []).some((m) => m.kind === SyntaxKind.DeclareKeyword)
}

/** Whether a class shape is a refusal. */
export function isRecordClassRefusal(shape: RecordClassShape | ErrorClassShape | RecordClassRefusal): shape is RecordClassRefusal {
  return "code" in shape
}

/** Whether a class shape is an error class (T-P6-06). */
export function isErrorClassShape(shape: RecordClassShape | ErrorClassShape | RecordClassRefusal): shape is ErrorClassShape {
  return "error" in shape
}

/** The keys of the get accessors, own and inherited, of the class that `type` is an instance of, when the class lowering admits it (T-P6-813): its
 * record holds its fields and none of these. A key that is a field of the class too is not among them: a field gives the abstract accessor of a base
 * its value, or an accessor an abstract field. `undefined` for any other type: one that is no class of the program, or a refused class. */
export function gettersOfClass(env: ClassShapeEnv, type: TypeRef): ReadonlySet<string> | undefined {
  const symbol = certain(() => env.adapter.typeSymbol(type))
  const program = symbol === undefined || !env.adapter.symbolFacts(symbol).has("class") ? undefined : programClassOf(env, symbol)
  const shape = program === undefined ? undefined : recordClassShape(program.file, program.declaration, env)
  if (shape === undefined || isErrorClassShape(shape) || isRecordClassRefusal(shape)) return undefined
  const getters = new Set(shape.getters.map(({ key }) => key)).difference(new Set(shape.fields.map(({ key }) => key)))
  return getters.size === 0 ? undefined : getters
}
