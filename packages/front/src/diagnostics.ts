import type { Diagnostic, SourceSpan } from "@ts-lean/tsir"

import { spanOf } from "./span.ts"
import type { Node, SourceFile } from "./tsapi.ts"

export const CODES = {
  "TSL-E001": {
    block: "loader",
    title: "Ill-typed file",
    hint: "Fix every error-category TypeScript diagnostic before extraction.",
  },
  "TSL-E002": {
    block: "loader",
    title: "Required compiler option missing",
    hint: "Enable strict and every required strictness option in tsconfig.json.",
  },
  "TSL-E003": {
    block: "loader",
    title: "Invalid TypeScript project configuration",
    hint: "Pass an existing, valid tsconfig.json file.",
  },
  "TSL-E004": {
    block: "loader",
    title: "File outside the project",
    hint: "Include the file in the selected TypeScript project or select its owning tsconfig.json.",
  },
  "TSL-E005": {
    block: "loader",
    title: "Project source outside the repository root",
    hint: "Select a tsconfig.json in a directory that contains every source file of the project, or keep the project's include, files, paths and imports inside its own directory.",
  },
  "TSL-E006": {
    block: "loader",
    title: "Source nested deeper than the front reads",
    hint: "Name intermediate results with `const` bindings, or split a long chain, sum, ladder or literal into steps.",
  },
  "TSL-E007": {
    block: "loader",
    title: "JavaScript sources are not type-checked",
    hint: 'Set "checkJs": true in tsconfig.json, or write // @ts-check at the top of each named file, and fix what the checker reports; or leave the files out of the project.',
  },
  "TSL-E008": {
    block: "loader",
    title: "Source file is not type-checked",
    hint: "Remove the @ts-nocheck comment and fix what the checker reports, or leave the file out of the project.",
  },
  "TSL-E009": {
    block: "loader",
    title: "One file under two paths",
    hint: "Import the file by one path only, or leave the link out of the project.",
  },
  "TSL-E010": {
    block: "loader",
    title: "Import means another file for Node",
    hint: "Let TypeScript and Node find the same file: import it by its relative path, or give the types condition, paths and moduleSuffixes the file that runs.",
  },
  "TSL-E011": {
    block: "loader",
    title: "Name shared between files",
    hint: "Export the name from its file and import it where it is used, or make the file a module with `export {}`.",
  },
  "TSL-E012": {
    block: "loader",
    title: "Name declared twice",
    hint: "Give one of the two another name. A comment that silences the error of TypeScript does not make them one.",
  },
  "TSL-E013": {
    block: "loader",
    title: "Silenced error that the program runs into",
    hint: "Repair what TypeScript reports without the comment.",
  },
  "TSL-E014": {
    block: "loader",
    title: "Import attribute that Node does not take",
    hint: "Leave the attribute out.",
  },
  "TSL-E015": {
    block: "loader",
    title: "Syntax that Node does not read, or reads as another program",
    hint: "Leave `defer` out of an import. For a decorator, `accessor` or `using`, set target to es2025 or lower, for which the compiler rewrites it. Otherwise give the thing another name, read the private field by itself, write to a variable or to a member without `?.`, or put braces around the body. With an assertion, give the value a name first, and put a long comment above the statement.",
  },
  "TSL-E016": {
    block: "loader",
    title: "Name that the JavaScript does not have",
    hint: "`declare` gives no value: export one, or write `type` where only the type is meant.",
  },
  "TSL-E200": {
    block: "expr",
    title: "Loose equality is outside the verified subset",
    hint: "Use strict equality (`===` / `!==`). `x == null` is lowered where the type of `x` has `null` or `undefined`; with both, `x` has to be a local or a field of one.",
  },
  "TSL-E201": {
    block: "expr",
    title: "The `in` operator is outside the verified subset",
    hint: "Test the property with a record field access or `Object.hasOwn`.",
  },
  "TSL-E202": {
    block: "expr",
    title: "The `delete` operator is outside the verified subset",
    hint: "Rebuild the record without the field (spread the rest).",
  },
  "TSL-E203": {
    block: "expr",
    title: "The `void` operator is outside the verified subset",
    hint: "Use `undefined` directly.",
  },
  "TSL-E204": {
    block: "expr",
    title: "The comma operator is outside the verified subset",
    hint: "Split into separate statements.",
  },
  "TSL-E205": {
    block: "expr",
    title: "Constructor call is outside the registry",
    hint: "Only `new Map(...)`, `new Set(...)`, and `new Error(...)` and the NativeErrors with no argument or one string message, are supported in v0.",
  },
  "TSL-E206": {
    block: "expr",
    title: "Tagged template literals are outside the verified subset",
    hint: "Use an untagged template literal or a function call.",
  },
  "TSL-E207": {
    block: "expr",
    title: "Object.is is outside the verified subset",
    hint: "Use strict equality; NaN comparisons go through the numeric model.",
  },
  "TSL-E208": {
    block: "expr",
    title: "Retired: a regular expression literal is lowered",
    hint: "Not produced: a literal lowers to the modelled regular expression (EL-COMP-012 §6.1); what the model does not carry is TSL-E247.",
  },
  "TSL-E209": {
    block: "expr",
    title: "eval is outside the verified subset",
    hint: "Refactor to direct calls.",
  },
  "TSL-E210": {
    block: "expr",
    title: "The `arguments` object is outside the verified subset",
    hint: "Use a rest parameter (`...args: T[]`).",
  },
  "TSL-E211": {
    block: "expr",
    title: "`this` outside a method is outside the verified subset",
    hint: "Pass the receiver as an explicit parameter.",
  },
  "TSL-E212": {
    block: "expr",
    title: "The model has no such operation on operands of these types",
    hint: "Make both operands numbers, or convert explicitly with String(...) or Number(...).",
  },
  "TSL-E213": {
    block: "expr",
    title: "This name stands for no value of the program or the model",
    hint: "Declare the value in the function or at module level, or write the call or the constant of the standard library that you need in terms of what the model has.",
  },
  "TSL-E214": {
    block: "expr",
    title: "This expression form is outside the verified subset",
    hint: "Restructure the expression with supported forms.",
  },
  "TSL-E215": {
    block: "expr",
    title: "Assignment or update whose value is used, or on a non-number place",
    hint: "Write the update as its own statement (`x++;`, `x += e;`, also in a `for` update), on a `number` place.",
  },
  "TSL-E216": {
    block: "expr",
    title: "An object spread source cannot be merged exactly",
    hint: "Spread a record whose optional keys are declared without `| undefined`, or write the override as an explicit property.",
  },
  "TSL-E217": {
    block: "expr",
    title: "This declaration depends on a declaration that is not extracted",
    hint: "Make the callee or constant extractable (it is refused for its own reason), or inline what this declaration needs from it.",
  },
  // T-CHK-35 (CCR-EL-227, C09.35): the native checker cannot answer a query about the type of a literal whose value is infinite.
  "TSL-E218": {
    block: "expr",
    title: "A numeric literal is not a finite double",
    hint: "Write `Infinity` or `-Infinity`: JavaScript reads a literal past the double range (`1e999`, `2e308`) as an infinity, but the checker cannot answer a query about the type of such a literal, so the declaration that spells it is refused.",
  },
  // T-P0-51 (CCR-EL-258): implicit ToString of an object runs its `toString` / `valueOf` (ECMA-262 §7.1.17, §7.1.1).
  "TSL-E219": {
    block: "expr",
    title: "Implicit ToString of a non-primitive operand",
    hint: "Convert the operand explicitly to a string (a field that is a string or number, a `join` you write out, or a formatting function), so the concatenation reads only primitives.",
  },
  "TSL-E121": {
    block: "module",
    title: "Class is outside the v0 record+methods shape",
    hint: "v0 supports classes without heritage whose members are readonly fields plus methods.",
  },
  "TSL-E122": {
    block: "module",
    title: "Generic declaration is outside the verified subset",
    hint: "Call the generic at concrete type arguments so monomorphization can instantiate it; a generic class, a generic function that calls itself at type parameters of its own, and a function value that is generic itself are outside the subset.",
  },
  "TSL-E230": {
    block: "stmt",
    title: "This statement form is outside the verified subset",
    hint: "Restructure with the supported statement forms (let/const, if, switch, loops, try).",
  },
  "TSL-E231": {
    block: "stmt",
    title: "A `var`, or a variable of the module that changes",
    hint: "Use `let` in a function, or `const` when never reassigned; a function takes what changes as a parameter and returns it.",
  },
  "TSL-E232": {
    block: "stmt",
    title: "Function declaration inside a block",
    hint: "Declare at module level or bind an arrow to a const.",
  },
  "TSL-E233": {
    block: "stmt",
    title: "for…in is outside the verified subset",
    hint: "Collect the keys you store explicitly and iterate them with for…of.",
  },
  "TSL-E234": {
    block: "stmt",
    title: "`with` statements are outside the verified subset",
    hint: "Read the properties through explicit field accesses.",
  },
  "TSL-E235": {
    block: "stmt",
    title: "This `switch` clause or its label is outside the verified subset",
    hint: "End every clause that has a body, except the last one, with break, continue, return or throw (clauses without a body share the next one's), and write each label as a literal; for other tests use `if`/`else if`.",
  },
  "TSL-E236": {
    block: "stmt",
    title: "Label does not mark an in-scope loop",
    hint: "Label only loops, and break/continue the label of the innermost labeled loop.",
  },
  "TSL-E237": {
    block: "stmt",
    title: "Retired: continue to an outer labeled loop is lowered",
    hint: "Not produced: the translator carries `continue` of an enclosing labelled loop (ADR-EL-010 as amended).",
  },
  "TSL-E241": {
    block: "module",
    title: "The lowering failed on this declaration",
    hint: "A construct reached a lowering path that does not handle it; the declaration is refused and the others still lower. Rewrite it with supported forms and report the message.",
  },
  "TSL-E242": {
    block: "module",
    title: "Module-level code the model does not run",
    hint: "Move the statement into a function the program calls, or delete it: a statement, a namespace body, `export default <expression>` or a top-level `using` runs when the module loads, outside every extracted declaration.",
  },
  "TSL-E243": {
    block: "module",
    title: "An ambient declaration has no value in the program",
    hint: "Define the value in the program (a `const` with an initializer, a function with a body), or pass it in as a parameter: a `declare` value is the host's, if anyone's.",
  },
  "TSL-E244": {
    block: "module",
    title: "Module state that code the model does not run can change",
    hint: "Keep the state out of reach of the unmodelled code (the message names it), or make that code extractable: its writes are invisible to the model.",
  },
  "TSL-E249": {
    block: "module",
    title: "A value of another module is read before it exists, on an import cycle or above the import",
    hint: "Move what both modules need into a third one that imports neither, read the value in a function that is called later, or put the import at the top.",
  },
  "TSL-E239": {
    block: "stmt",
    title: "catch binds an unknown-thrown value without rethrowing",
    hint: "Leave the call that may throw anything outside the `try`, so that the caller gets its error, and check what can go wrong before the call.",
  },
  "TSL-E240": {
    block: "stmt",
    title: "Function throws values of several distinct types",
    hint: "v0 requires a single thrown type per function (no throw sum is modelled); `Error` and the NativeErrors are one type.",
  },
  "TSL-E238": {
    block: "stmt",
    title: "yield outside a registered generator block",
    hint: "Generator bodies are adapter-owned (P5); use a plain function returning values.",
  },
  "TSL-E245": {
    block: "stmt",
    title: "`using` / `await using` in a function body",
    hint: "Use a `const` and call the disposal yourself: `using` disposes its value (and `await using` awaits the disposal) when the block ends, and the model does not run that.",
  },
  "TSL-E246": {
    block: "expr",
    title: "A construct rests on a checker type that `noUncheckedIndexedAccess` or `exactOptionalPropertyTypes` off weakens",
    hint: "Turn the flag on, or write the read so its use takes `undefined` (`xs[i] ?? d`, an annotation `T | undefined`), or observe a declared field's value instead of its key's presence (ADR-EL-006 clause (e)).",
  },
  "TSL-E247": {
    block: "expr",
    title: "A regular expression uses a construct the modelled engine does not carry",
    hint: "Rewrite the pattern within the model (EL-COMP-012 §6.1): no lookbehind, named groups, `\\p{…}`, flags `d`/`y`/`v`, `i` with `u`, back-references under `i`, or Annex B legacy escapes; or use string methods.",
  },
  "TSL-E248": {
    block: "module",
    title: "The project takes a module of Node that can change any running code (`node:inspector`, `node:repl`, `node:ffi`)",
    hint: "Keep that file out of the project (`exclude`), or import only its types: a debugger can change the locals of a running function, so nothing beside it is verified.",
  },
  "TSL-E251": {
    block: "expr",
    title: "Generator function is not owned by a registered block entry",
    hint: "Generators lower only as arguments of registered block owners (e.g. Effect.gen).",
  },
  "TSL-E252": {
    block: "expr",
    title: "Bare yield is outside v0 generator blocks",
    hint: "Use `yield*` on an owned Effect value.",
  },
  "TSL-E253": {
    block: "stmt",
    title: "The program writes the name of a function, a class or a constant",
    hint: "Declare a `let` for what changes. A comment that silences the error of TypeScript does not stop the write.",
  },
  "TSL-E254": {
    block: "stmt",
    title: "A comment silences an error of TypeScript that says the types are wrong",
    hint: "Repair what TypeScript reports without the comment. What is said of the program rests on its types.",
  },
  "TSL-E255": {
    block: "module",
    title: "A built-in that Node 22 does not have",
    hint: "The message names what to write instead. ts-lean supports Node from 22.12 on, and refuses it whatever the project's `engines` say.",
  },
  // The one ownership-block code the lowering itself produces (T-P0-30,
  // R-Capture): the rest of the block is produced by the ownership analyses,
  // which build their diagnostics from spec 008 directly (T-P3-08 wires them).
  "TSL-E303": {
    block: "ownership",
    title: "`===`/`!==` on a non-primitive-typed operand",
    hint: "Compare a primitive key (an id field), or restructure the check.",
  },
  // T-P0-47 (CCR-EL-151): a receiver-mutating built-in on anything but a fresh
  // temporary. The value semantics cannot carry the update (backward functions,
  // T-P3-05/T-P3-08), so the declaration is refused instead of losing it.
  "TSL-E313": {
    block: "ownership",
    title: "A built-in changes a value in place where the model has no update for it",
    hint: "Build a new value instead (`[...xs, v]`, `new Map([...m, [k, v]])`, `[...xs].sort()`, a `reduce` accumulator), or update a new local that only this function uses, and hand it out with `return` at the end.",
  },
  // T-P0-47 reviewer finding: an interior assignment rebinds only the root name.
  "TSL-E314": {
    block: "ownership",
    title: "An interior assignment (`o.f = v`, `xs[i] = v`, `xs.length = n`) updates a value other names may hold",
    hint: "Rebuild the value instead (`o = { ...o, f: v }`, `xs = [...xs.slice(0, i), v, ...xs.slice(i + 1)]`).",
  },
  "TSL-E302": {
    block: "ownership",
    title: "A closure mutates a captured local, or the capture is observed through another path",
    hint: "Return the accumulated value from the callback instead of mutating the capture.",
  },
  // T-P3-08 (CCR-EL-152): the ownership passes run on the lowered program and
  // refuse the declaration (`ownership/integrate.ts`). Titles and hints follow
  // spec 008's ownership block. TSL-E305 is registered here and computed, but
  // not yet enforced (the exactness decision, H-gate of T-P3-11).
  "TSL-E300": {
    block: "ownership",
    title: "A place is mutated after its root escaped (or after a move)",
    hint: "Mutate before the value escapes, or allocate a fresh copy after the escape.",
  },
  "TSL-E301": {
    block: "ownership",
    title: "A mutating parameter lacks proven unique ownership at some call site",
    hint: "Pass a freshly allocated value, or make the call the last use of the argument.",
  },
  "TSL-E304": {
    block: "ownership",
    title: "Object-valued `Map`/`Set` keys or `includes`/`indexOf` membership",
    hint: "Key collections by a primitive field of the record.",
  },
  "TSL-E305": {
    block: "ownership",
    title: "A reflective operation on a value that is not exact",
    hint: "Narrow to an exact record (validate at the boundary) before reflecting.",
  },
  "TSL-E306": {
    block: "ownership",
    title: "The iterated array is mutated inside its own loop",
    hint: "Iterate a copy, or collect the mutations and apply them after the loop.",
  },
  "TSL-E307": {
    block: "ownership",
    title: "Post-state on the throw path cannot be carried to a rebinding owner",
    hint: "Rebind on both paths: return the updated value together with the failure.",
  },
  // Spec 007 §10 realm assumption 4, enforced by the async adapter (T-P5-05, CCR-EL-246; EL-COMP-011 §11): a function
  // that awaits and uses a module-level mutable binding.
  "TSL-E308": {
    block: "ownership",
    title: "Shared mutable state is live across an `await` boundary",
    hint: "Pass the value as a parameter, or read it before the async call and hand the copy in: an async function that awaits uses no module-level `let`/`var`.",
  },
  // Spec 007 §9 R-External (T-P3-10, CCR-EL-270): a value that can hold a writable slot, not uniquely owned,
  // handed to an uncontracted external or to a function value whose body is not in the program
  // (`ownership/external.ts`).
  "TSL-E309": {
    block: "ownership",
    title: "A call hands a value that can be written to code that the model does not hold",
    hint: "Pass a fresh copy (`[...xs]`, `{ ...o }`), or keep the external call outside the verified code; a function value whose body is not in the program counts as such an external.",
  },
  // Spec 007 §10, realm assumption enforcement (T-BUG-05/T-P3-12, CCR-EL-182):
  // a reflected realm operation (Reflect.*, Object.defineProperty/
  // setPrototypeOf, Proxy), or a user data type with an accessor/valueOf
  // member (the catalogue's `facts.realm` and ownership/realm.ts's accessorRefusal).
  "TSL-E310": {
    block: "ownership",
    title: "A data type requires an accessor or `valueOf` observable by the model",
    hint: "Use a plain field of the exact record shape.",
  },
  // The Effect adapter block (T-P5-02, CCR-EL-156; EL-COMP-011 §9–§10).
  "TSL-E400": {
    block: "adapters",
    title: "An Effect computation has no Lean emission in this version",
    hint: "Keep the logic you want verified in plain functions that the Effect.gen body calls.",
  },
  "TSL-E401": {
    block: "adapters",
    title: "Effect API outside the admitted surface",
    hint: "Use a row of EL-COMP-011 §4 in its data-first form (Effect.succeed, fail, sync, map, flatMap, catchTag, catch, result, option, gen, all over a tuple), or a `Match` in the form of its §4.1.",
  },
  "TSL-E402": {
    block: "adapters",
    title: "A Layer construction is dependency-injection wiring: recognized, never verified",
    hint: "Keep Layer wiring outside the verified functions: verified code reaches a port only through `yield*`, and proofs quantify over the services record.",
  },
  "TSL-E403": {
    block: "adapters",
    title: "A service port is used outside its admitted shape",
    hint: "Declare ports with Context.Service (const or class form) and reach them through `yield* Tag`, a static accessor defined with `Tag.use`, or `Tag.use`/`Tag.useSync`.",
  },
  "TSL-E404": {
    block: "adapters",
    title: "`throw` or `try` inside an Effect.gen body is outside v0",
    hint: "Fail on the typed channel with `return yield* Effect.fail(e)`: a JavaScript exception there is a defect, and try/finally interacts with generator finalization. Move exception handling into a plain function.",
  },
  "TSL-E405": {
    block: "adapters",
    title: "The channels of a composed Effect do not embed",
    hint: "Make the error type of every composed effect `never` or a sub-union of the enclosing one, catch a tag only on a `_tag` union that has it, and keep a handler's success type equal to the protected effect's.",
  },
  // The Promise/async adapter (T-P5-05, CCR-EL-246; EL-COMP-011 §11): sequential semantics, `await` = bind.
  "TSL-E406": {
    block: "adapters",
    title: "A Promise is used outside `await`",
    hint: "Await every call of an async function where it is created (`const x = await f(a)`, `return await f(a)`), and run independent calls with `await Promise.all([f(a), g(b)])` over async functions that do not await; declare async functions at module level, not as lambdas or methods.",
  },
  "TSL-E407": {
    block: "adapters",
    title: "A scheduling operation the sequential model does not run",
    hint: "Await calls of async functions instead of `Promise.race`/`any`/`allSettled`/`resolve`, `then`/`catch`/`finally`, `new Promise`, timers or event listeners: only `await` and `Promise.all` are modelled. Give a member of an object that can be a function another name than `then`: Node calls it when an async function gives the object back.",
  },
  // The Effect version policy (T-P5-15, CCR-EL-336; EL-COMP-001 pin policy, EL-COMP-011 §1).
  "TSL-E408": {
    block: "adapters",
    title: "An Effect declaration comes from an `effect` version outside the governed range",
    hint: "Install an `effect` version inside the governed range of EL-COMP-001 (major 4, `4.0.0-rc.*` included); a new major is a controlled change of the adapter matrix, never recognised by the major-4 rows.",
  },
} as const

export type DiagnosticCode = keyof typeof CODES

/** Build an error-category refusal using the centrally registered code text. */
export function refuse(
  code: DiagnosticCode,
  node: Node,
  sf: SourceFile,
  detail: string,
  repoRoot: string,
): Diagnostic {
  const registered = CODES[code]
  return {
    code,
    category: "error",
    message: detail === "" ? registered.title : `${registered.title}: ${detail}`,
    span: spanOf(node, sf, repoRoot),
    hint: registered.hint,
  }
}

/** Render the stable, grep-friendly CLI diagnostic prefix. */
export function format(diagnostic: Diagnostic): string {
  const { file, line, column } = diagnostic.span
  return `${file}:${line}:${column}: ${diagnostic.code} ${diagnostic.message}`
}

/** A declaration the post-lowering analyses refuse (the thrown-type rules,
 * the ownership passes), with the span of the declaration when it is no
 * longer in the program. */
export interface LateRefusal {
  readonly decl: string
  readonly code: DiagnosticCode
  readonly message: string
  readonly span?: SourceSpan
}
