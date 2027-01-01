import { allFields, exprParts, isPrimitiveType, placeExprs, recordOf, resolveDecl, stmtParts, walkExpr, walkStmts, type DeclTable, type Diagnostic, type Place, type RecordDecl, type TsirExpr, type TsirStmt, type TsirType, type TsirTypeDecl } from "@ts-lean/tsir"
import { builtinCallOf, builtinRef, catalogueRows } from "@ts-lean/tsir/builtins"
import { CODES } from "../diagnostics.ts"
import { freshnessWitness, isFreshStorage, isWritableStorage, restrictsItsOperand, returnedLocal, writeCallOf, type FreshResults, type WriteCall } from "../value-sources.ts"
import { localSourceName } from "../tsir-scope.ts"

/** Receiver mutation is never silently dropped (T-P0-47, TSL-E313).
 *
 * `groups.set(k, v)`, `out.push(x)`, `xs.sort()`, `Object.assign(target, …)`
 * change the value they are called on. The value semantics of the emitted Lean
 * has no such update: a local is an immutable `let`, a parameter is a value,
 * and the call lowers to an opaque external whose result is bound to `_`. The
 * mutation therefore vanishes, and the function means something else than the
 * TypeScript (the group-by-head fixture's grouping function could only return the empty map) while the module
 * still builds. Modelling the update is the backward-function work of T-P3-05 /
 * T-P3-08; until then the enclosing declaration is REFUSED.
 *
 * The rule is the sound minimum. A call to a receiver-mutating built-in
 * (the catalogue's `writes` fact, verified against ECMA-262) is accepted only when the
 * mutated operand is FRESH STORAGE the call can still write (`isWritableStorage`, `value-sources.ts`;
 * `Object.freeze`, `seal` and `preventExtensions` accept any fresh storage, `isFreshStorage`): it allocates
 * the value the call mutates, or it IS (through a conditional, a logical operator, a
 * cast, or a mutator that returns its operand) fresh storage, so no name, parameter,
 * field or other expression can observe the update: an array literal (spread
 * included), an object literal, a `new Map()`/`new Set()`, the result of a built-in
 * that allocates its result (`slice`, `map`, `filter`, `concat`, `split`,
 * `Object.keys`, ...), `c ? [] : [1]`, `[] || [1]`, `[1] as number[]`, and a chain of
 * returns-the-receiver mutators over one of those (`[...xs].sort().reverse()`).
 * That is what makes `[...new Set(xs)].sort()` (the canonical sorted-copy idiom)
 * and `Object.assign({ ...a }, b)` extract. A local that HOLDS a fresh value
 * (`const t = [...xs]; t.sort()`) is not tracked: it is a local receiver, the
 * shape that fixture has, and it is refused. Everything that is not provably
 * fresh is refused: a local, a parameter, a field or element reached through
 * either, a module constant, the result of a user call, a conditional with a
 * shared branch; the message names the source (`freshnessWitness`). So is a write of storage that
 * `Object.freeze`, `seal` or `preventExtensions` returned (T-P6-294): JavaScript throws there. And so is a call of an
 * `Array` member on a tuple, fresh or not ({@link updatesAList}, T-P6-300).
 *
 * Walked with the total visitor (`@ts-lean/tsir` (`walk.ts`)): a call inside a condition, a
 * loop header, a lambda body, an object field or a `genBlock` is seen as well
 * as one in a statement position. */

export interface ReceiverMutation {
  readonly call: TsirExpr
  readonly write: WriteCall
  /** The mutated operand's expression, or `null` when the call carries none
   * (an instance member whose receiver the lowering did not keep). */
  readonly operand: TsirExpr | null
  /** How the operand is described in the message. */
  readonly what: string
  /** The operand is fresh storage, or a local that holds one, which a call restricted (`Object.seal([1])`, T-P6-294). */
  readonly restricted: boolean
  /** The call updates a list and the operand is none by its type: a tuple, optional or not (T-P6-300). */
  readonly fixed: boolean
  /** What keeps the local from being updated in place, where the operand is one (T-P6-330). */
  readonly barred: string | undefined
}

/** Whether the value model has the update `write` makes, by the type of its operand (T-P6-300). A member of `Array` that
 * writes its receiver changes the elements of a LIST, and only an `array` is one. A tuple is a product: its length and the
 * place of each member are read from its type, so no update of the value reaches them (`const t: [number[]] = [[1, 2]];
 * t.pop(); return t.length` returned 1, and the update dropped an element of the only member). The type is judged under
 * its `option`: `xs?.push(1)` writes the array where there is one and nothing where there is none, whichever of
 * `undefined` and `null` stands for none, so an optional array is a list and an optional tuple is not. Every type but
 * `array` is taken for a tuple, so a new kind is refused until it has an update. A type the mapper refused is the
 * exception: the lowering refuses its declaration right after this check, and names that cause
 * (`findEmbeddedDiagnostic`). The writers of every other owner keep the shape of what they write. */
function updatesAList(write: WriteCall): boolean {
  if (write.ref.owner !== "Array" || write.operand === null) return true
  const { type } = write.operand
  const held = type.k === "option" ? type.some : type
  return held.k === "array" || "code" in held
}

/** The lowering's reading of a user call's result (T-P6-75): it judges one declaration before the program is whole, so
 * it reads every user call as a fresh result the program can write, PROVISIONALLY. A builder admitted on that reading only is re-judged once
 * the program is whole, by {@link provisionalBuilderRefusals} under the program's `writableResults` (`ownership/local.ts`),
 * from `extract.ts`: a callee that is not in that set (a function value, a function the program does not hold, a
 * function that may keep or share what it returns, or that returns it sealed) refuses the declaration `TSL-E313` there. */
export const PROVISIONAL_FRESH_RESULTS: FreshResults = { has: () => true }

/** Every receiver-mutating call in `root` whose mutated operand is not fresh storage it can write
 * (`isWritableStorage`, `value-sources.ts`), in walk order. `params` are the ids of the function's parameters
 * (they only sharpen the message). `fresh` is the user calls with a fresh, writable result the builder rule reads
 * ({@link admittedLocalBuilders}); the default is the lowering's provisional reading. */
export function findReceiverMutations(
  root: readonly TsirStmt[] | TsirExpr,
  params: ReadonlySet<string> = new Set(),
  fresh: FreshResults = PROVISIONAL_FRESH_RESULTS,
): ReceiverMutation[] {
  const found: ReceiverMutation[] = []
  const { admitted: builders, barred } = Array.isArray(root) ? judgeLocalBuilders(root as readonly TsirStmt[], fresh) : NO_BUILDERS
  /** Whether `operand` is fresh storage that a call restricted. */
  const isRestricted = (operand: TsirExpr): boolean => isFreshStorage(operand, fresh) && !isWritableStorage(operand, fresh)
  const restrictedLocals = new Set<string>()
  const stmt = (s: TsirStmt): void => {
    if (s.k === "let" && s.init !== null && isRestricted(s.init)) restrictedLocals.add(String(s.id))
  }
  const visit = (expr: TsirExpr): void => {
    const write = writeCallOf(expr)
    if (write === undefined) return
    // An owned, non-escaping local builder (T-P2-31): the translator rebinds the local.
    if (builders.has(expr)) return
    const { operand } = write
    // An indirect invocation is refused whatever it is called on: the invoked function is not in the IR.
    if (write.indirect !== true && operand !== null && updatesAList(write) && (restrictsItsOperand(write) ? isFreshStorage(operand) : isWritableStorage(operand))) return
    found.push({
      call: expr,
      write,
      operand,
      what: operand === null ? "a receiver the lowering did not keep" : (freshnessWitness(operand, params) ?? "a fresh value"),
      restricted: operand !== null && (isRestricted(operand) || restrictedLocals.has(localOf(operand) ?? "")),
      fixed: !updatesAList(write),
      barred: params.has(localOf(operand) ?? "") ? undefined : barred.get(localOf(operand) ?? ""),
    })
  }
  if (Array.isArray(root)) walkStmts(root as readonly TsirStmt[], { stmt, expr: visit })
  else walkExpr(root as TsirExpr, { stmt, expr: visit })
  return found
}

