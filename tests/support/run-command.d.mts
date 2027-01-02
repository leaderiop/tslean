export declare const LIMIT_MS: number

/** The limit of a row that only waits for commands with `processorMs`. */
export declare const ROW_OF_COMMANDS_MS: number

export declare class CommandFailure extends Error {}

export interface CommandOptions {
  readonly cwd?: string | undefined
  readonly env?: Readonly<Record<string, string | undefined>>
  readonly input?: string | Uint8Array | undefined
  /** After this time the command and all that it started are killed; `LIMIT_MS` when it is not given. */
  readonly limitMs?: number | undefined
  /** In place of `limitMs`: they are killed when they have used so much time of the processor, or stood still for `stillMs`. */
  readonly processorMs?: number | undefined
  /** Beside `processorMs`; `LIMIT_MS` when it is not given. */
  readonly stillMs?: number | undefined
  readonly maxBuffer?: number
}

/** Runs `command` and answers how it ended by itself; it throws a `CommandFailure` when it did not. */
export declare function runCommand(command: string, args?: readonly string[], options?: CommandOptions): { readonly code: number; readonly stdout: string; readonly stderr: string }

/** The stdout of a command that has to end with exit code 0; any other end throws a `CommandFailure`. */
export declare function outputOf(command: string, args?: readonly string[], options?: CommandOptions): string
