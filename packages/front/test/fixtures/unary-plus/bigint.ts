// T-P6-30: `+b` on a bigint throws a TypeError in JavaScript (ECMA-262 §7.1.4 ToNumber); TypeScript reports TS2736, and
// the lowering refuses it on its own (this file is extracted from a separate tsconfig that tolerates the type error).

export const plusBig = (b: bigint): number => +b
