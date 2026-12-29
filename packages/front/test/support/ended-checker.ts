import { startCheckersWith } from "../../src/tsapi.ts"
import type { CheckerProcess } from "../../src/tsapi.ts"

export type Signal = "SIGTERM" | "SIGINT" | "SIGHUP" | "SIGKILL"

/** T-P6-578: what the client of the TypeScript package keeps private. `child` is the process it started itself. */
interface Channel {
  readonly child: { readonly pid?: number; kill(signal?: Signal): boolean; once(event: "exit", heard: (code: number | null, signal: Signal | null) => void): unknown }
  writeTuple(type: number, method: { toString(): string }, payload: unknown): void
}
export const channelOf = (process: CheckerProcess): Channel => (process.client as unknown as { readonly channel: Channel }).channel

const REQUEST = 1
/** Blocks this thread, so a child that ended meanwhile is not reaped: its number is still its own. */
export const nap = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

/** The names of the questions that `process` is asked from here on. `before` is called ahead of each. */
export function questionsOf(process: CheckerProcess, before: (count: number) => void = () => {}): string[] {
  const channel = channelOf(process)
  const write = channel.writeTuple.bind(channel)
  const asked: string[] = []
  channel.writeTuple = (type, method, payload) => {
    if (type === REQUEST) {
      asked.push(method.toString())
      before(asked.length)
    }
    write(type, method, payload)
  }
  return asked
}

/** `use`, with the checker process number `which` that it starts ended by `signal` ahead of its question number `at`. The signal goes to the
 * child that was started here, through its handle. Without `at` nothing is ended. Gives the questions that each process was asked. */
export async function withCheckerEnded(use: () => unknown, signal?: Signal, at?: number, which = 0): Promise<string[][]> {
  const asked: string[][] = []
  startCheckersWith((_cwd, start) => {
    const process = start()
    const number = asked.length
    asked.push(
      questionsOf(process, (count) => {
        if (signal === undefined || count !== at || number !== which) return
        channelOf(process).child.kill(signal)
        nap(50)
      }),
    )
    return process
  })
  try {
    await use()
  } finally {
    startCheckersWith(undefined)
  }
  return asked
}

/** The number of the last question whose answer a run uses: what comes after it only ends the process. */
export const lastThatMatters = (asked: readonly string[]): number => asked.findLastIndex((method) => method !== "echo" && method !== "release") + 1
