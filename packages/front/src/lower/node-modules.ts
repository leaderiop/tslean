import { HARMLESS_EXPORTS } from "./node-exports.ts"

/** Which exports of Node run a text, load a file or hand out what another module holds, inside the process, and so reach the state of
 * every module of the program without naming it (T-P6-522, EL-COMP-005 §2.1). The question of each: given only a text, a path or a
 * callback, can it change an object that a loaded module holds, or what a module loaded later is? The candidates were tried on Node
 * 22.22.0 and 26.13.0. Those that do not are in `node-exports.ts`; every other export counts, and so does a module that is not there. */

/** Modules that are for it. Their whole object counts, with the few harmless names in `node-exports.ts`. */
const WHOLLY: ReadonlySet<string> = new Set([
  // Their contexts load native code (`setClientCertEngine`), and nobody documents them.
  "_tls_common",
  "_tls_wrap",
  "cluster",
  // A subscriber of `tracing:module.import:asyncEnd` gets the module that was loaded.
  "diagnostics_channel",
  // `members` of a domain are emitters that other modules made.
  "domain",
  // It calls native code and writes any address.
  "ffi",
  // A session runs a text; `open` lets another process do so.
  "inspector",
  "inspector/promises",
  // `enableCompileCache` takes compiled code out of a folder. `_load` and a `require` made here hand out a loaded module; `register` and `registerHooks` change what a module loaded later is.
  "module",
  // It runs what it reads.
  "repl",
  // It runs a text.
  "vm",
])

/** Modules with some such export: the whole object of each module of Node is followed (`isOfNode`). The memory under a small `Buffer` is shared by all of them, and
 * stays harmless as long as no constant that is a `Buffer` is extracted (TSL-E213). */
const PARTLY: ReadonlyMap<string, readonly string[]> = new Map([
  // It gets each promise, that of an `import()` too.
  ["async_hooks", ["createHook", "executionAsyncResource"]],
  // It loads native code.
  ["crypto", ["setEngine"]],
  // It takes the end of the pipe to the parent, and what comes in there acts on `process`.
  ["child_process", ["_forkChild"]],
  // `kill` opens the debugger, `getBuiltinModule` hands out each module, `mainModule` loads files, `dlopen` and the bindings are native code, and
  // the active handles, the listeners and `domain` are objects of other modules.
  ["process", ["_debugProcess", "_events", "_getActiveHandles", "_getActiveRequests", "_kill", "_linkedBinding", "binding", "dlopen", "domain", "getBuiltinModule", "kill", "listeners", "mainModule", "rawListeners"]],
  // With no isolation it loads files in this process. `mock.module` changes what a module loaded later is. A file of
  // snapshots is run as code, in a context out of which an error of `import()` leads.
  ["test", ["run", "snapshot"]],
  // Each request takes the options of this agent.
  ["https", ["globalAgent"]],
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

/** Functions whose options can name a file of native code (`clientCertEngine`): only a call with options written out is looked through. */
const TAKES_OPTIONS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["http2", new Set(["connect", "createSecureServer"])],
  ["https", new Set(["Agent", "Server", "createServer", "get", "request"])],
  ["tls", new Set(["SecureContext", "Server", "TLSSocket", "connect", "createSecureContext", "createSecurePair", "createServer"])],
])
/** The names of those options. */
export const ENGINE_OPTIONS: ReadonlySet<string> = new Set(["clientCertEngine", "privateKeyEngine"])
/** It is a module of Node. Its whole object is followed: what is not a member of the list, read where the object is named, counts. This goes for
 * each module, for the loader reads the public object of some: with another `readFileSync` of `fs` an `import()` gives other code. */
export const isOfNode = (specifier: string): boolean => nameInNode(specifier) !== undefined
/** Members that are the whole object of another module. */
const IS_MODULE: ReadonlyMap<string, string> = new Map(
  ["dns.promises", "fs.promises", "path.posix", "path.win32", "path/posix.posix", "path/posix.win32", "path/win32.posix", "path/win32.win32", "readline.promises", "stream.promises", "timers.promises", "util.types", "sys.types"].map((member) => [
    member,
    `node:${member.replace(/^sys/, "util").replace(/^path\/\w+/, "path").replace(".", "/")}`,
  ]),
)
/** The module that the member of the module is, whole. */
export const moduleInside = (specifier: string, member: string): string | undefined => IS_MODULE.get(`${nameInNode(specifier)}.${member}`)

/** Whether `taken` out of the module `specifier` hands on something that counts. `onward`: the file hands it to other files itself, so
 * no name of it is looked at where it is used. A package and a file of the program do not count here. */