/** The TSL-E313 refusal of the first offending call in `root`, or `undefined`
 * when there is none. */
export function refuseReceiverMutation(
  root: readonly TsirStmt[] | TsirExpr,
  params: ReadonlySet<string> = new Set(),
): Diagnostic | undefined {
  const [first, ...rest] = findReceiverMutations(root, params)
  if (first === undefined) return undefined
  const registered = CODES["TSL-E313"]
  return {
    code: "TSL-E313",
    category: "error",
    message: `${registered.title}: ${receiverMutationDetail(first, rest.length)}`,
    span: first.call.span,
    hint: registered.hint,
  }
}

/** The `TSL-E313` message of `first` (without the code's title), `more` other offending calls in the declaration. */
function receiverMutationDetail(first: ReceiverMutation, more: number): string {
  const target = first.write.target === "receiver" ? "its receiver" : "its first argument"
  const others = more === 0 ? "" : ` (and ${more} more in this declaration)`
  const { ref } = first.write
  const label = `${ref.spelledOwner}${ref.placement === "instance" ? "#" : "."}${ref.member}`
  if (first.write.indirect)
    return `\`${label}\` invokes a function value the IR does not carry, so a receiver-mutating callee (\`xs.push.call(xs, 1)\`) or a callee that writes its arguments would vanish; the value semantics cannot carry that update${others}`
  if (first.fixed)
    return `\`${label}\` mutates ${target}, ${first.what}, which is a tuple and not an array: its length and the place of each member are fixed by its type, and the value semantics has no update that changes them${others}`
  if (first.restricted)
    return `\`${label}\` mutates ${target}, ${first.what}, whose storage \`Object.freeze\`, \`Object.seal\` or \`Object.preventExtensions\` restricted: JavaScript throws a \`TypeError\` when the write needs what was taken away, and the value semantics has no such state${others}`
  if (first.barred !== undefined)
    return `\`${label}\` mutates ${target}, ${first.what}, and ${first.barred}${others}`
  return `\`${label}\` mutates ${target}, ${first.what}; the value semantics cannot carry that update, so the caller and any later read would see the value from before the call${others}`
}

/** The re-judgement of a lowered body's builders once the program is whole (T-P6-75, spec 007 §4a *A user call's fresh
 * result*): the `TSL-E313` message (without the code's title) and span of the first receiver-mutating call that the
 * lowering admitted on its provisional reading of a user call ({@link PROVISIONAL_FRESH_RESULTS}) and that `fresh`, the
 * program's `writableResults`, no longer admits, or `undefined` when there is none. Only those calls count: every other
 * call was judged by the lowering already, under the same rule. */
export function provisionalBuilderRefusals(
  body: readonly TsirStmt[],
  params: ReadonlySet<string>,
  fresh: FreshResults,
): { readonly message: string; readonly span: Diagnostic["span"] } | undefined {
  const provisional = new Set(findReceiverMutations(body, params).map((found) => found.call))
  const refused = findReceiverMutations(body, params, fresh).filter((found) => !provisional.has(found.call))
  const [first] = refused
  if (first === undefined) return undefined
  return { message: receiverMutationDetail(first, refused.length - 1), span: first.call.span }
}

/** An interior assignment (`o.n = v`, `xs[i] = v`, `xs.length = 0`, and their
 * compound forms) changes a value other names may hold (T-P0-47 reviewer
 * finding, TSL-E314).
 *
 * The emission is a rebinding of the ROOT name: `o := { o with n := v }`. A
 * `const` or a parameter cannot be rebound, so today Lean rejects the module
 * (loud). A `let` local CAN, and then the update reaches only that name:
 * `let o = {n: 1}; const p = o; o.n = 2; return p.n` is `2` in JavaScript and
 * `1` in the emitted Lean, which builds; the same for an element
 * (`const b = a; a[0] = 9; b[0]`), a closure that reads the local
 * (`const f = () => o.n; o.n = 5; f()`), a `let` initialised from a parameter,
 * and every nested place (`o.items[0] = 1` under an earlier `const e = o.items`).
 * Deciding that a given place is unaliased in general needs the escape analysis
 * of T-P3-02/T-P3-08, which is not wired. Until it is, every interior assignment
 * is refused (rebuild the value instead: `o = { ...o, n: 2 }`) except the one
 * syntactic shape {@link unaliasedFieldWrites} proves unaliased (T-P0-48), where one record is known to be
 * written ({@link writeForm}, T-P6-296). */
export interface InteriorAssignment {
  readonly stmt: Extract<TsirStmt, { k: "assign" }>
  /** The place, rendered for the message (`o.n`, `xs[…]`, `b.items[…]`). */
  readonly place: string
}

function renderPlace(place: Place, names: ReadonlyMap<string, string>): string {
  switch (place.k) {
    case "local":
      return names.get(String(place.local)) ?? localSourceName(place.local)
    case "field":
      return `${renderPlace(place.base, names)}.${place.name}`
    case "index":
      return `${renderPlace(place.base, names)}[…]`
  }
}

type AssignStmt = Extract<TsirStmt, { k: "assign" }>

/** The value a field place writes into, as the checker types a read of it there (`s` of `s.r = 4`, narrowed to one variant of
 * its union): a place has no type of its own in the IR, and a local's type is the one it is declared at. The lowering records
 * it (`placeOf`, `stmt.ts`). A place with none recorded is not known to be narrowed. */
const WRITTEN_VALUES = new WeakMap<Place, TsirExpr>()

export function recordWrittenValue(place: Place, written: TsirExpr): void {
  WRITTEN_VALUES.set(place, written)
}

/** The type of the value that `place` writes into, for the walk of the flows (`ProgramFlowContext.written`). */
export const writtenType = (place: Place): TsirType | undefined => WRITTEN_VALUES.get(place)?.type

/** A plain, writable record allocation reached WITHOUT passing through any call (T-P0-48 review F1): an object
 * literal, a spread literal (`{ ...q, n: 2 }`, `{ ...a, ...b }`), or a conditional or cast whose every arm is one.
 * `isFreshStorage` is not enough: it follows the returned operand of a call (`Object.freeze({ n: 1 })` returns
 * its operand), so it answers "fresh and unaliased", not "writable"; a frozen object's field write throws a
 * `TypeError` in a module (strict mode) while the emitted rebinding succeeds. Every `call`, `libCall` and
 * `extCall` result is therefore refused here, whatever its result relation. */
function isPlainRecordAllocation(expr: TsirExpr): boolean {
  switch (expr.k) {
    case "object":
    case "spreadUpdate":
    case "spreadMerge":
      return true
    case "cond":
      return isPlainRecordAllocation(expr.then) && isPlainRecordAllocation(expr.else)
    case "assumeCast":
      return isPlainRecordAllocation(expr.arg)
    default:
      return false
  }
}

/** A depth-1 field assignment `o.f = v` whose root no other name holds, and the type `o` is declared at. */
interface UnaliasedWrite {
  readonly stmt: AssignStmt
  readonly declared: TsirType
}

