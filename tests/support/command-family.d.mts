/** See command-family.mjs. */
export declare const MARK: string

/** The processes of a machine: what `/proc/<pid>/<name>` holds (it throws when there is none), a signal to one, and the time between two looks. */
export interface System {
  readonly pids: () => readonly number[]
  readonly read: (pid: number, name: string) => string
  readonly signal: (pid: number, name: string) => void
  readonly pause: () => void
}
export interface Ended {
  readonly count: number
  readonly left: readonly number[]
  readonly unknown: readonly number[]
}
export declare function endFamily(mark: string, system?: System): Ended
export declare function wordsOf(ended: Ended, own?: number): string
