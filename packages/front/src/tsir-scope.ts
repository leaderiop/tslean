import { RESULT_LOCAL, exprParts, forEachNode, idModule, placeExprs, type LocalId, type SourceSpan, type TsirExpr, type TsirModule, type TsirProgram, type TsirStmt, idName } from "@ts-lean/tsir"

/** TSIR well-scopedness (T-P0-54, EL-COMP-005 §5.1).
 *
 * Every local a function references is bound where it is referenced: by the
 * function's parameters, by a `let` earlier in the same statement list or an
 * enclosing one, by the `for…of` binding in its body, by a classic loop's
 * `init` statements in its condition, update and body, by a catch binding in
 * its handler, or by an enclosing lambda's parameters; a lambda's `captures`
 * are bound where the lambda is created. Every declaration a body names
 * (`var`/`call` with a `v:` id) is a function or constant of the program.
 *
 * Every binding of a declaration (its parameters, every `let`, `for…of`
 * binding, catch binding and lambda parameter, at any depth) has its own id
 * (T-P0-58): a second binding of an id is a violation, whether it would shadow
 * the first (a bare block spliced into its parent: the inner `const x`
 * outlived the block and the rest of the function read it) or sit in a
 * sibling scope. With one binding per id, a reference that is in scope names
 * exactly one binding, and the lowering took that id from the checker's symbol
 * at the reference (`localOf`): the reference resolves to the binding the
 * checker resolves it to, and to nothing else.
 *
 * Every `extCall` names an external its MODULE declares (`TsirModule.externals`,
 * spec 005 §2; T-P0-57): the register is the lowered calls' trust points, and
 * a consumer that reads it (signatures, trust assumptions, reports) must not
 * miss one. Another module's declaration does not cover it.
 *
 * Every type a declaration, a type or an external names is declared by a module
 * of the program (T-P6-488): Lean rejects the whole module otherwise.
 *
 * These are the scopes the translator emits (a Lean `let` in a `do` block, a
 * `fun` binder, a loop state), so a reference outside them is a Lean
 * identifier bound to nothing, or worse, to whatever else that spelling means
 * where it lands (`none` is `Option.none`). The front-end resolves names by
 * the checker's symbols, so a violation is a front-end bug: `assertWellScoped`
 * throws an internal error listing every violation, and extraction fails
 * instead of reporting the declaration `extracted`. */
export interface ScopeViolation {
  readonly decl: string
  readonly ref: string
  readonly why: string
  readonly span: SourceSpan | undefined
}

type Env = ReadonlySet<string>

/** The types `value` names, in order: the `decl` of a reference or of an object, the `record` of a union's variant. */
export function namedTypes(value: unknown): ReadonlySet<string> {
  const names = new Set<string>()
  forEachNode(value, (node) => {
    for (const id of [node["decl"], node["record"]]) if (typeof id === "string" && id.startsWith("t:")) names.add(id)
  })
  return names
}

/** What `modules` are: all of a project, or the one that a census worker lowers of it (`onlyModule`). */
export type Lowered = "project" | "one module"

/** Whether a type is missing from the program: no module declares it. Of `one module` only its own types are judged: the others are
 * declared in modules that this run does not lower. */
export function missingTypes(modules: readonly TsirModule[], lowered: Lowered): (id: string) => boolean {
  const paths = new Set<string | undefined>(modules.map((module) => module.path))
  const declared = new Set<string>(modules.flatMap((module) => module.types.map((type) => type.id)))
  return (id) => !declared.has(id) && (lowered === "project" || paths.has(idModule(id)))
}

