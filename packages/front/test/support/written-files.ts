import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { removeAtEnd } from "../../../../tests/support/removed-at-end.mjs"

/** A folder for the files of many rows, for a test that asks about many small programs (T-P6-851). The recorder of `scripts/test-record.mjs` stops a process at each call
 * that names a file, so a file that is made and removed for one row costs more than the question about it.
 *
 * A file is written only when its text is another one, and removed with the folder, when the calling test file ends. What an earlier row wrote is still there: the
 * next one names the files of its program, or writes files of the same names. Made at the top of a test file or of a `describe`; the folder is made with its first file. */
export class WrittenFiles {
  readonly #name: string
  #root: string | undefined
  readonly #texts = new Map<string, string>()
  constructor(name: string) {
    this.#name = name
    removeAtEnd(() => {
      const made = this.#root === undefined ? [] : [this.#root]
      this.#root = undefined
      this.#texts.clear()
      return made
    })
  }
  get root(): string {
    return (this.#root ??= mkdtempSync(join(tmpdir(), this.#name)))
  }
  write(name: string, text: string): void {
    if (this.#texts.get(name) === text) return
    const file = join(this.root, name)
    if (!this.#texts.has(name) && name.includes("/")) mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
    this.#texts.set(name, text)
  }
}
