/** What Node puts on the global object beside the built-ins of the language, 22.22.0 and 26.13.0, with and without flags (T-P6-533, EL-COMP-005 §2.1).
 *
 * The code of Node that loads a module uses the same classes as the program: with another `decode` of `TextDecoder.prototype` an `import()` reads
 * another text, and with another `href` of `URL.prototype` another file. Which of them it asks is no promise of Node, so a write to any counts. */
export const NODE_GLOBALS: ReadonlySet<string> = new Set([
  "AbortController", "AbortSignal", "Blob", "BroadcastChannel", "Buffer", "ByteLengthQueuingStrategy", "CloseEvent", "CompressionStream",
  "CountQueuingStrategy", "Crypto", "CryptoKey", "CustomEvent", "DOMException", "DecompressionStream", "ErrorEvent", "Event", "EventTarget", "File",
  "FormData", "Headers", "MessageChannel", "MessageEvent", "MessagePort", "Navigator", "Performance", "PerformanceEntry", "PerformanceMark",
  "PerformanceMeasure", "PerformanceObserver", "PerformanceObserverEntryList", "PerformanceResourceTiming", "QuotaExceededError",
  "ReadableByteStreamController", "ReadableStream", "ReadableStreamBYOBReader", "ReadableStreamBYOBRequest", "ReadableStreamDefaultController",
  "ReadableStreamDefaultReader", "Request", "Response", "Storage", "SubtleCrypto", "TextDecoder", "TextDecoderStream", "TextEncoder",
  "TextEncoderStream", "TransformStream", "TransformStreamDefaultController", "URL", "URLPattern", "URLSearchParams", "WebSocket", "WritableStream",
  "WritableStreamDefaultController", "WritableStreamDefaultWriter", "atob", "btoa", "clearImmediate", "clearInterval", "clearTimeout", "console",
  "crypto", "fetch", "localStorage", "navigator", "performance", "queueMicrotask", "sessionStorage", "setImmediate", "setInterval", "setTimeout",
  "structuredClone",
  // Under a flag.
  "EventSource", "Worker",
])
/** They are decided elsewhere: the global object under another name, and the module `node:process` (`node-modules.ts`). */
export const NODE_GLOBALS_ELSEWHERE: ReadonlySet<string> = new Set(["global", "process"])

/** Exports of Node that are one of them under another name. */
const EXPORTED_AS: ReadonlyMap<string, string> = new Map([["webcrypto", "crypto"]])
/** The global object of Node that a member with this name is, of a module of Node or of a value that nobody knows. */
export function nodeGlobal(name: string | undefined): string | undefined {
  const own = name === undefined ? undefined : (EXPORTED_AS.get(name) ?? name)
  return own !== undefined && NODE_GLOBALS.has(own) ? own : undefined
}
