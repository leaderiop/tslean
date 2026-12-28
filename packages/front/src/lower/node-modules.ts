/** Which modules of Node run a text or load a file inside the process, and so reach the state of every module of the program without
 * naming it (T-P6-522, EL-COMP-005 §2.1). Each was tried on Node 22.22.0 and 26.13.0: does it, given only a text or a path, change
 * an object that a loaded module holds, or what a module loaded later is? A module that does not stand here is refused as unknown. */

/** `free`: only these exports do not; one that a later Node adds is refused. `runs`: only these exports do, and the members of the same name. */
interface RunsCode {
  readonly free?: readonly string[]
  readonly runs?: readonly string[]
  readonly why: string
}

const RUNS_CODE: ReadonlyMap<string, RunsCode> = new Map<string, RunsCode>([
  ["child_process", { free: [], why: "the child opens the debugger of its parent by a signal, attaches and stops it" }],
  ["cluster", { free: ["isMaster", "isPrimary", "isWorker", "worker"], why: "as `child_process`" }],
  ["crypto", { runs: ["setEngine"], why: "`setEngine` loads native code" }],
  ["ffi", { free: [], why: "it calls native code and writes any address" }],
  ["inspector", { free: ["close", "console", "url", "waitForDebugger"], why: "`Runtime.evaluate` of a session runs a text; `open` lets another process do so" }],
  ["inspector/promises", { free: ["close", "console", "url", "waitForDebugger"], why: "as `inspector`" }],
  ["module", { free: ["SourceMap", "builtinModules", "constants", "enableCompileCache", "findPackageJSON", "findSourceMap", "flushCompileCache", "getCompileCacheDir", "getSourceMapsSupport", "isBuiltin", "setSourceMapsSupport", "stripTypeScriptTypes", "syncBuiltinESMExports"], why: "`createRequire` and `_load` hand out a loaded module; `register` and `registerHooks` change what a module loaded later is" }],
  ["process", { runs: ["_debugProcess", "_linkedBinding", "binding", "dlopen", "getBuiltinModule", "kill", "mainModule"], why: "`kill` and `_debugProcess` open the debugger, `getBuiltinModule` hands out each of these modules, `mainModule` loads files, `dlopen` and the bindings are native code" }],
  ["repl", { free: ["builtinModules"], why: "it runs what it reads" }],
  ["sqlite", { runs: ["loadExtension"], why: "`loadExtension` loads native code" }],
  ["test", { runs: ["run"], why: "`run` with no isolation loads files in this process, and `mock.module` changes what a module loaded later is" }],
  ["vm", { free: ["constants", "isContext", "measureMemory"], why: "it runs a text" }],
  ["worker_threads", { free: ["BroadcastChannel", "MessageChannel", "MessagePort", "SHARE_ENV", "getEnvironmentData", "isInternalThread", "isMainThread", "isMarkedAsUntransferable", "markAsUncloneable", "markAsUntransferable", "locks", "moveMessagePortToContext", "parentPort", "postMessageToThread", "receiveMessageOnPort", "resourceLimits", "setEnvironmentData", "threadId", "threadName", "workerData"], why: "a `Worker` runs a text or a file and attaches the debugger to the main thread" }],
])

/** Those that change more than state: a debugger replaces the locals of a running function, a constant that is a number and, on Node 22,
 * the code of a function; native code can write any address. A program that takes one is refused whole. */
const DEBUGS: ReadonlySet<string> = new Set(["ffi", "inspector", "inspector/promises", "repl"])

/** Those that do not. `wasi` gives its code only what the program imports into it. `timers` refuses a text. What
 * `v8.deserialize` gives is a copy, and `v8.queryObjects` gives a count or texts. `fs` can write a source file, and a program is taken to
 * be the files that were read. */
