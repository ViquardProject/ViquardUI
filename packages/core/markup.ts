/** HTML text and double-quoted attribute values. */
export function escape(text: string) {
  return text.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
}
