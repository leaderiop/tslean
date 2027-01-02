/** What the text of a declaration file says of it without its tree (T-P6-881). The checker needs 230 ms to hand over the trees of the files that Effect loads, and Node 12 to
 * read their texts. */

const SPACE = String.raw`(?:\s|/\*(?:[^*]|\*(?!/))*\*/|//[^\n\r\u2028\u2029]*(?:[\n\r\u2028\u2029]|$))*`

/** The first words after the comments make the file a module. Not every import and export does: `import a = b.c` and `export as namespace a` make none. */
const IS_MODULE = new RegExp(
  String.raw`^\uFEFF?${SPACE}(?:export${SPACE}(?:[{*]|(?:default|declare|abstract|type|interface|class|function|const|let|var|enum|namespace)\b)|import\b${SPACE}(?:[{*"']|type\s*[{*]|[A-Za-z_$][\w$]*\s*(?:,|from\b)))`,
)
/** What can be a `declare global` or a `declare module "x"`, also where it stands in a comment or in a string. An escape can write any name. */
const MAY_ADD = new RegExp(String.raw`\bglobal\b${SPACE}[{.]|\b(?:declare|module|namespace)\b${SPACE}global\b|\bmodule\b${SPACE}["']|\\u`)

/** True: the file is a module and adds nothing to the global scope or to another module. False: its tree has to say it. */
export const surelyAddsNothing = (text: string): boolean => IS_MODULE.test(text) && !MAY_ADD.test(text)
