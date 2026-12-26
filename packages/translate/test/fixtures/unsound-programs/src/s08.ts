// S8: a write in place on an array that cannot be extended or written
function sealed(): number[] { return Object.seal([1]) }
export function sealPush(): number { const o = Object.seal([1]); o.push(2); return o.length }
export function preventPush(): number { const o = Object.preventExtensions([1]); o.push(2); return o.length }
export function freezePush(): number { const o = Object.freeze([1]) as number[]; o.push(2); return o.length }
export function sealPop(): number { const o = Object.seal([1]); o.pop(); return o.length }
export function freezeSort(): number { const o = Object.freeze([2, 1]) as number[]; o.sort((a, b) => a - b); return o.length }
export function calledSeal(): number { const o = sealed(); o.push(2); return o.length }
export function loopSeal(): number { const o = Object.seal([0]); for (const x of [1, 2]) o.push(x); return o.length }
export function openPush(): number { const o = [1]; o.push(2); return o.length }
