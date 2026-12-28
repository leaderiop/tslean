import { HARMLESS_EXPORTS } from "./node-exports.ts"

/** Which exports of Node run a text, load a file or hand out what another module holds, inside the process, and so reach the state of
 * every module of the program without naming it (T-P6-522, EL-COMP-005 §2.1). The question of each: given only a text, a path or a
 * callback, can it change an object that a loaded module holds, or what a module loaded later is? The candidates were tried on Node
 * 22.22.0 and 26.13.0. Those that do not are in `node-exports.ts`; every other export counts, and so does a module that is not there. */

/** Modules that are for it. Their whole object counts, with the few harmless names in `node-exports.ts`. */
const WHOLLY: ReadonlySet<string> = new Set([
  // The child opens the debugger of its parent by a signal, attaches and stops it. `cluster` starts children.
  "child_process",
  "cluster",
  // A subscriber of `tracing:module.import:asyncEnd` gets the module that was loaded.
  "diagnostics_channel",
  // It calls native code and writes any address.
  "ffi",
  // A session runs a text; `open` lets another process do so.
  "inspector",
  "inspector/promises",
  // `_load` and a `require` made here hand out a loaded module; `register` and `registerHooks` change what a module loaded later is.
  "module",
  // It runs what it reads.
  "repl",
  // It runs a text.
  "vm",
  // A `Worker` runs a text or a file and attaches the debugger to the main thread.
  "worker_threads",
])

/** Modules with some such export: their whole object counts where the source does not show which member is read. */
const PARTLY: ReadonlyMap<string, readonly string[]> = new Map([
  // It gets each promise, that of an `import()` too.
  ["async_hooks", ["createHook"]],
  // It loads native code.
  ["crypto", ["setEngine"]],
  // `kill` opens the debugger, `getBuiltinModule` hands out each module, `mainModule` loads files, `dlopen` and the bindings are native code, and
  // the active handles are objects of other modules.
  ["process", ["_debugProcess", "_getActiveHandles", "_getActiveRequests", "_kill", "_linkedBinding", "binding", "dlopen", "getBuiltinModule", "kill", "mainModule"]],
  // With no isolation it loads files in this process. `mock.module` changes what a module loaded later is.
  ["test", ["run"]],
  // `promiseHooks` gets each promise; what a flag does after the start is not defined.
  ["v8", ["promiseHooks", "setFlagsFromString"]],
])

/** Those that change more than state: a debugger replaces the locals of a running function, a constant that is a number and, on Node 22,
 * the code of a function; native code can write any address. A program that takes one is refused whole. `fs` can write a source file, and a
 * program is taken to be the files that were read. */
const DEBUGS: ReadonlySet<string> = new Set(["ffi", "inspector", "inspector/promises", "repl"])

/** Node has these under `node:` only: without it the name is one of a package. */
const PREFIX_ONLY: ReadonlySet<string> = new Set(["ffi", "sea", "sqlite", "test", "test/reporters"])

/** The module of Node that `specifier` loads, without its prefix; `undefined`: a package, a file, or code under another scheme. */
function nameInNode(specifier: string): string | undefined {
  if (specifier.startsWith("node:")) return specifier.slice("node:".length)
  return HARMLESS_EXPORTS.has(specifier) && !PREFIX_ONLY.has(specifier) ? specifier : undefined
}

/** What is taken out of a module: some exports by name, its namespace (a member of it is judged where its name stands), or every name of
 * it under names of the file (`export * from`), which nobody judges again. */
export type Taken = readonly string[] | "namespace" | "all"

/** Whether `taken` out of the module `specifier` hands on something that counts. A package and a file of the program do not count here. */
export function handsOutLoader(specifier: string, taken: Taken): boolean {
  const name = nameInNode(specifier)
  // `data:text/javascript,…` is code nobody read; `file:`, `https:` and `bun:` are not looked at.
  if (name === undefined) return /^[a-z][a-z0-9+.-]*:/i.test(specifier)
  if (!HARMLESS_EXPORTS.has(name)) return true
  if (taken === "all") return WHOLLY.has(name) || PARTLY.has(name)
  if (taken === "namespace") return WHOLLY.has(name)
  return taken.some((member) => (member === "default" ? WHOLLY.has(name) : !isHarmless(name, member)))
}

/** What each function and object has. */
const OF_EVERY_OBJECT: ReadonlySet<string> = new Set([Object.prototype, Function.prototype].flatMap((prototype) => Object.getOwnPropertyNames(prototype)).concat("prototype"))
const isHarmless = (name: string, member: string): boolean => HARMLESS_EXPORTS.get(name)?.has(member) === true || OF_EVERY_OBJECT.has(member)
/** The member read off the whole object of the module counts. */
export function memberCounts(specifier: string, member: string): boolean {
  const name = nameInNode(specifier)
  return name !== undefined && member !== "default" && !isHarmless(name, member)
}

/** The module `specifier` is a debugger, or can do what one does. */
export const isDebugger = (specifier: string): boolean => DEBUGS.has(nameInNode(specifier) ?? "")
/** Whether the text of a file can name one: a cheap question before the code is read. A backslash can write any letter. */
export const mayNameDebugger = (text: string): boolean => /inspector|repl|ffi|\\/.test(text)

/** Members that say enough by their name, whatever the object is. */
export const LOADING_MEMBERS: ReadonlySet<string> = new Set(["_debugProcess", "_getActiveHandles", "_getActiveRequests", "_kill", "_linkedBinding", "createHook", "dlopen", "getBuiltinModule", "loadExtension", "mainModule", "promiseHooks", "setEngine", "setFlagsFromString"])
/** `binding` and `kill` of `process`, `require` of `module`: a program has members with these names too, so one that it declares itself does not count. */
export const LOADING_MEMBERS_NOT_OF_PROGRAM: ReadonlySet<string> = new Set(["binding", "kill", "require"])
/** `run` and `mock.module` of `node:test`: many a library has such names, so only those that `node:test` declares count. */
export const LOADING_MEMBERS_OF_TEST: ReadonlySet<string> = new Set(["module", "run"])
/** Options of `node:tls` and `node:https` whose value is the path of native code. */
export const ENGINE_OPTIONS: ReadonlySet<string> = new Set(["clientCertEngine", "privateKeyEngine"])
/** Whether the module has some export or member that counts and others that do not: used as a value, it hands on all of them. */
export const hasSomeLoader = (specifier: string): boolean => PARTLY.has(nameInNode(specifier) ?? "")

/** What `require` and `module` of a CommonJS file hand out that is no module and loads none. */
export const HARMLESS_OF_COMMONJS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["require", new Set(["resolve"])],
  ["module", new Set(["exports", "filename", "id", "isPreloading", "loaded", "path", "paths"])],
])

/** Somebody decided about the export, for the test that looks for a new one. */
export const isDecided = (name: string, member: string): boolean => WHOLLY.has(name) || isHarmless(name, member) || PARTLY.get(name)?.includes(member) === true
