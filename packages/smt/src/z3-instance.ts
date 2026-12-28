import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { init, killThreads } from "z3-solver"

/** One instance of the solver's WebAssembly program, and its end (T-P6-470).
 *
 * `killThreads` of z3-solver is not an end. The runtime that Emscripten puts around the program waits for messages of its threads
 * (`Atomics.waitAsync(…).then(checkMailbox)`), nothing ever ends that wait, and through it the engine holds the instance with its memory
 * of up to 2 GiB. `checkMailbox` waits again until `pthread_self()` is 0, "no live pthread runtime". So the end says that, and wakes the
 * wait once more. For both it needs the exports and the memory, which only the program's own way to instantiate gives. */

type Z3Api = Awaited<ReturnType<typeof init>>

export interface Z3Instance {
  readonly api: Z3Api
  /** Ends the threads, and lets go of the memory. No check may be on its way. */
  end(): Promise<void>
}

/** What `end` calls of the program; the names are Emscripten's. */
interface PthreadExports {
  readonly pthread_self: () => number
  readonly _emscripten_thread_init: (self: number, isMain: number, isRuntime: number, canBlock: number, stackSize: number, profiling: number) => void
}

/** Compiled once for all instances of the process. */
let compiled: Promise<WebAssembly.Module> | undefined
const z3Program = (): Promise<WebAssembly.Module> => {
  const file = join(dirname(createRequire(import.meta.url).resolve("z3-solver")), "z3-built.wasm")
  return (compiled ??= WebAssembly.compile(new Uint8Array(readFileSync(file))).catch((error: unknown) => {
    compiled = undefined // not kept: the next instance tries again
    throw error
  }))
}

export async function startZ3(): Promise<Z3Instance> {
  let started: { readonly exports: PthreadExports; readonly memory: WebAssembly.Memory } | undefined
  const program = await z3Program()
  const api = await new Promise<Z3Api>((resolve, reject) => {
    init({
      instantiateWasm(imports: WebAssembly.Imports, receive: (instance: WebAssembly.Instance, program: WebAssembly.Module) => void): object {
        WebAssembly.instantiate(program, imports).then((instance) => {
          const memory = Object.values(imports).flatMap((module) => Object.values(module)).find((value) => value instanceof WebAssembly.Memory)
          if (memory === undefined) throw new Error("z3-solver: its program is not given a memory of its own")
          started = { exports: instance.exports as unknown as PthreadExports, memory }
          receive(instance, program)
        }).catch(reject)
        return {}
      },
    }).then(resolve, reject)
  })
  return {
    api,
    async end(): Promise<void> {
      await killThreads(api.em)
      if (started === undefined) return
      const { exports, memory } = started
      started = undefined
      const self = exports.pthread_self()
      exports._emscripten_thread_init(0, 0, 0, 0, 0, 0)
      Atomics.notify(new Int32Array(memory.buffer), self >> 2)
    },
  }
}