/** The interior assignments of `root` that no other name can observe (T-P0-48): a DEPTH-1 FIELD place `o.f` (plain or
 * compound) whose root `o` is
 *
 * - declared by a `let` (`mutable`) of a declared type (`ref`: a record or a union), initialised by a plain record allocation that
 *   passes through no call ({@link isPlainRecordAllocation}: an object literal, a spread literal, a conditional
 *   or cast of these; never a call result such as `Object.freeze({ n: 1 })`, whose fields are read-only);
 * - used only in the function body (or lambda body) that declares it: no lambda captures it, and no
 *   occurrence lies in another lambda or a `genBlock`;
 * - otherwise used only as the base of a field or index READ (`o.f`, `o[k]`), as the root of another
 *   such depth-1 field assignment, and as the whole operand of `return o`.
 *
 * Every other occurrence (a bare `o` bound, passed, stored, captured, compared or iterated, a whole-local
 * rebinding `o = …`, a deeper or index place rooted at `o`) can make a second name hold the value, so the
 * root is not admitted and all its interior assignments stay TSL-E314. Then no other name, element,
 * closure or callee can observe `o`, and a rebinding of `o` to the updated record IS the JavaScript
 * update; {@link writeForm} says which rebinding. An index place stays refused whatever its root: the translator has no emission for it
 * (`packages/translate/src/stmt.ts`, TSL-E500), and an array's `length` is no record field. */
function unaliasedFieldWrites(root: readonly TsirStmt[] | TsirExpr): readonly UnaliasedWrite[] {
  /** A frame is the body a local lives in: the root, a lambda body, a `genBlock` body. */
  type Frame = object
  const declared = new Map<string, { readonly frame: Frame; readonly type: TsirType }>()
  const occurrences: { readonly local: string; readonly frame: Frame }[] = []
  const candidates: { readonly stmt: AssignStmt; readonly local: string; readonly frame: Frame }[] = []
  const bad = new Set<string>()
  const localRef = (expr: TsirExpr): string | undefined =>
    expr.k === "var" && String(expr.ref).startsWith("l:") ? String(expr.ref) : undefined
  const placeRoot = (place: Place): string => (place.k === "local" ? String(place.local) : placeRoot(place.base))
  const visitStmts = (stmts: readonly TsirStmt[], frame: Frame): void => {
    for (const s of stmts) visitStmt(s, frame)
  }
  const visitParts = (parts: readonly (TsirExpr | readonly TsirStmt[])[], frame: Frame, blockFrame: () => Frame): void => {
    for (const part of parts) {
      if (Array.isArray(part)) visitStmts(part as readonly TsirStmt[], blockFrame())
      else visitExpr(part as TsirExpr, frame)
    }
  }
  const visitStmt = (s: TsirStmt, frame: Frame): void => {
    switch (s.k) {
      case "let":
        if (s.mutable && s.type.k === "ref" && s.init !== null && isPlainRecordAllocation(s.init)) declared.set(String(s.id), { frame, type: s.type })
        if (s.init !== null) visitExpr(s.init, frame)
        return
      case "assign": {
        const target = s.target
        if (target.k === "field" && target.base.k === "local") {
          candidates.push({ stmt: s, local: String(target.base.local), frame })
        } else {
          // A whole-local rebinding, a deeper or an index place: the root is not admitted.
          bad.add(placeRoot(target))
          for (const e of placeExprs(target)) visitExpr(e, frame)
        }
        visitExpr(s.value, frame)
        return
      }
      case "return": {
        const returned = s.value === null ? undefined : localRef(s.value)
        if (returned !== undefined) {
          occurrences.push({ local: returned, frame })
          return
        }
        break
      }
      case "genBlock":
        visitStmts(s.body, {})
        return
      default:
        break
    }
    // Nested statement blocks (`if`, loops, `try`, `switch`) run in the same body.
    visitParts(stmtParts(s), frame, () => frame)
  }
  const visitExpr = (e: TsirExpr, frame: Frame): void => {
    const bare = localRef(e)
    if (bare !== undefined) {
      bad.add(bare)
      return
    }
    if (e.k === "field" || e.k === "index") {
      const base = localRef(e.k === "field" ? e.obj : e.arr)
      if (base !== undefined) {
        occurrences.push({ local: base, frame })
        if (e.k === "index") visitExpr(e.index, frame)
        return
      }
    }
    if (e.k === "lambda") {
      for (const captured of e.captures) bad.add(String(captured))
      const body: Frame = {}
      if (Array.isArray(e.body)) visitStmts(e.body as readonly TsirStmt[], body)
      else visitExpr(e.body as TsirExpr, body)
      return
    }
    // Any other statement block held by an expression runs in a body of its own. None exists today (only a
    // lambda holds a block, `FIELD_SHAPES.expr`; pinned by `receiver-mutation.test.ts`), so this is the safe default.
    visitParts(exprParts(e), frame, () => ({}))
  }
  if (Array.isArray(root)) visitStmts(root as readonly TsirStmt[], {})
  else visitExpr(root as TsirExpr, {})
  for (const { local, frame } of [...occurrences, ...candidates]) {
    if (declared.get(local)?.frame !== frame) bad.add(local)
  }
  return candidates.flatMap(({ stmt, local }) => {
    const root = bad.has(local) ? undefined : declared.get(local)
    return root === undefined ? [] : [{ stmt, declared: root.type }]
  })
}

/** The interior assignments of `root` that no other name can observe ({@link unaliasedFieldWrites}): the lowering refuses every
 * other one. Whether the emission carries one of these is judged on the whole program ({@link uncarriedWriteRefusal}). */
export function admittedInteriorAssignments(root: readonly TsirStmt[] | TsirExpr): ReadonlySet<AssignStmt> {
  return new Set(unaliasedFieldWrites(root).map((write) => write.stmt))
}

/** The type declarations of the program, by id. */
type ProgramTypes = ReadonlyMap<string, TsirTypeDecl>

/** Is `name` a field of the values of `record`: one it holds or one of its constants? */
function isFieldOf(name: string, record: RecordDecl): boolean {
  return allFields(record).some((f) => f.name === name)
}

/** How the emission carries an unaliased field write (T-P6-296). The value of `o` is updated as ONE record that has the field:
 *
 * - `update`: `o` is declared at that record, and the emitted `o := { o with f := v }` is its update;
 * - the written value: `o` is declared at a union, whose Lean value is no structure, and the checker knows at the write which
 *   record it holds (a variant, the record of `string | R`). The write is the rebuild of that record, `o = { ...o, f: v }`
 *   ({@link rebuildUnionWrites});
 * - `undefined`: no such record is known. The union is not narrowed to one of its members at the write (a field they share), or
 *   the field is none of the record's (`o.toString = f` writes a member every object has). Refused. */
function writeForm({ stmt, declared }: UnaliasedWrite, decls: ProgramTypes): "update" | TsirExpr | undefined {
  if (stmt.target.k !== "field") return undefined
  const { name } = stmt.target
  const own = recordOf(declared, decls)
  if (own !== undefined) return isFieldOf(name, own) ? "update" : undefined
  const written = WRITTEN_VALUES.get(stmt.target)
  const record = recordOf(written?.type, decls)
  return record !== undefined && isFieldOf(name, record) ? written : undefined
}

/** The `TSL-E314` message (without the code's title) and span of the first unaliased write of `root` that the emission does not
 * carry ({@link writeForm}), or `undefined` when there is none. `decls` are the type declarations of the program. */
