// The host's scheduling globals (a Node or DOM project declares them in its `@types`): the async adapter refuses them by
// name (TSL-E407), never as an unresolved identifier.
declare function setTimeout(callback: () => void, ms: number): number
declare function queueMicrotask(callback: () => void): void
