// T-P6-58, the refused side: a computed `Math` member call that is not a literal-union key over modelled rows. Each
// stays `TSL-E213`, the code such a call had before T-P6-58 (`extractProgram` lowers past the checker errors).

export type Rounding = "trunc" | "floor"

// Refused: the key type is `string`.
export function byString(value: number, method: string): number {
  // @ts-expect-error -- a `string` key on `Math` (TS7053)
  return Math[method](value)
}

// Refused: a member without a modelled row (`Math.random` reads host state; `Math.sqrt` has no form).
export function withRandom(value: number, method: "trunc" | "random"): number {
  return Math[method](value)
}

export function withSqrt(value: number, method: "sqrt" | "floor"): number {
  return Math[method](value)
}

// Refused: a modelled row whose form does not admit the call (`Math.trunc` takes one argument).
export function noArgument(method: Rounding): number {
  // @ts-expect-error -- `Math.trunc` expects an argument (TS2554)
  return Math[method]()
}

// Refused: an optional chain.
export function optionalCall(value: number, method: Rounding): number {
  return Math[method]?.(value)
}

// Refused: a constant key.
export function constantKey(value: number): number {
  return Math["trunc"](value)
}

// Refused: a key expression that is not a plain read.
function pick(): Rounding {
  return "floor"
}

export function keyedByCall(value: number): number {
  return Math[pick()](value)
}

// Not the global `Math`: a local of that name is an ordinary value, never this lowering.
export function shadowed(value: number, method: Rounding): number {
  const Math = { trunc: (x: number): number => x, floor: (x: number): number => x }
  return Math[method](value)
}

// Refused: a number-literal key names no `Math` function.
export function numericKey(value: number, k: 0 | 1): number {
  // @ts-expect-error -- `Math` has no numeric keys (TS7053)
  return Math[k](value)
}

// Refused: a string-literal member that is not a property name of the catalogue's grammar.
export function oddKey(value: number, k: "trunc" | "not a name"): number {
  // @ts-expect-error -- `Math` has no member "not a name" (TS7053)
  return Math[k](value)
}

// Not this lowering: `new` of a computed member (a `Math` function is not a constructor).
export function newKeyed(value: number, method: Rounding): number {
  // @ts-expect-error -- not constructable (TS2351)
  return new Math[method](value)
}

// Refused: a key expression the lowering refuses (its own refusal, reported once: never a second refusal of the match).
export function refusedKey(value: number, n: number): number {
  return Math[(n | 0) as unknown as Rounding](value)
}

// Not this lowering: a member `Math` does not declare, read by name (the checker resolves no symbol, so no origin).
export function undeclaredMember(value: number): number {
  // @ts-expect-error -- `Math` has no member `nope` (TS2339)
  return Math.nope(value)
}