export function uncarriedWriteRefusal(root: readonly TsirStmt[] | TsirExpr, decls: ProgramTypes): { readonly message: string; readonly span: Diagnostic["span"] } | undefined {
  const [first, ...rest] = unaliasedFieldWrites(root).filter((write) => writeForm(write, decls) === undefined)
  if (first === undefined) return undefined
  const more = rest.length === 0 ? "" : ` (and ${rest.length} more in this declaration)`
  return {
    message: `\`${renderPlace(first.stmt.target, new Map())}\` is assigned in place; the emitted Lean rebuilds the record that is written, and no single record with that field is known here (a union is narrowed to one of its members first, by its tag)${more}`,
    span: first.stmt.value.span,
  }
}

/** Makes each write of `root` into the known record of a union local the rebuild of that record (T-P6-296): `s.r = 4` becomes
 * `s = { ...s, r: 4 }`, read at the variant. The two are one program only while no other name and no later reader holds the
 * object the write changes, and they are judged by different rules: the ownership passes see a write in place (a `finally`
 * block that writes what `return s` handed out, R-Escape), and no spread whose value R-Exact would judge. So this runs on the
 * final program, once every pass has judged the write, and changes the statement where it stands, as the passes that annotate
 * that program do. */
export function rebuildUnionWrites(root: readonly TsirStmt[] | TsirExpr, decls: ProgramTypes): void {
  for (const write of unaliasedFieldWrites(root)) {
    const base = writeForm(write, decls)
    const { target, value } = write.stmt
    if (base === undefined || base === "update" || target.k !== "field") continue
    const stmt = write.stmt as { target: Place; value: TsirExpr }
    stmt.target = target.base
    // The value may read the old field: the read of the local in it stays a node of its own.
    stmt.value = { k: "spreadUpdate", base: { ...base }, fields: [{ name: target.name, value }], type: base.type, span: value.span }
  }
}

/** Every assignment whose target is not a whole local, in walk order, except the
 * unaliased ones {@link admittedInteriorAssignments} admits. */
export function findInteriorAssignments(root: readonly TsirStmt[] | TsirExpr): InteriorAssignment[] {
  const found: InteriorAssignment[] = []
  const names = new Map<string, string>()
  const admitted = admittedInteriorAssignments(root)
  const stmt = (s: TsirStmt): void => {
    if (s.k === "let") names.set(String(s.id), s.name)
    if (s.k === "assign" && s.target.k !== "local" && !admitted.has(s)) found.push({ stmt: s, place: "" })
  }
  if (Array.isArray(root)) walkStmts(root as readonly TsirStmt[], { stmt })
  else walkExpr(root as TsirExpr, { stmt })
  return found.map((f) => ({ stmt: f.stmt, place: renderPlace(f.stmt.target, names) }))
}

/** The TSL-E314 refusal of the first interior assignment in `root`. */
export function refuseInteriorAssignment(root: readonly TsirStmt[] | TsirExpr): Diagnostic | undefined {
  const [first, ...rest] = findInteriorAssignments(root)
  if (first === undefined) return undefined
  const registered = CODES["TSL-E314"]
  const more = rest.length === 0 ? "" : ` (and ${rest.length} more in this declaration)`
  return {
    code: "TSL-E314",
    category: "error",
    message: `${registered.title}: \`${first.place}\` is assigned in place; the emitted Lean rebinds only the root name, so another name, an element or a closure holding the same value would keep the value from before the assignment${more}`,
    span: first.stmt.value.span,
    hint: registered.hint,
  }
}

/** Both refusals of an in-place update the value semantics cannot carry. */
export function refuseInPlaceMutation(
  root: readonly TsirStmt[] | TsirExpr,
  params: ReadonlySet<string> = new Set(),
): Diagnostic | undefined {
  return refuseReceiverMutation(root, params) ?? refuseInteriorAssignment(root)
}

// --- local builders (T-P2-31) ------------------------------------------------------

/** The rows a local builder may be updated by whose `rebinds` fact `admits`, as members by canonical owner. */
function rebindingMembers(admits: (rebinds: "update" | "take") => boolean): { readonly [owner: string]: readonly string[] } {
  const members: Record<string, string[]> = {}
  for (const { ref, facts } of catalogueRows()) if (facts.rebinds !== null && admits(facts.rebinds)) (members[ref.owner] ??= []).push(ref.member)
  return members
}

/** The receiver-mutating members a local builder may be updated by (T-P2-31), by the catalogue's canonical owner: the rows
 * with the `rebinds` fact (`LOCAL_BUILDER_MEMBERS`, which says why each member is one). The translator emits each as a
 * functional update of the local it rebinds (`packages/translate/src/builders.ts`, `REBINDINGS`, typed by the same table).
 * `splice` is admitted for the argument shapes {@link rebindableArgs} takes. */
export const REBINDABLE_MEMBERS: { readonly [owner: string]: readonly string[] } = rebindingMembers(() => true)

const isRebindable = (owner: string, member: string): boolean => Object.hasOwn(REBINDABLE_MEMBERS, owner) && REBINDABLE_MEMBERS[owner]!.includes(member)

/** Whether a rebindable call's arguments have the shape its rebinding row takes (T-P2-139). `Array#splice(start,
 * deleteCount?, ...items)` is rebound to `TsLean.Array.splice out start deleteCount items`, whose `start` and
 * `deleteCount` are `JsNum`s: both must be typed `number` or a numeric literal (a `deleteCount` that may be `undefined` is `+0` when
 * present but deletes to the end when omitted, ECMA-262 §23.1.3.31 steps 8-10, so a `number | undefined` is not
 * admitted), and `start` must be given (TypeScript requires it). Every other member takes its arguments as they are. */
function rebindableArgs(call: CallNode, owner: string, member: string): boolean {
  if (owner !== "Array" || member !== "splice") return true
  const [start, deleteCount] = call.args
  return start !== undefined && isNumber(start) && (deleteCount === undefined || isNumber(deleteCount))
}

/** A `number` or a numeric literal (`out.splice(i, 1)`): a value the Lean side carries as a `JsNum`. */
const isNumber = (expr: TsirExpr): boolean => expr.type.k === "num" || (expr.type.k === "lit" && typeof expr.type.value === "number")

type CallNode = Extract<TsirExpr, { readonly k: "extCall" | "libCall" }>

const localOf = (expr: TsirExpr | null | undefined): string | undefined =>
  expr !== null && expr !== undefined && expr.k === "var" && String(expr.ref).startsWith("l:") ? String(expr.ref) : undefined

/** A rebindable write call in statement position, and the local it writes: `out.push(x);`, `m.set(k, v);`. */
function rebindableStatement(s: TsirStmt): { readonly call: CallNode; readonly local: string } | undefined {
  if (s.k !== "expr") return undefined
  const write = writeCallOf(s.expr)
  if (write === undefined || write.indirect === true || write.target !== "receiver" || !updatesAList(write)) return undefined
  const local = localOf(write.operand)
  if (local === undefined || !isRebindable(write.ref.owner, write.ref.member) || !rebindableArgs(s.expr as CallNode, write.ref.owner, write.ref.member)) return undefined
  return { call: s.expr as CallNode, local }
}

/** The members whose RESULT a local builder may keep (T-P0-79, `rebinds: "take"`): `const x = xs.pop()` / `xs.shift()` takes the removed
 * element (or `undefined`) out of the builder; the translator emits it as the element read followed by the rebinding
 * (`packages/translate/src/builders.ts`, `TAKEN_ELEMENTS`). */
export const TAKING_MEMBERS: { readonly [owner: string]: readonly string[] } = rebindingMembers((rebinds) => rebinds === "take")

