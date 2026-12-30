/**
 * The end of a script that others wait for while it prints, as a runner with workers or one that watches its command (T-P6-714, T-P6-723). `process.exit` throws away what a late
 * reader has not taken yet. Every other script imports `./handed-over.mjs`: it writes a line only when it is taken, and answers nothing until then.
 */

/** Resolves when both outputs have been taken. A reader that is gone ends this process with an error instead, as it does while the script prints. */
export const outputTaken = () => Promise.all([process.stdout, process.stderr].map((stream) => new Promise((done) => stream.write("", () => done()))))

/** Ends this process with `code` once its output has been taken. Never resolves. */
export async function endWith(code) {
  await outputTaken()
  process.exit(code)
}
