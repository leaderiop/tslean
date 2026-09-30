// Top-level await: the module body resumes after `setup` has written.
const TA: { n: number } = { n: 1 }
async function setup(): Promise<void> {
  TA.n = 4
}
await setup()
export const taVal = (k: number): number => TA.n + k