/** A rebindable taking call that initialises a `let`/`const`: `const frame = stack.pop()`, and the local it writes. */
function takingInitialiser(s: TsirStmt): { readonly call: CallNode; readonly local: string } | undefined {
  if (s.k !== "let" || s.init === null) return undefined
  const write = writeCallOf(s.init)
  if (write === undefined || write.indirect === true || write.target !== "receiver" || !updatesAList(write)) return undefined
  const local = localOf(write.operand)
  const owner = write.ref.owner
  if (local === undefined || !Object.hasOwn(TAKING_MEMBERS, owner) || !TAKING_MEMBERS[owner]!.includes(write.ref.member)) return undefined
  return { call: s.init as CallNode, local }
}

/** A call that only READS its receiver and hands out nothing that shares the receiver's own slots: a value
 * (`xs.includes(v)`, `m.has(k)`), a fresh copy (`xs.slice()`, `xs.concat(ys)`) or an element (`m.get(k)`, `xs.find(p)`).
 * A live view (`m.values()`), a call returning its operand (`valueOf`) and a call the catalogue cannot classify
 * (`opaque`) are not reads: their result may be the receiver itself. Nor is a call given a function (`xs.map(f)`,
 * `xs.forEach(f)`): the callback receives the receiver as its third argument and may keep it. */
function isReceiverRead(expr: TsirExpr): boolean {
  const call = builtinCallOf(expr)
  if (call === undefined || call.row.facts.writes !== null || call.row.facts.indirect) return false
  // A callback is handed the receiver itself (`xs.map((x, i, arr) => arr)` holds `xs` in its result): not a read.
  if ((expr as CallNode).args.some((arg) => arg.k === "lambda" || arg.type.k === "fn")) return false
  const result = call.row.facts.result.k
  return result === "fresh" || result === "value" || result === "part"
}

/** The receiver-mutating calls of `body` that need no refusal (T-P2-31, spec 007 §2/§3/§4a): the update of an OWNED,
 * NON-ESCAPING local builder, which the translator emits as a rebinding (`out := out ++ [x]`,
 * `groups := JsMap.set groups k v`). A call is admitted when it is a STATEMENT (its result is discarded) of a member of
 * {@link REBINDABLE_MEMBERS} whose receiver is a bare local `x`, an array or an optional one where the member is one
 * of `Array` ({@link updatesAList}: a tuple is no builder, T-P6-300), that is
 *
 * - declared in the function body itself, or in the block body of a lambda (T-P2-140: each lambda body is its own frame,
 *   judged exactly as the function body is; not in a `genBlock`), by a `let` or `const` whose initialiser is fresh
 *   storage the program can still extend and write (`isWritableStorage`: `[]`, `new Map()`, `[...xs]`, `xs.slice()`; not
 *   `Object.seal([1])`, T-P6-294): the function (or that call of the lambda) allocated it and owns it;
 * - never assigned, as a whole or in a place below it;
 * - used only in that body (no lambda captures it, no occurrence lies in another lambda, an enclosing frame or a
 *   `genBlock`): a builder of an outer frame that a lambda captures stays refused, since the lambda may run any number of
 *   times, or never;
 * - otherwise used only as the receiver of another such statement (not inside a `finally` block, which runs after a
 *   `return x` has handed the value out), as the receiver of a call that only reads it ({@link isReceiverRead}), as the
 *   base of a field or index read (`x.length`, `x[i]`), as a spread item of an array literal (`[...x]`, a copy), as the
 *   iterable of a `for…of` whose body does not update it, in a test of whether it is there (`x === null`, `!x`, `if (x)`,
 *   T-P6-356), and as what a `return` hands out (a move, `returnedLocal`):
 *   `return x`, or `return Object.freeze(x)`, which is admitted with it. The function's result is then restricted storage,
 *   which `writableResults` (`ownership/local.ts`) says of it.
 *
 * A `pop()`/`shift()` call that is the whole initialiser of a `let`/`const` (`const frame = stack.pop()`, T-P0-79) is a
 * candidate too: its result is the removed element, which the local takes over (the builder no longer holds it), so no
 * second name holds the builder's own slots.
 *
 * Every other occurrence (a bare `x` bound to another name, passed, stored, compared or captured; a write call whose
 * result is kept otherwise; a member outside the table) can make a second name hold the value, or is an update the emission does
 * not carry: the local is not admitted and all its calls stay `TSL-E313`. Then no other name, element, closure or
 * callee can observe `x`'s own slots, and the rebinding IS the JavaScript update. The ownership passes (spec 007 §13)
 * still run on the declaration (R-Escape, R-LiveIteration), and `desugarMapWriteBacks` has already turned the
 * get-then-push idiom into a `set` of the map. */
export function admittedLocalBuilders(body: readonly TsirStmt[], fresh: FreshResults = PROVISIONAL_FRESH_RESULTS): ReadonlySet<TsirExpr> {
  return judgeLocalBuilders(body, fresh).admitted
}

interface LocalBuilders {
  readonly admitted: ReadonlySet<TsirExpr>
  /** For each local that is no builder, the first thing that the judgement met against it, as the message says it. */
  readonly barred: ReadonlyMap<string, string>
}
const NO_BUILDERS: LocalBuilders = { admitted: new Set(), barred: new Map() }

const atLine = (at: TsirExpr): string => `at line ${at.span.line}`

/** Why a value that another name may hold is not updated: the end of each reason that says so. */
const SHARED = "a local is updated in place only while no other name can hold its value"

/** Why a local that a function inside the body uses is not updated in place. */
const fromInside = (at: TsirExpr): string => `a function inside the body uses it ${atLine(at)}: ${SHARED}`

/** Why an update that is no statement of its own, or that no local has, is not carried. */
function keptUpdate({ ref: { owner, member } }: WriteCall, call: CallNode): string {
  if (!isRebindable(owner, member)) return `the model has this update only for a new value without a name: write it where the value is made${owner === "Array" ? ` (\`[...xs].${member}(…)\`)` : ""}`
  if (!rebindableArgs(call, owner, member)) return `an argument of the update ${atLine(call)} is not always a \`number\`: give it one that is`
  return `the update ${atLine(call)} is part of a larger expression: a local is updated in place only by a statement of its own`
}