export function handsOutLoader(specifier: string, taken: Taken, onward = false): boolean {
  const name = nameInNode(specifier)
  // `data:text/javascript,…` is code nobody read; `file:`, `https:` and `bun:` are not looked at.
  if (name === undefined) return /^[a-z][a-z0-9+.-]*:/i.test(specifier)
  if (!HARMLESS_EXPORTS.has(name)) return true
  const whole = WHOLLY.has(name) || onward
  if (taken === "all" || taken === "namespace") return whole
  return taken.some((member) => (member === "default" ? whole : !isHarmless(name, member) || (onward && (TAKES_OPTIONS.get(name)?.has(member) === true || IS_MODULE.has(`${name}.${member}`)))))
}

const isHarmless = (name: string, member: string): boolean => HARMLESS_EXPORTS.get(name)?.has(member) === true
/** Members of the functions of `node:test` and of `mock` that are no exports. */
const OF_TEST: ReadonlySet<string> = new Set(["fn", "getter", "method", "only", "property", "reset", "restoreAll", "setter", "skip", "timers", "todo"])
/** Functions of an emitter that give the emitter back, and give it to a listener as `this`. */
const GIVES_ITSELF: ReadonlySet<string> = new Set(["addListener", "off", "on", "once", "prependListener", "prependOnceListener", "removeAllListeners", "removeListener", "setMaxListeners"])
/** Members of `process` that a program may write: they hold a number or a text. */
export const WRITABLE: ReadonlySet<string> = new Set(["exitCode", "title"])

/** What a member read off the whole object of a module of Node is: `free`; the `whole` object again; a function that gives the object it
 * `returns`; one that takes `options`; or it `counts`: it is not in the list. */
export function memberOfNode(specifier: string, member: string): "free" | "whole" | "returns" | "options" | "counts" {
  const name = nameInNode(specifier) ?? ""
  if (member === "default" || (name === "test" && ["it", "mock", "test"].includes(member))) return "whole"
  if (name === "process" && GIVES_ITSELF.has(member)) return "returns"
  if (TAKES_OPTIONS.get(name)?.has(member) === true) return "options"
  return isHarmless(name, member) || (name === "test" && OF_TEST.has(member)) ? "free" : "counts"
}

/** The module `specifier` is a debugger, or can do what one does. */
export const isDebugger = (specifier: string): boolean => DEBUGS.has(nameInNode(specifier) ?? "")
/** The module starts another process or thread. What runs there can open the debugger of this one, and names nothing of the project (T-P6-521). */
export const startsCode = (specifier: string): boolean => ["child_process", "cluster", "worker_threads"].includes(nameInNode(specifier) ?? "")
/** Whether the text of a file can name one, or send the signal that opens it: a cheap question before the code is read. A backslash can write any letter. */
export const mayNameDebugger = (text: string): boolean => /inspector|repl|ffi|kill|\\/.test(text)
/** The text of a program names one as a module, in quotes (T-P6-521). A text that hides the name is not followed: the condition of `unread-code.ts` names its place. */
export const namesDebugger = (code: string): boolean => [...code.matchAll(/(["'`])((?:node:)?[a-z/]+)\1/g)].some(([, , name]) => isDebugger(name!))
/** The signal that opens the debugger of a process of Node: by its name, by its number on Linux, and by the one on macOS. */
export const OPENS_DEBUGGER: ReadonlySet<string> = new Set(["SIGUSR1", "10", "30"])

/** Whether the text of a file can name such an option. */
export const mayNameEngine = (text: string): boolean => /clientCertEngine|privateKeyEngine|\\/.test(text)

/** Members that say enough by their name, whatever the object is. */
export const LOADING_MEMBERS: ReadonlySet<string> = new Set(["_debugProcess", "_getActiveHandles", "_getActiveRequests", "_kill", "_linkedBinding", "createHook", "dlopen", "getBuiltinModule", "loadExtension", "mainModule", "promiseHooks", "setClientCertEngine", "setEngine", "setEngineKey", "setFlagsFromString"])
/** `binding` and `kill` of `process`, `require` of `module`, `addContext` of a server, which takes options for native code: a program has members with these names too, so one that it declares itself does not count. */
export const LOADING_MEMBERS_NOT_OF_PROGRAM: ReadonlySet<string> = new Set(["addContext", "binding", "kill", "require", "setSecureContext"])
/** `run` and `mock.module` of `node:test`: many a library has such names, so only those that `node:test` declares count. */
export const LOADING_MEMBERS_OF_TEST: ReadonlySet<string> = new Set(["module", "run"])
/** What `require` and `module` of a CommonJS file hand out that is no module and loads none. */
export const HARMLESS_OF_COMMONJS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["require", new Set(["resolve"])],
  ["module", new Set(["exports", "filename", "id", "isPreloading", "loaded", "path", "paths"])],
])

/** Somebody decided about the export, for the test that looks for a new one. */
export const isDecided = (name: string, member: string): boolean => WHOLLY.has(name) || isHarmless(name, member) || PARTLY.get(name)?.includes(member) === true
