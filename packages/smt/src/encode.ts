import { createHash } from "node:crypto"
import type { TsirModule, TsirStmt, TsirExpr, TsirType } from "@ts-lean/tsir"
/** The SMT-LIB encoding of one TSIR function, bounded to depth `N`.
 *
 * Encoding rules (spec 010):
 * - JsNum is an algebraic datatype: jsInt(payload: Int), jsFrac(fnum, fden),
 *   jsNaN, jsPosInf, jsNegInf. Numeric operators are total define-fun
 *   wrappers with NaN propagation for non-jsInt operands (spec 006 §3–§5).
 * - Strings are `Seq (_ BitVec 16)` — UTF-16 code units — never Z3's native
 *   code-point string theory. A string literal is a str.++ chain of
 *   `seq.unit ((_ int2bv 16) code)` per character.
 * - Records become algebraic datatypes with one constructor; arrays become
 *   sequences of the element sort with `(seq.len s) <= N`.
 * - `for`/`for…of` loops unroll to N iterations; the loop condition still
 *   holding after the last unrolled iteration asserts the `bound-exceeded`
 *   flag, and any unsupported statement form asserts it too — a BOUNDED
 *   result with the flag set is an honest under-approximation. */
export interface EncodeResult {
  /** The complete SMT-LIB 2 script. */
  readonly script: string
  /** The function's parameter names, in order. */
  readonly params: readonly string[]
  /** The statement/expression forms the encoder met but does not support.
   * Non-empty means the script under-approximates the function (the
   * bound-exceeded flag is forced true). */
  readonly unsupported: readonly string[]
}
const JS_NUM = "JsNum"
const JS_NUM_DECL = `(declare-datatypes ((${JS_NUM} 0)) ((
  (jsInt (payload Int))
  (jsFrac (fnum Int) (fden Int))
  jsNaN
  jsPosInf
  jsNegInf
)))`
interface NumOpDecl {
  readonly op: string
  readonly smt: string
  readonly returnsNumber: boolean
}
const NUM_OPS: readonly NumOpDecl[] = [
  { op: "add", smt: "(+ (payload a) (payload b))", returnsNumber: true },
  { op: "sub", smt: "(- (payload a) (payload b))", returnsNumber: true },
  { op: "mul", smt: "(* (payload a) (payload b))", returnsNumber: true },
  { op: "lt", smt: "(< (payload a) (payload b))", returnsNumber: false },
  { op: "le", smt: "(<= (payload a) (payload b))", returnsNumber: false },
  { op: "gt", smt: "(> (payload a) (payload b))", returnsNumber: false },
  { op: "ge", smt: "(>= (payload a) (payload b))", returnsNumber: false },
  { op: "eq", smt: "(= (payload a) (payload b))", returnsNumber: false },
  { op: "ne", smt: "(not (= (payload a) (payload b)))", returnsNumber: false },
]
function numOpDecls(): string {
  return NUM_OPS.map(({ op, smt, returnsNumber }) => {
    const name = `num${op.charAt(0).toUpperCase()}${op.slice(1)}`
    const sort = returnsNumber ? JS_NUM : "Bool"
    const body =
      returnsNumber
        ? `(ite (and (is-jsInt a) (is-jsInt b)) (jsInt ${smt}) jsNaN)`
        : `(ite (and (is-jsInt a) (is-jsInt b)) ${smt} false)`
    return `(define-fun ${name} ((a ${JS_NUM}) (b ${JS_NUM})) ${sort} ${body})`
  }).join("\n")
}
interface RecordDecl {
  readonly name: string
  readonly constructorText: string
  readonly fieldNames: readonly string[]
}
export function sortFor(type: TsirType, records: ReadonlyMap<string, RecordDecl>): string {
  switch (type.k) {
    case "num":
      return JS_NUM
    case "str":
      return "(Seq (_ BitVec 16))"
    case "bool":
      return "Bool"
    case "array":
      return `(Seq ${sortFor(type.elem, records)})`
    case "ref": {
      const record = records.get(type.decl)
      return record?.name ?? JS_NUM
    }
    default:
      return JS_NUM
  }
}
export function recordDeclsOf(tsir: TsirModule): ReadonlyMap<string, RecordDecl> {
  const map = new Map<string, RecordDecl>()
  for (const decl of tsir.types) {
    if (decl.k !== "record") continue
    const fields = decl.fields
      .map((field) => `(${field.name} ${sortFor(field.type, map)})`)
      .join(" ")
    map.set(decl.id, {
      name: decl.name,
      constructorText: `(${decl.name} ${fields})`,
      fieldNames: decl.fields.map((field) => field.name),
    })
  }
  return map
}
function recordDeclsText(records: ReadonlyMap<string, RecordDecl>): string {
  const lines: string[] = []
  for (const [, decl] of records) {
    // decl.constructorText is `(Entry (field sort) ...)`; wrap it in the
    // SMT-LIB datatype declaration syntax: ((Entry 0)) (((mkEntry ...))).
    const inner = decl.constructorText.replace(/^\(/, "(mk").replace(/^\(mk/, "(mk")
    lines.push(`(declare-datatypes ((${decl.name} 0)) ((${inner})))`)
  }
  return lines.join("\n")
}
interface FieldWrite {
  readonly kind: "field"
  readonly name: string
}
interface IndexWrite {
  readonly kind: "index"
  readonly index: TsirExpr
}
type PlaceStep = FieldWrite | IndexWrite
interface PlacePath {
  readonly root: string
  readonly steps: readonly PlaceStep[]
}
/** Decompose an assignment target place into its root local and the access
 * steps (field reads / index reads) that reach the written slot. */
function placePathOf(place: Extract<TsirStmt, { k: "assign" }>["target"]): PlacePath | undefined {
  const steps: PlaceStep[] = []
  let cursor: unknown = place
  let root: string | undefined
  for (;;) {
    const view = cursor as {
      k?: string
      local?: string
      obj?: unknown
      base?: unknown
      index?: TsirExpr
      name?: string
    }
    if (view.k === "local") {
      root = view.local
      break
    }
    if (view.k === "field") {
      steps.unshift({ kind: "field", name: view.name ?? "" })
      cursor = view.obj
      continue
    }
    if (view.k === "index") {
      steps.unshift({ kind: "index", index: view.index ?? (0 as never) })
      cursor = view.base
      continue
    }
    return undefined
  }
  return { root: root ?? "", steps }
}
function lowerPlace(place: Extract<TsirStmt, { k: "assign" }>["target"], unsupported: string[]): string {
  const path = placePathOf(place)
  if (path === undefined) {
    unsupported.push("assign through an unsupported place")
    return "jsNaN"
  }
  return lowerPlaceFromRoot(path.root, path.steps, unsupported)
}
function lowerPlaceFromRoot(root: string, steps: readonly PlaceStep[], unsupported: string[]): string {
  let term = root
  for (const step of steps) {
    if (step.kind === "field") term = `(${term}_${step.name})`
    else term = `(seq.nth ${term} ${lowerExpr(step.index, unsupported)})`
  }
  return term
}
/** Encode one TSIR function bounded to depth N as an SMT-LIB 2 script. */
export interface EncodeResult {
  readonly script: string
  readonly params: readonly string[]
  readonly unsupported: readonly string[]
}
export function encodeFunction(
  tsir: TsirModule,
  fnName: string,
  depth: number,
): EncodeResult {
  const fn = tsir.functions.find((f) => f.name === fnName)
  if (fn === undefined) throw new Error(`encode: function ${fnName} not found`)
  const records = recordDeclsOf(tsir)
  const enc = new Encoder(records, depth)
  for (const param of fn.params) {
    enc.declareInput(param.id, sortFor(param.type, records))
  }
  enc.declareInput("result", sortFor(fn.result, records))
  enc.declareInput("bound-exceeded", "Bool")
  enc.assertions.push("(assert (not bound-exceeded))")
  enc.lowerStatements(fn.body)
  if (enc.unsupported.length > 0) {
    enc.assertions.push("(assert bound-exceeded)")
  }
  const bounds: string[] = []
  for (const param of fn.params) {
    const sort = sortFor(param.type, records)
    if (sort.startsWith("(Seq ")) {
      bounds.push(`(assert (<= (seq.len ${smtName(param.id)}) ${depth}))`)
    }
  }
  const script = [JS_NUM_DECL, numOpDecls(), recordDeclsText(records), ...enc.declarations, ...bounds, ...enc.assertions].join("\n")
  return { script, params: fn.params.map((p) => p.name), unsupported: enc.unsupported }
}
class Encoder {
  readonly declarations: string[] = []
  readonly assertions: string[] = []
  readonly unsupported: string[] = []
  readonly assigned = new Set<string>()
  readonly records: ReadonlyMap<string, RecordDecl>
  readonly depth: number
  state: Map<string, string> = new Map()
  private counter = 0
  constructor(records: ReadonlyMap<string, RecordDecl>, depth: number) {
    this.records = records
    this.depth = depth
  }
  fork(): Encoder {
    const inner = new Encoder(this.records, this.depth)
    inner.state = new Map(this.state)
    return inner
  }
  fresh(name: string): string {
    this.counter += 1
    return `${smtName(name)}_${this.counter}`
  }
  declareInput(name: string, sort: string): void {
    const smt = smtName(name)
    this.declarations.push(`(declare-const ${smt} ${sort})`)
    this.state.set(name, smt)
  }
  assignLocal(name: string, term: string, sort: string): void {
    const fresh = this.fresh(smtName(name))
    this.declarations.push(`(declare-const ${fresh} ${sort})`)
    this.assertions.push(`(assert (= ${fresh} ${term}))`)
    this.state.set(name, fresh)
    this.assigned.add(name)
  }
  lowerStatements(statements: readonly TsirStmt[]): void {
    for (const statement of statements) this.lowerStatement(statement)
  }
  lowerAssign(target: Extract<TsirStmt, { k: "assign" }>["target"], value: string): void {
    const path = placePathOf(target)
    if (path === undefined) {
      this.reportUnsupported("assign through an unsupported place")
      return
    }
    // v0: one index level into the root sequence plus one field write (the
    const indexStep = path.steps.find((step): step is IndexWrite => step.kind === "index")
    const fieldSteps = path.steps.filter((step): step is FieldWrite => step.kind === "field")
    if (indexStep === undefined || fieldSteps.length !== 1 || path.steps[path.steps.length - 1]?.kind !== "field") {
      this.reportUnsupported("assign through a place deeper than the supported shape")
      return
    }
    const arrayTerm = path.root
    const indexTerm = lowerExpr(indexStep.index, this.unsupported)
    const fieldName = fieldSteps[0]!.name
    const oldElement = `(seq.nth ${arrayTerm} ${indexTerm})`
    const record = [...this.records.values()].find((decl) => decl.fieldNames.includes(fieldName))
    if (record === undefined) {
      this.reportUnsupported(`field write on an unknown record shape (${fieldName})`)
      return
    }
    const newElement = record.fieldNames
      .map((name) => (name === fieldName ? `(${name} ${value})` : `(${name} (${name} ${oldElement}))`))
      .join(" ")
    const updatedSeq = `(seq.update ${arrayTerm} ${indexTerm} (mk${record.name} ${newElement}))`
    this.assignLocal(arrayTerm, updatedSeq, `(Seq ${record.name})`)
  }
  lowerStatement(statement: TsirStmt): void {
    switch (statement.k) {
      case "let": {
        const term = lowerExpr(statement.init ?? ({ k: "lit", value: null } as TsirExpr), this.unsupported, this.state)
        const sort = sortFor(statement.type, this.records)
        this.assignLocal(statement.name, term, sort)
        break
      }
      case "assign": {
        const value = lowerExpr(statement.value, this.unsupported, this.state)
        this.lowerAssign(statement.target, value)
        break
      }
      case "expr":
        lowerExpr(statement.expr, this.unsupported, this.state)
        break
      case "return":
        this.assertions.push(`(assert (= result ${lowerExpr(statement.value ?? ({ k: "lit", value: null } as TsirExpr), this.unsupported, this.state)}))`)
        break
      case "if": {
        const cond = lowerExpr(statement.cond, this.unsupported, this.state)
        const thenFork = this.fork()
        thenFork.lowerStatements(statement.then)
        const elseFork = this.fork()
        elseFork.lowerStatements(statement.else)
        this.absorbDeclarations(thenFork)
        this.absorbDeclarations(elseFork)
        this.absorbImplications(cond, thenFork.assertions, elseFork.assertions)
        this.mergeStates(cond, thenFork.state, elseFork.state)
        break
      }
      case "loop":
        this.lowerLoop(statement)
        break
      case "forOf":
        this.lowerForOf(statement)
        break
      case "throw":
        this.reportUnsupported("throw statement")
        break
      case "try":
        this.reportUnsupported("try statement")
        break
      case "genBlock":
        this.reportUnsupported("genBlock statement")
        break
      case "switch":
        this.reportUnsupported("switch statement")
        break
      case "break":
        this.reportUnsupported("break statement")
        break
      case "continue":
        this.reportUnsupported("continue statement")
        break
      default:
        this.reportUnsupported("unknown statement form")
    }
  }
  private reportUnsupported(detail: string): void {
    this.unsupported.push(detail)
    // The honest under-approximation: unsupported forms force the bound
    // flag, marking the result as an incomplete bounded analysis.
    this.assertions.push("(assert bound-exceeded)")
  }
  /** `for`/`while` loops unroll to depth iterations. The loop condition is
   * asserted as an implication over each unrolled body, and the condition
   * still holding after the last unrolled iteration asserts the
   * bound-exceeded flag. */
  private lowerLoop(statement: Extract<TsirStmt, { k: "loop" }>): void {
    this.lowerStatements(statement.init)
    for (let index = 0; index < this.depth; index += 1) {
      const condition = statement.cond === null ? undefined : lowerExpr(statement.cond, this.unsupported, this.state)
      const inner = this.fork()
      inner.lowerStatements(statement.body)
      this.absorbDeclarations(inner)
      if (condition !== undefined) {
        this.absorbImplications(condition, inner.assertions, [])
      } else {
        this.absorbAssertions(inner.assertions)
      }
      this.lowerStatements(statement.update)
    }
    const condition = statement.cond === null ? undefined : lowerExpr(statement.cond, this.unsupported, this.state)
    this.assertions.push(`(assert (=> ${condition ?? "true"} bound-exceeded))`)
  }
  /** `for…of` over a sequence unrolls to depth iterations, binding the loop
   * variable to `(seq.nth seq i)` per iteration; the sequence still having
   * elements after the last unrolled iteration asserts bound-exceeded. */
  private lowerForOf(statement: Extract<TsirStmt, { k: "forOf" }>): void {
    const iterable = lowerExpr(statement.iterable, this.unsupported, this.state)
    const elementSort = this.elementSortOf(iterable)
    for (let index = 0; index < this.depth; index += 1) {
      const bindingFresh = this.fresh(statement.binding)
      this.declarations.push(`(declare-const ${bindingFresh} ${elementSort})`)
      this.assertions.push(`(assert (= ${bindingFresh} (seq.nth ${iterable} ${index})))`)
      const inner = this.fork()
      inner.state.set(statement.binding, bindingFresh)
      inner.lowerStatements(statement.body)
      this.absorbDeclarations(inner)
      this.absorbAssertions(inner.assertions)
    }
    this.assertions.push(`(assert (=> (< ${this.depth} (seq.len ${iterable})) bound-exceeded))`)
  }
  private elementSortOf(iterableTerm: string): string {
    for (const line of this.declarations) {
      const match = /\(declare-const (\S+) \(Seq (.+)\)\)/.exec(line)
      if (match !== null && iterableTerm.includes(match[1]!)) return match[2]!
    }
    return JS_NUM
  }
  private absorbDeclarations(inner: Encoder): void {
    this.declarations.push(...inner.declarations)
  }
  private absorbAssertions(assertions: readonly string[]): void {
    this.assertions.push(...assertions)
  }
  private absorbImplications(condition: string, thenAssertions: readonly string[], elseAssertions: readonly string[]): void {
    for (const assertion of thenAssertions) {
      this.assertions.push(`(assert (=> ${condition} ${stripAssertion(assertion)}))`)
    }
    for (const assertion of elseAssertions) {
      this.assertions.push(`(assert (=> (not ${condition}) ${stripAssertion(assertion)}))`)
    }
  }
  private mergeStates(
    condition: string,
    thenState: ReadonlyMap<string, string>,
    elseState: ReadonlyMap<string, string>,
  ): void {
    const assigned = new Set<string>()
    for (const name of thenState.keys()) {
      if (this.state.has(name)) assigned.add(name)
    }
    for (const name of elseState.keys()) {
      if (this.state.has(name)) assigned.add(name)
    }
    for (const name of assigned) {
      const thenTerm = thenState.get(name) ?? this.state.get(name)!
      const elseTerm = elseState.get(name) ?? this.state.get(name)!
      if (thenTerm === elseTerm) continue
      const fresh = this.fresh(name)
      const sort = this.sortOfTerm(thenTerm)
      this.declarations.push(`(declare-const ${fresh} ${sort})`)
      this.assertions.push(`(assert (= ${fresh} (ite ${condition} ${thenTerm} ${elseTerm})))`)
      this.state.set(name, fresh)
    }
  }
  private sortOfTerm(term: string): string {
    if (term.includes(JS_NUM)) return JS_NUM
    if (term.includes("(Seq ")) return "(Seq (_ BitVec 16))"
    return "Int"
  }
  /** Field write on a sequence element (`accounts[i].balance = v`): the
   * element is reconstructed from the owning record's declared fields with
   * the written field's new value, then the sequence updates in place via
   * seq.update. This is the bounded model's core element mutation. */
  private lowerAssignToSequenceElement(
    arrayTerm: string,
    indexTerm: string,
    fieldName: string,
    value: string,
  ): void {
    const record = [...this.records.values()].find((decl) => decl.fieldNames.includes(fieldName))
    if (record === undefined) {
      this.reportUnsupported(`field write on an unknown record shape (${fieldName})`)
      return
    }
    const oldElement = `(seq.nth ${arrayTerm} ${indexTerm})`
    const newElement = record.fieldNames
      .map((name) => (name === fieldName ? `(${name} ${value})` : `(${name} (${name} ${oldElement}))`))
      .join(" ")
    const updatedSeq = `(seq.update ${arrayTerm} ${indexTerm} (mk${record.name} ${newElement}))`
    this.assignLocal(arrayTerm, updatedSeq, `(Seq ${record.name})`)
  }
}
function stripAssertion(assertion: string): string {
  return assertion.startsWith("(assert ") ? assertion.slice("(assert ".length, -1) : assertion
}
function stringLiteral(text: string): string {
  const units: string[] = []
  for (let index = 0; index < text.length; index += 1) {
    units.push(`(seq.unit ((_ int2bv 16) ${text.charCodeAt(index)}))`)
  }
  if (units.length === 0) return "((as seq.empty (Seq (_ BitVec 16))))"
  if (units.length === 1) return units[0]!
  return `(str.++ ${units.join(" ")})`
}
/** Sanitize a TSIR id for SMT-LIB: `:` and `#` are not valid in simple
 * identifiers (Z3 parses `l:x` as a qualified identifier). */
export function smtName(id: string): string {
  return id.replaceAll(":", "_").replaceAll("#", "_")
}
export function lowerExpr(expr: TsirExpr, unsupported: string[], state?: ReadonlyMap<string, string>): string {
  switch (expr.k) {
    case "lit":
      if (expr.value === null) return "jsNaN"
      if (typeof expr.value === "object" && expr.value !== null && "bigint" in expr.value) {
        return `(jsInt ${String((expr.value as { bigint: string }).bigint)})`
      }
      if (typeof expr.value === "number") return `(jsInt ${String(expr.value)})`
      if (typeof expr.value === "string") return stringLiteral(expr.value)
      if (typeof expr.value === "boolean") return expr.value ? "true" : "false"
      unsupported.push("unknown literal shape")
      return "jsNaN"
    case "var": {
      const raw = String(expr.ref)
      return state?.get(raw) ?? smtName(raw)
    }
    case "field":
      // Datatype selector: the field name is the selector function applied
      // to the object term.
      return `(${expr.name} ${lowerExpr(expr.obj, unsupported, state)})`
    case "index":
      return `(seq.nth ${lowerExpr(expr.arr, unsupported, state)} ${lowerExpr(expr.index, unsupported, state)})`
    case "call":
      unsupported.push(`call to ${String(expr.callee)}`)
      return `(call ${String(expr.callee)} ${expr.args.map((arg) => lowerExpr(arg, unsupported, state)).join(" ")})`
    case "libCall":
      return `(${expr.model} ${expr.args.map((arg) => lowerExpr(arg, unsupported, state)).join(" ")})`
    case "extCall":
      return `(${expr.ext} ${expr.args.map((arg) => lowerExpr(arg, unsupported, state)).join(" ")})`
    case "num":
      if (expr.op === "neg") {
        const arg = lowerExpr(expr.args[0]!, unsupported, state)
        return `(ite (is-jsInt ${arg}) (jsInt (- (payload ${arg}))) jsNaN)`
      }
      return `(num${expr.op.charAt(0).toUpperCase()}${expr.op.slice(1)} ${expr.args.map((arg) => lowerExpr(arg, unsupported, state)).join(" ")})`
    case "strConcat":
      if (expr.parts.length === 0) return "((as seq.empty (Seq (_ BitVec 16))))"
      return `(str.++ ${expr.parts.map((part) => lowerExpr(part, unsupported)).join(" ")})`
    case "eq":
      return `(= ${lowerExpr(expr.l, unsupported, state)} ${lowerExpr(expr.r, unsupported, state)})`
    case "logic":
      return expr.op === "and"
        ? `(and ${lowerExpr(expr.l, unsupported, state)} ${lowerExpr(expr.r, unsupported, state)})`
        : `(or ${lowerExpr(expr.l, unsupported, state)} ${lowerExpr(expr.r, unsupported, state)})`
    case "not":
      return `(not ${lowerExpr(expr.arg, unsupported, state)})`
    case "cond":
      return `(ite ${lowerExpr(expr.test, unsupported, state)} ${lowerExpr(expr.then, unsupported, state)} ${lowerExpr(expr.else, unsupported, state)})`
    case "object":
      unsupported.push("object literal expression")
      return "jsNaN"
    case "spreadUpdate":
      unsupported.push("spread update expression")
      return "jsNaN"
    case "spreadMerge":
      unsupported.push("multi-source spread expression")
      return "jsNaN"
    case "array":
      unsupported.push("array literal expression")
      return "((as seq.empty (Seq (_ BitVec 16))))"
    case "lambda":
      unsupported.push("lambda expression")
      return "jsNaN"
    case "typeTest":
      return `(typeTest-${expr.value ?? expr.op} ${lowerExpr(expr.arg, unsupported, state)})`
    case "assumeCast":
      return lowerExpr(expr.arg, unsupported, state)
    case "yieldStar":
      unsupported.push("yield* expression")
      return "jsNaN"
    default:
      unsupported.push("unknown expression form")
      return "jsNaN"
  }
}