/** {@link admittedLocalBuilders}, with the reason for each local that it does not admit (T-P6-330). */
function judgeLocalBuilders(body: readonly TsirStmt[], fresh: FreshResults): LocalBuilders {
  type Frame = object
  const root: Frame = {}
  /** The frames whose builders the translator rebinds (T-P2-140): the function body and each lambda's block body. A
   * `genBlock` body is a frame too, but no rebinding is emitted in it. */
  const owned = new Set<Frame>([root])
  const declared = new Map<string, Frame>()
  const occurrences: { readonly local: string; readonly frame: Frame; readonly at: TsirExpr }[] = []
  const candidates: { readonly call: TsirExpr; readonly local: string; readonly frame: Frame }[] = []
  const iterated: { readonly local: string; readonly body: readonly TsirStmt[] }[] = []
  const bad = new Map<string, string>()
  const bar = (local: string, why: string): void => {
    if (!bad.has(local)) bad.set(local, why)
  }
  /** The reason of an inner function goes before what its use of the local is: written another way there, it is refused again. */
  const barUse = (local: string, frame: Frame, at: TsirExpr, why: string): void => {
    bar(local, declared.has(local) && declared.get(local) !== frame ? fromInside(at) : why)
  }
  const placeRoot = (place: Place): string => (place.k === "local" ? String(place.local) : placeRoot(place.base))
  const visitStmts = (stmts: readonly TsirStmt[], frame: Frame, inFinally: boolean): void => {
    for (const s of stmts) visitStmt(s, frame, inFinally)
  }
  const visitStmt = (s: TsirStmt, frame: Frame, inFinally: boolean): void => {
    const rebind = rebindableStatement(s) ?? takingInitialiser(s)
    if (rebind !== undefined) {
      if (inFinally) barUse(rebind.local, frame, rebind.call, `it is updated in a \`finally\` block ${atLine(rebind.call)}, after a \`return\` may have handed it out`)
      candidates.push({ call: rebind.call, local: rebind.local, frame })
      for (const arg of rebind.call.args) visitExpr(arg, frame)
      return
    }
    switch (s.k) {
      case "let":
        // T-P6-75: the result of a user call whose callee returns only fresh, unshared, writable values counts here too.
        if (s.init !== null && isWritableStorage(s.init, fresh)) declared.set(String(s.id), frame)
        if (s.init !== null) visitExpr(s.init, frame)
        return
      case "assign":
        bar(placeRoot(s.target), s.target.k === "local" ? `it is assigned again ${atLine(s.value)}` : `a place in it is assigned ${atLine(s.value)}`)
        for (const e of placeExprs(s.target)) visitExpr(e, frame)
        visitExpr(s.value, frame)
        return
      case "return": {
        const returned = s.value === null ? undefined : returnedLocal(s.value)
        if (returned !== undefined) {
          const local = String(returned.local)
          occurrences.push({ local, frame, at: s.value! })
          for (const call of returned.restricting) candidates.push({ call, local, frame })
          return
        }
        break
      }
      case "forOf": {
        const over = localOf(s.iterable)
        if (over !== undefined) {
          occurrences.push({ local: over, frame, at: s.iterable })
          iterated.push({ local: over, body: s.body })
          visitStmts(s.body, frame, inFinally)
          return
        }
        break
      }
      case "try":
        visitStmts(s.body, frame, inFinally)
        if (s.handler !== null) visitStmts(s.handler, frame, inFinally)
        if (s.finalizer !== null) visitStmts(s.finalizer, frame, true)
        return
      case "genBlock":
        visitStmts(s.body, {}, inFinally)
        return
      case "if":
        visitTest(s.cond, frame)
        for (const branch of [s.then, s.else]) visitStmts(branch, frame, inFinally)
        return
      default:
        break
    }
    for (const part of stmtParts(s)) {
      if (Array.isArray(part)) visitStmts(part as readonly TsirStmt[], frame, inFinally)
      else visitExpr(part as TsirExpr, frame)
    }
  }
  /** The tests of `test`: a local that is only asked for its presence (`if (x)`, `x === null`, `!x`) gets no second name. */
  const visitTest = (test: TsirExpr, frame: Frame): void => {
    const asked = localOf(test)
    if (asked !== undefined) occurrences.push({ local: asked, frame, at: test })
    else if (test.k === "not") visitTest(test.arg, frame)
    else visitExpr(test, frame)
  }
  const visitExpr = (e: TsirExpr, frame: Frame): void => {
    if (e.k === "not") return visitTest(e.arg, frame)
    if (e.k === "eq") {
      const compared = isNil(e.r) ? localOf(e.l) : isNil(e.l) ? localOf(e.r) : undefined
      if (compared !== undefined) {
        occurrences.push({ local: compared, frame, at: e })
        return
      }
    }
    if (e.k === "cond") {
      visitTest(e.test, frame)
      for (const branch of [e.then, e.else]) visitExpr(branch, frame)
      return
    }
    const bare = localOf(e)
    if (bare !== undefined) {
      barUse(bare, frame, e, `it is used as a whole ${atLine(e)}: a local is updated in place only while the function reads parts of it and no other name can hold its value`)
      return
    }
    if (e.k === "field" || e.k === "index") {
      const base = localOf(e.k === "field" ? e.obj : e.arr)
      if (base !== undefined) {
        occurrences.push({ local: base, frame, at: e })
        if (e.k === "index") visitExpr(e.index, frame)
        return
      }
    }
    if (e.k === "libCall" || e.k === "extCall") {
      const receiver = localOf(e.receiver)
      if (receiver !== undefined) {
        if (isReceiverRead(e)) occurrences.push({ local: receiver, frame, at: e })
        else barUse(receiver, frame, e, writeCallOf(e) === undefined ? `a call on it ${atLine(e)} may keep it or change it: ${SHARED}` : keptUpdate(writeCallOf(e)!, e))
        for (const arg of e.args) visitExpr(arg, frame)
        return
      }
    }
    if (e.k === "array") {
      for (const item of e.items) {
        const copied = item.k === "spread" ? localOf(item.value) : undefined
        if (copied !== undefined) occurrences.push({ local: copied, frame, at: item.value })
        else visitExpr(item.value, frame)
      }
      return
    }
    if (e.k === "lambda") {
      // A lambda body is its own frame: every occurrence of a capture in it (a bare use, a read, an update) is outside
      // the local's frame, which rejects the local below. A builder the block body itself declares is that frame's own
      // (T-P2-140): each call of the lambda allocates it afresh, so the lambda running any number of times is harmless.
      const body: Frame = {}
      if (Array.isArray(e.body)) {
        owned.add(body)
        visitStmts(e.body as readonly TsirStmt[], body, false)
      } else visitExpr(e.body as TsirExpr, body)
      return
    }
    for (const part of exprParts(e)) {
      if (Array.isArray(part)) visitStmts(part as readonly TsirStmt[], {}, false)
      else visitExpr(part as TsirExpr, frame)
    }
  }
  visitStmts(body, root, false)
  for (const { local, frame, at } of [...occurrences, ...candidates.map((c) => ({ ...c, at: c.call }))]) {
    // A value that the function did not make cannot be updated wherever it is used, so that reason goes before the others.
    if (!declared.has(local)) bad.set(local, `it does not start as a new value that the function made: ${SHARED}`)
    else if (declared.get(local) !== frame) bar(local, fromInside(at))
  }
  // A `for…of` over the builder whose body updates it: JavaScript's iteration is live, the emitted one a snapshot.
  for (const { local, body: loop } of iterated) {
    const update = candidates.find((c) => c.local === local && containsNode(loop, c.call))
    if (update !== undefined) bar(local, `the update ${atLine(update.call)} is within a loop over the same value`)
  }
  const inOwnedFrame = (local: string): boolean => {
    const frame = declared.get(local)
    return frame !== undefined && owned.has(frame)
  }
  return { admitted: new Set(candidates.filter((c) => inOwnedFrame(c.local) && !bad.has(c.local)).map((c) => c.call)), barred: bad }
}

/** Whether `node` occurs in the statements `stmts` (lambda bodies included). */
function containsNode(stmts: readonly TsirStmt[], node: TsirExpr): boolean {
  let found = false
  walkStmts(stmts, { expr: (e) => {
    if (e === node) found = true
  } })
  return found
}

// --- the get-then-push idiom (T-P2-31) ------------------------------------------------

const isUndefinedValue = (expr: TsirExpr): boolean => {
  const ref = expr.k === "libConst" ? builtinRef(String(expr.model)) : undefined
  return ref !== undefined && ref.owner === "undefined" && ref.member === "value" && ref.placement === "value"
}

/** `null` or `undefined`, written as a value. */
const isNil = (expr: TsirExpr): boolean => isUndefinedValue(expr) || (expr.k === "lit" && expr.value === null)

/** Whether every value of `type` is a primitive, which `Map` compares by value: the key read twice is the same key. The
 * values of an enum declaration are strings. */
const isPrimitiveKey = (type: TsirType, decls: DeclTable): boolean => isPrimitiveType(type) || resolveDecl(type, decls)?.k === "enum"

/** The `Map#get` initialiser of a write-back local: `const e = m.get(k)` over a local map `m` and a key `k` that is a
 * local or a parameter of a primitive type or of a string enum (a union of string literals is one, T-P6-195). */