const NO_CODE: ReadonlySet<string> = new Set([
  ..."_http_agent _http_client _http_common _http_incoming _http_outgoing _http_server _tls_common _tls_wrap".split(" "),
  ..."_stream_duplex _stream_passthrough _stream_readable _stream_transform _stream_wrap _stream_writable".split(" "),
  ..."assert assert/strict async_hooks buffer console constants dgram diagnostics_channel dns dns/promises domain".split(" "),
  ..."events fs fs/promises http http2 https net os path path/posix path/win32 perf_hooks punycode querystring readline readline/promises".split(" "),
  ..."sea stream stream/consumers stream/promises stream/web string_decoder sys test/reporters timers timers/promises tls trace_events tty".split(" "),
  ..."url util util/types v8 wasi zlib".split(" "),
])
/** Node has these under `node:` only: without it the name is one of a package. */
const PREFIX_ONLY: ReadonlySet<string> = new Set(["ffi", "sea", "sqlite", "test", "test/reporters"])

/** What is taken out of a module: some exports by name, its namespace (a member of it is judged where its name stands), or every name of
 * it under names of the file (`export * from`), which nobody judges again. */
export type Taken = readonly string[] | "namespace" | "all"

/** Whether `taken` out of the module `specifier` hands on something that runs a text or loads a file. A package and a file of the program
 * do not count here. */
export function handsOutLoader(specifier: string, taken: Taken): boolean {
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(specifier)?.[1]?.toLowerCase()
  // `data:text/javascript,…` is code nobody read; `file:`, `https:` and `bun:` are not looked at.
  if (scheme !== undefined && scheme !== "node") return true
  const name = scheme === undefined ? specifier : specifier.slice("node:".length)
  if (scheme === undefined && (PREFIX_ONLY.has(name) || (!RUNS_CODE.has(name) && !NO_CODE.has(name)))) return false
  if (NO_CODE.has(name)) return false
  const row = RUNS_CODE.get(name)
  if (row === undefined) return true
  if (taken === "all") return true
  if (taken === "namespace") return row.runs === undefined
  return taken.some((member) => (row.runs !== undefined ? row.runs.includes(member) : member === "default" || !row.free!.includes(member)))
}

/** The module `specifier` is a debugger, or can do what one does. */
export const isDebugger = (specifier: string): boolean => (specifier.startsWith("node:") ? DEBUGS.has(specifier.slice("node:".length)) : !PREFIX_ONLY.has(specifier) && DEBUGS.has(specifier))
/** Whether a text that names no such module can hold one: a cheap question before the code is read. */
export const mayNameDebugger = (text: string): boolean => /inspector|repl|ffi/.test(text)

/** Members that say enough by their name, whatever the object is. */
export const LOADING_MEMBERS: ReadonlySet<string> = new Set(["_debugProcess", "_linkedBinding", "dlopen", "getBuiltinModule", "loadExtension", "mainModule", "setEngine"])
/** `process.binding`, `process.kill` and `module.require`: a program has members with these names too, so one that it declares itself does not count. */
export const LOADING_MEMBERS_NOT_OF_PROGRAM: ReadonlySet<string> = new Set(["binding", "kill", "require"])
/** `run` and `mock.module` of `node:test`: many a library has such names, so only those that `node:test` declares count. */
export const LOADING_MEMBERS_OF_TEST: ReadonlySet<string> = new Set(["module", "run"])
/** What `require` and `module` of a CommonJS file hand out that is no module and loads none. */
export const HARMLESS_OF_COMMONJS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["require", new Set(["resolve"])],
  ["module", new Set(["exports", "filename", "id", "isPreloading", "loaded", "path", "paths"])],
])

/** What a module of Node with a row says of itself, for the tests. */
export const nodeModuleRows = (): readonly { readonly name: string; readonly why: string }[] => [...RUNS_CODE].map(([name, { why }]) => ({ name, why }))
export const decidedNodeModule = (name: string): boolean => RUNS_CODE.has(name) || NO_CODE.has(name)
