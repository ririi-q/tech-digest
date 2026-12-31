type Value = string | number | false | null | undefined | Value[];
const text = (v: Value): string => (Array.isArray(v) ? v.map(text).join('') : String(v || (v === 0 ? 0 : '')));

export const html = (parts: TemplateStringsArray, ...values: Value[]) => parts.map((p, i) => p.replace(/\n\s*/g, '') + text(values[i])).join('');
