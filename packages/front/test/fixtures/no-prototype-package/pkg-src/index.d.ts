/** One entry, `key=value`, in an object without a prototype, as `querystring.parse` of Node answers. */
export declare function parse(text: string): Record<string, string>
export declare function parseAny(text: string): unknown
export declare function count(text: string): number
export declare const defaults: Readonly<Record<string, string>>
