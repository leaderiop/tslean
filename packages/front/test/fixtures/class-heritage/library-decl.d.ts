// T-P6-06: a class declared in a declaration file (as a library's are): not a class of the program. It is written without
// `declare` (implicit in a declaration file), so only the file's kind tells it from a program class.
export class LibraryBase {
  readonly id: number
}

/** A library's error class: its constructor's code is the library's, not the program's. */
export class LibraryError extends Error {}
