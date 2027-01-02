/** What the text of a declaration file says of it without its tree (T-P6-881). The checker needs 230 ms to hand over the trees of the files that Effect loads, and Node 12 to
 * read their texts. */

const SPACE = String.raw`(?:\s|/\*(?:[^*]|\*(?!/))*\*/|//[^\n\r\u2028\u2029]*(?:[\n\r\u2028\u2029]|$))*`

/** No name of a declaration. */
const RESERVED = "(?:break|case|catch|class|const|continue|debugger|default|delete|do|else|enum|export|extends|false|finally|for|function|if|import|in|instanceof|new|null|return|super|switch|this|throw|true|try|typeof|var|void|while|with)"
/** TypeScript wants these words on one line; else there is no declaration for the `export` to be at, and the file is a script. */
const DECLARATION = String.raw`(?:declare[ \t]+)?(?:(?:(?:abstract[ \t]+)?class|function|const|let|var|enum)\b|(?:interface|type|namespace)[ \t]+(?!${RESERVED}\b)[A-Za-z_$])`

/** The first words after the comments make the file a module. Not every import and export does: `import a = b.c` and `export as namespace a` make none. */
const IS_MODULE = new RegExp(
  String.raw`^\uFEFF?${SPACE}(?:export${SPACE}(?:[{*]|default\b|type[ \t]*[{*]|${DECLARATION})|import\b${SPACE}(?:[{*"']|type\s*[{*]|[A-Za-z_$][\w$]*\s*(?:,|from\b)))`,
)
/** What can be a `declare global` or a `declare module "x"`, also where it stands in a comment or in a string. A comment behind one of the words is not read: to its end is to the
 * end of the file, for each such word. An escape can write any name, and U+0085 and U+200B are a space for TypeScript and none for `\s`. */
const MAY_ADD = /\bglobal\b\s*[{./]|\b(?:declare|module|namespace)\b\s*(?:global\b|\/)|\bmodule\b\s*["']|\\u|[\u0085\u200b]/

/** True: the file is a module and adds nothing to the global scope or to another module. False: its tree has to say it. */
export const surelyAddsNothing = (text: string): boolean => IS_MODULE.test(text) && !MAY_ADD.test(text)