export function scopeViolations(program: TsirProgram, lowered: Lowered = "project"): readonly ScopeViolation[] {
  const present = new Set<string>()
  for (const module of program.modules) {
    for (const fn of module.functions) present.add(fn.id)
    for (const constant of module.constants) present.add(constant.id)
  }
  const out: ScopeViolation[] = []
  const missing = missingTypes(program.modules, lowered)
  for (const module of program.modules) {
    for (const item of [...module.types, ...module.functions, ...module.constants, ...module.externals]) {
      for (const id of namedTypes(item)) if (missing(id)) out.push({ decl: item.id, ref: id, why: "is no type of the program", span: "span" in item ? item.span : undefined })
    }
    const externals = new Set<string>(module.externals.map((external) => external.id))
    for (const fn of module.functions) {
      const check = new Checker(fn.id, present, externals, out)
      for (const p of fn.params) check.bind(p.id, fn.span)
      const params = new Set<string>(fn.params.map((p) => p.id))
      check.stmts(fn.body, params)
      if (fn.specs !== null) {
        const specEnv = new Set<string>([...params, RESULT_LOCAL])
        // The spec expressions are lowered apart from the body (their own
        // lowering context, `specs.ts`): their lambda parameters are numbered
        // apart too, so they are checked as a declaration of their own.
        const specCheck = new Checker(fn.id, present, externals, out)
        for (const e of [...fn.specs.requires, ...fn.specs.ensures]) specCheck.expr(e, specEnv)
      }
    }
    for (const constant of module.constants) {
      new Checker(constant.id, present, externals, out).expr(constant.value, new Set())
    }
  }
  return out
}

/** Throw a `ts-lean internal error` when the program is not well-scoped. */
export function assertWellScoped(program: TsirProgram, lowered: Lowered = "project"): void {
  const violations = scopeViolations(program, lowered)
  if (violations.length === 0) return
  const lines = violations.slice(0, 20).map((v) => {
    const at = v.span === undefined ? "" : ` at ${v.span.file}:${v.span.line}:${v.span.column}`
    return `  ${v.decl}: ${v.ref} ${v.why}${at}`
  })
  const more = violations.length > 20 ? `\n  … and ${violations.length - 20} more` : ""
  throw new Error(`ts-lean internal error: ill-scoped TSIR (EL-COMP-005 §5.1), ${violations.length} violation(s):\n${lines.join("\n")}${more}`)
}

class Checker {
  readonly #decl: string
  readonly #present: ReadonlySet<string>
  /** The external ids the declaration's module declares. */
  readonly #externals: ReadonlySet<string>
  readonly #out: ScopeViolation[]
  /** Every id bound so far in this declaration (T-P0-58: one binding per id). */
  readonly #bound = new Set<string>()
  constructor(decl: string, present: ReadonlySet<string>, externals: ReadonlySet<string>, out: ScopeViolation[]) {
    this.#decl = decl
    this.#present = present
    this.#externals = externals
    this.#out = out
  }

