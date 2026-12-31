/** What a function reads after an `await` may have changed, unless nothing writes it. */
let steady = 1
let moved = 1
async function step(): Promise<number> {
  return 1
}
export async function readSteady(): Promise<number> {
  const n = await step()
  return n + steady
}
export async function readMoved(): Promise<number> {
  const n = await step()
  return n + moved
}
export function move(): void {
  moved = 2
}