function mapGetOf(s: TsirStmt, decls: DeclTable): { readonly e: string; readonly map: string; readonly key: string; readonly call: CallNode } | undefined {
  if (s.k !== "let" || s.mutable || s.init === null) return undefined
  const call = builtinCallOf(s.init)
  if (call === undefined || call.ref.owner !== "Map" || call.ref.member !== "get" || call.ref.placement !== "instance") return undefined
  const init = s.init as CallNode
  const map = localOf(init.receiver)
  const keyExpr = init.args[0]
  const key = localOf(keyExpr)
  if (map === undefined || key === undefined || init.args.length !== 1 || !isPrimitiveKey(keyExpr!.type, decls)) return undefined
  return { e: String(s.id), map, key, call: init }
}

/** The write-back statements of `e`, an array that is there: `e.push(…)`/`e.unshift(…)` as statements. An entry that may
 * be absent (`e?.push(v)`, T-P6-300) has none: the call does nothing on it, and `m.set(k, [...e, v])` would add one. */
function writeBackOf(s: TsirStmt, e: string): CallNode | undefined {
  if (s.k !== "expr") return undefined
  const write = writeCallOf(s.expr)
  if (write === undefined || write.indirect === true || write.target !== "receiver" || !updatesAList(write) || localOf(write.operand) !== e || write.operand?.type.k === "option") return undefined
  return write.ref.owner === "Array" && (write.ref.member === "push" || write.ref.member === "unshift") ? (s.expr as CallNode) : undefined
}

/** The get-then-push idiom over a local map builder (T-P2-31), rewritten as an update of the MAP:
 *
 * ```ts
 * const e = groups.get(h); if (e === undefined) groups.set(h, [r]); else e.push(r)
 * // becomes
 * const e = groups.get(h); if (e === undefined) groups.set(h, [r]); else groups.set(h, [...e, r])
 * ```
 *
 * `e.push(r)` writes the array STORED in the map: the update must reach the map, which a rebinding of `e` alone would
 * not do. The rewrite is the same program, observably, exactly when no other name can hold that array and the entry at
 * `h` is still that array when the push runs; it is applied only then, for each local `e`:
 *
 * - `e` is `const e = m.get(k)`, `m` a local initialised by `new Map()` (empty: every value it holds was `set` by the
 *   function) and `k` a local or parameter of a primitive type or of a string enum that is never assigned (the key the
 *   push writes back to is the key the get read);
 * - every value `set` into `m` is fresh storage a push can extend (`isWritableStorage`), `m` is written only by `set`, `delete` and `clear`, and at least one
 *   `set` of `m` is in the source (the rewrite adds `set` calls: their external is registered by a source call node);
 * - `m`'s values are read only by such initialisers, and each initialiser's local is itself used only as below (tested
 *   against `undefined`, written back at least once): every `m.get` of the body is one, and `m` is otherwise only the receiver of a
 *   call that hands out no value of it and takes no callback (`m.has`, `m.size`, its writes), or the whole operand of
 *   `return m`. An iteration of `m` (`for (const entry of m)`, `[...m]`, `m.forEach(f)`,
 *   `m.values()`), a `get` kept in another local (`const saved = m.get(k)`, returned or read later), or any other
 *   occurrence of `m` rejects the map: each can give a stored array a second holder, which sees JavaScript's in-place
 *   push but not the rewrite's new array;
 * - `e` is used only in tests against `undefined` and as the receiver of `e.push(…)` / `e.unshift(…)` statements where
 *   its type says it is there ({@link writeBackOf}), all in the function body, never in a lambda;
 * - after `e`'s declaration, on every path, at most one push of `e` runs and no statement that can write `m` (directly
 *   or through another such local) precedes it: the rebuilt entry starts from `e`, the value the get read. A second
 *   push, a push after a write of `m`, or a push in a loop, `switch` or `try` (which may run it twice, or after such a
 *   write) rejects the local; a branch of an `if` runs alone.
 *
 * The array that replaces the entry is `[...e, r]` (`[r, ...e]` for `unshift`), set under the same key: the entry keeps
 * its position (Map insertion order). Any local the conditions reject is left as it is, and its push stays `TSL-E313`.
 * Statements in lambda bodies are not rewritten. Pure: returns new statements, the input is not changed. `decls` are
 * the type declarations of the program, which say what a key type that is a reference names. */