  #violation(ref: string, why: string, span: SourceSpan | undefined): void {
    this.#out.push({ decl: this.#decl, ref, why, span })
  }

  /** Record a binding of `id`; a second binding of it in the declaration is
   * a violation. */
  bind(id: string, span: SourceSpan | undefined): void {
    if (this.#bound.has(id)) this.#violation(id, "is bound twice in one declaration (EL-COMP-005 §5.1: one id per binding)", span)
    this.#bound.add(id)
  }

  /** A statement list in `env`; returns the environment after it (its `let`s
   * added), which only a loop's `init` list hands on. */
  stmts(list: readonly TsirStmt[], env: Env): Env {
    let current = env
    // A `let` adds one id to the environment of the rest of the list. The list copies the environment ONCE, at its first
    // `let`, and adds in place after that: a copy per `let` is quadratic in the number of locals of a block (T-CHK-16:
    // 10,000 `const`s in one function spent more time here than in the lowering). A nested list receives `current` and
    // copies it at its own first `let`, so no scope sees a binding of one it is not inside.
    let owned = false
    for (const s of list) {
      if (s.k !== "let") {
        current = this.#stmt(s, current)
        continue
      }
      if (s.init !== null) this.expr(s.init, current)
      this.bind(s.id, s.init?.span)
      if (!owned) {
        current = new Set(current)
        owned = true
      }
      ;(current as Set<string>).add(s.id)
    }
    return current
  }

  #stmt(s: TsirStmt, env: Env): Env {
    switch (s.k) {
      case "let":
        if (s.init !== null) this.expr(s.init, env)
        this.bind(s.id, s.init?.span)
        return new Set([...env, s.id])
      case "assign": {
        let place = s.target
        while (place.k !== "local") place = place.base
        this.#local(place.local, env, undefined, "is assigned")
        for (const e of placeExprs(s.target)) this.expr(e, env)
        this.expr(s.value, env)
        return env
      }
      case "expr":
        this.expr(s.expr, env)
        return env
      case "if":
        this.expr(s.cond, env)
        this.stmts(s.then, env)
        this.stmts(s.else, env)
        return env
      case "switch":
        this.expr(s.scrutinee, env)
        for (const c of s.cases) this.stmts(c.body, env)
        if (s.default !== null) this.stmts(s.default, env)
        return env
      case "forOf":
        this.expr(s.iterable, env)
        this.bind(s.binding, s.iterable.span)
        this.stmts(s.body, new Set([...env, s.binding]))
        return env
      case "loop": {
        const head = this.stmts(s.init, env)
        if (s.cond !== null) this.expr(s.cond, head)
        this.stmts(s.update, head)
        this.stmts(s.body, head)
        return env
      }
      case "break":
      case "continue":
        return env
      case "return":
        if (s.value !== null) this.expr(s.value, env)
        return env
      case "throw":
        this.expr(s.value, env)
        return env
      case "try":
        this.stmts(s.body, env)
        if (s.catchBinding !== null) this.bind(s.catchBinding, undefined)
        if (s.handler !== null) this.stmts(s.handler, s.catchBinding === null ? env : new Set([...env, s.catchBinding]))
        if (s.finalizer !== null) this.stmts(s.finalizer, env)
        return env
      case "genBlock":
        this.stmts(s.body, env)
        return env
      default:
        return assertNever(s)
    }
  }

  expr(e: TsirExpr, env: Env): void {
    switch (e.k) {
      case "var":
        this.#reference(String(e.ref), env, e.span)
        return
      case "call":
        this.#reference(String(e.callee), env, e.span)
        break
      case "extCall":
        if (!this.#externals.has(e.ext)) this.#violation(e.ext, "is not an external its module declares (spec 005 §2: the module's externals list every extCall)", e.span)
        break
      case "lambda": {
        for (const capture of e.captures) this.#local(capture, env, e.span, "is captured")
        for (const p of e.params) this.bind(p.id, e.span)
        const inner = new Set<string>([...env, ...e.params.map((p) => p.id)])
        if (Array.isArray(e.body)) this.stmts(e.body as readonly TsirStmt[], inner)
        else this.expr(e.body as TsirExpr, inner)
        return
      }
      default:
        break
    }
    for (const part of exprParts(e)) {
      if (Array.isArray(part)) this.stmts(part as readonly TsirStmt[], env)
      else this.expr(part as TsirExpr, env)
    }
  }

  #reference(ref: string, env: Env, span: SourceSpan | undefined): void {
    if (ref.startsWith("l:")) this.#local(ref as LocalId, env, span, "is referenced")
    else if (ref.startsWith("v:")) {
      if (!this.#present.has(ref)) this.#violation(ref, "is not a function or constant of the program", span)
    } else this.#violation(ref, "is neither a local (`l:`) nor a declaration (`v:`)", span)
  }

  #local(id: string, env: Env, span: SourceSpan | undefined, what: string): void {
    if (!env.has(id)) this.#violation(id, `${what} where no enclosing scope binds it`, span)
  }
}

function assertNever(value: never): never {
  throw new Error(`ts-lean internal error: TSIR scope check reached an unhandled statement ${JSON.stringify(value)}`)
}

/** The source name of a local id: `l:x#2` → `x` (EL-COMP-005 §5.1). */
export function localSourceName(id: LocalId | string): string {
  return idName(String(id))
}
