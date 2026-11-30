// The host's scheduling globals (a Node or DOM project declares them in its `@types`): the async adapter refuses them by
// name (TSL-E407), never as an unresolved identifier.
declare function setTimeout(callback: () => void, ms: number): number
declare function queueMicrotask(callback: () => void): void
// An event target (a DOM project's `EventTarget`): the async adapter refuses its registrations and dispatch by member
// name (TSL-E407).
interface Emitter {
  addEventListener(name: string, listener: () => void): void
  removeEventListener(name: string, listener: () => void): void
  dispatchEvent(name: string): boolean
}
