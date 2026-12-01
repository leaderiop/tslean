// T-P6-35: the generic `m` and a user declaration `m__num` live in this module; `m` is called at `number` only from
// cross-use.ts. The instance id `v:<this module>#m__num` is the user's, whatever module the call is in.
export function m<T>(x: T): T {
  return x
}

export function m__num(): number {
  return 3
}
