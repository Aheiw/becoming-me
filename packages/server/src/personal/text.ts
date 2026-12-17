/**
 * Slice text at UTF-16 offsets without producing half of a surrogate pair.
 * If a boundary falls inside a supplementary code point, expand the slice to
 * include the complete code point so source excerpts remain valid Unicode.
 */
export function safeTextSlice(text: string, start: number, end: number): string {
  let safeStart = Math.max(0, Math.min(text.length, Math.trunc(start)))
  let safeEnd = Math.max(safeStart, Math.min(text.length, Math.trunc(end)))

  if (
    safeStart > 0 &&
    safeStart < text.length &&
    text.charCodeAt(safeStart) >= 0xdc00 &&
    text.charCodeAt(safeStart) <= 0xdfff &&
    text.charCodeAt(safeStart - 1) >= 0xd800 &&
    text.charCodeAt(safeStart - 1) <= 0xdbff
  ) safeStart--

  if (
    safeEnd > 0 &&
    safeEnd < text.length &&
    text.charCodeAt(safeEnd - 1) >= 0xd800 &&
    text.charCodeAt(safeEnd - 1) <= 0xdbff &&
    text.charCodeAt(safeEnd) >= 0xdc00 &&
    text.charCodeAt(safeEnd) <= 0xdfff
  ) safeEnd++

  return text.slice(safeStart, safeEnd)
}