export function desugarMapWriteBacks(body: readonly TsirStmt[], decls: DeclTable, build: MapSetBuilder): readonly TsirStmt[] {
  // The facts the conditions read, over the whole body.
  const maps = new Set<string>()
  const assigned = new Set<string>()
  const gets = new Map<string, ReturnType<typeof mapGetOf>>()
  walkStmts(body, {
    stmt: (s) => {
      if (s.k === "let" && s.init !== null && s.init.k === "libCall" && s.init.form === "Map.new" && s.init.args.length === 0) maps.add(String(s.id))
      if (s.k === "assign") {
        let place = s.target
        while (place.k !== "local") place = place.base
        assigned.add(String(place.local))
      }
      const get = mapGetOf(s, decls)
      if (get !== undefined) gets.set(get.e, get)
    },
  })
  const okMap = new Map<string, boolean>()
  /** A source `set` call of each map: the rewrite calls the same external. */
  const setCalls = new Map<string, Extract<TsirExpr, { readonly k: "extCall" }>>()
  const mapOk = (map: string): boolean => {
    const cached = okMap.get(map)
    if (cached !== undefined) return cached
    let ok = maps.has(map) && !assigned.has(map)
    // Only the `get`s whose local holds the entry for undefined tests and write-backs (`usesOk`): a `get` kept anywhere
    // else is a second holder of the stored array.
    const initialisers = new Set([...gets.values()].filter((g) => g!.map === map && usesOk(g!.e)).map((g) => g!.call as TsirExpr))
    let sets = 0
    /** The occurrences of `m` that hand out no stored value: the receivers of its classified calls, `m.size` and `return m`. */
    const allowed = new Set<TsirExpr>()
    walkStmts(body, {
      stmt: (s) => {
        if (s.k === "return" && s.value !== null && localOf(s.value) === map) allowed.add(s.value)
      },
      expr: (e) => {
        // `m.size` is a field read in the IR, not a call: a number, never a stored array.
        if (e.k === "field" && e.name === "size" && localOf(e.obj) === map) allowed.add(e.obj)
        if (!ok || (e.k !== "libCall" && e.k !== "extCall") || localOf(e.receiver) !== map) return
        allowed.add(e.receiver as TsirExpr)
        const call = builtinCallOf(e)
        if (call === undefined) {
          ok = false
          return
        }
        const member = `${call.ref.owner}#${call.ref.member}`
        if (call.row.facts.writes !== null) {
          if (member === "Map#set") {
            ok = e.k === "extCall" && isWritableStorage(e.args[1]!)
            if (e.k === "extCall") setCalls.set(map, e)
            sets += 1
          } else if (member !== "Map#delete" && member !== "Map#clear") ok = false
        } else if (member === "Map#get") ok = initialisers.has(e)
        // A callback is handed the stored values (`m.forEach((v) => …)`): it may keep one.
        else if (call.row.facts.result.k !== "value" || e.args.some((arg) => arg.k === "lambda" || arg.type.k === "fn")) ok = false
      },
    })
    // Any other occurrence of `m` (iterated, spread, passed, bound to another name) can hand out a stored array.
    if (ok) walkStmts(body, { expr: (e) => {
      if (localOf(e) === map && !allowed.has(e)) ok = false
    } })
    // The rewrite emits a `Map#set` external call: the source has one on this map, whose call node registers the
    // external (`collectExternals` reads the rewritten body and requires a source call node for every id it emits).
    if (sets === 0) ok = false
    okMap.set(map, ok)
    return ok
  }
  /** Every statement that may write `map`: a write call on it, or a write-back of another local of the same map. */
  const writesMap = (node: TsirStmt | TsirExpr, map: string, self: string): boolean => {
    let found = false
    const visitor = {
      expr: (e: TsirExpr) => {
        const write = writeCallOf(e)
        if (write === undefined) return
        const target = localOf(write.operand)
        if (target === map) found = true
        else if (target !== undefined && target !== self && gets.get(target)?.map === map) found = true
      },
    }
    if (isStmt(node)) walkStmts([node as TsirStmt], visitor)
    else walkExpr(node as TsirExpr, visitor)
    return found
  }
  const holdsWriteBack = (s: TsirStmt, e: string): boolean => {
    let found = false
    walkStmts([s], { stmt: (inner) => {
      if (writeBackOf(inner, e) !== undefined) found = true
    } })
    return found
  }
  /** The statements after `e`'s declaration in its block, from the state `at`: on every path, at most one write-back
   * runs, and no write of the map precedes it. `undefined` when some path breaks that. The write-back rebuilds the
   * entry from `e`, which still holds the value the get read: a second write-back, or one after a write of the map
   * (which may have replaced or removed the entry), would lose an update JavaScript keeps. */
  type Region = { readonly written: boolean; readonly pushed: boolean }
  const region = (stmts: readonly TsirStmt[], e: string, map: string, at: Region): Region | undefined => {
    let { written, pushed } = at
    for (const s of stmts) {
      if (!holdsWriteBack(s, e)) {
        if (writesMap(s, map, e)) written = true
        continue
      }
      if (written || pushed) return undefined
      const call = writeBackOf(s, e)
      if (call !== undefined) {
        if (call.args.some((arg) => writesMap(arg, map, e))) return undefined
        pushed = true
        continue
      }
      if (s.k === "if" && !writesMap(s.cond, map, e)) {
        const then = region(s.then, e, map, { written, pushed })
        const otherwise = region(s.else, e, map, { written, pushed })
        if (then === undefined || otherwise === undefined) return undefined
        written = then.written || otherwise.written
        pushed = then.pushed || otherwise.pushed
        continue
      }
      // A loop, a `switch`, a `try`: a write-back in it may run twice, or after a write of the map in it.
      return undefined
    }
    return { written, pushed }
  }
  /** `e`'s uses: undefined tests, write-back statements; anything else rejects it. Lambdas are another frame. */
  const usesOkCache = new Map<string, boolean>()
  const usesOk = (e: string): boolean => {
    const cached = usesOkCache.get(e)
    if (cached !== undefined) return cached
    let ok = true
    const pushes = new Set<TsirExpr>()
    const tests = new Set<TsirExpr>()
    // A lambda that names `e` captures it, which rejects it: a write-back in a lambda is never admitted.
    const visit = (stmts: readonly TsirStmt[]): void => {
      walkStmts(stmts, {
        stmt: (s) => {
          const call = writeBackOf(s, e)
          if (call !== undefined) pushes.add(call.receiver as TsirExpr)
        },
        expr: (x) => {
          if (x.k === "eq" && ((localOf(x.l) === e && isUndefinedValue(x.r)) || (localOf(x.r) === e && isUndefinedValue(x.l)))) tests.add(localOf(x.l) === e ? x.l : x.r)
          if (x.k === "lambda" && x.captures.some((c) => String(c) === e)) ok = false
        },
      })
    }
    visit(body)
    walkStmts(body, { expr: (x) => {
      if (localOf(x) === e && !pushes.has(x) && !tests.has(x)) ok = false
    } })
    const result = ok && pushes.size > 0
    usesOkCache.set(e, result)
    return result
  }
  const rewrite = new Map<TsirExpr, TsirExpr>()
  const plan = (stmts: readonly TsirStmt[]): void => {
    stmts.forEach((s, i) => {
      const get = mapGetOf(s, decls)
      if (get !== undefined && mapOk(get.map) && !assigned.has(get.key) && usesOk(get.e) && region(stmts.slice(i + 1), get.e, get.map, { written: false, pushed: false }) !== undefined) {
        walkStmts(stmts.slice(i + 1), { stmt: (inner) => {
          const call = writeBackOf(inner, get.e)
          if (call !== undefined) rewrite.set(call, mapSetOf(get.call, call, setCalls.get(get.map)!, build))
        } })
      }
      for (const part of stmtParts(s)) if (Array.isArray(part)) plan(part as readonly TsirStmt[])
    })
  }
  plan(body)
  if (rewrite.size === 0) return body
  const mapStmts = (stmts: readonly TsirStmt[]): TsirStmt[] => stmts.map(mapStmt)
  const mapStmt = (s: TsirStmt): TsirStmt => {
    switch (s.k) {
      case "expr": {
        const replaced = rewrite.get(s.expr)
        return replaced === undefined ? s : { ...s, expr: replaced }
      }
      case "if":
        return { ...s, then: mapStmts(s.then), else: mapStmts(s.else) }
      case "switch":
        return { ...s, cases: s.cases.map((c) => ({ ...c, body: mapStmts(c.body) })), default: s.default === null ? null : mapStmts(s.default) }
      case "forOf":
        return { ...s, body: mapStmts(s.body) }
      case "loop":
        return { ...s, init: mapStmts(s.init), update: mapStmts(s.update), body: mapStmts(s.body) }
      case "try":
        return { ...s, body: mapStmts(s.body), handler: s.handler === null ? null : mapStmts(s.handler), finalizer: s.finalizer === null ? null : mapStmts(s.finalizer) }
      case "genBlock":
        return { ...s, body: mapStmts(s.body) }
      default:
        return s
    }
  }
  return mapStmts(body)
}

const STMT_KINDS: ReadonlySet<string> = new Set(["let", "assign", "expr", "if", "switch", "forOf", "loop", "break", "continue", "return", "throw", "try", "genBlock"])
const isStmt = (node: TsirStmt | TsirExpr): boolean => STMT_KINDS.has(node.k)

/** Builds the synthesized `Map#set` call node of a write-back: `lowerOpaqueCall` (`call-flows.ts`, the only constructor of
 * opaque call nodes, T-FLOW-08) with a `synthesized` site. The caller gives it its node fields and the span to carry. */
export type MapSetBuilder = (fields: Omit<Extract<TsirExpr, { k: "extCall" }>, "k" | "span">, span: TsirExpr["span"]) => TsirExpr

/** `m.set(k, [...e, …args])` (`[…args, ...e]` for `unshift`) for the write-back `e.push(…args)` of `const e = m.get(k)`,
 * located at the push: the external of a source `set` call of the same map (`set`), whose node registers it. */
function mapSetOf(get: CallNode, push: CallNode, set: Extract<TsirExpr, { readonly k: "extCall" }>, build: MapSetBuilder): TsirExpr {
  const clone = <T>(value: T): T => structuredClone(value)
  const receiver = push.receiver as TsirExpr
  const spread = { k: "spread" as const, value: clone(receiver) }
  const items = push.args.map((arg) => ({ k: "item" as const, value: arg }))
  const unshift = builtinCallOf(push)?.ref.member === "unshift"
  const array = { k: "array", items: unshift ? [...items, spread] : [spread, ...items], type: clone(receiver.type), span: push.span } as unknown as TsirExpr
  const map = get.receiver as TsirExpr
  return build({ ext: set.ext, receiver: clone(map), args: [clone(get.args[0]!), array], type: clone(set.type) }, push.span)
}
