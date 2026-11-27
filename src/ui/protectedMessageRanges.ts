import type { ProtectedRange } from './protectedMessageValidation.js';

/**
 * Find protected values in an LF-normalised message. Offsets are JavaScript
 * UTF-16 offsets into the exact string passed to this function.
 *
 * Labels must appear at the beginning of a line, followed by ':' or '='.
 * Their value ends at the end of that line. A salutation ends at its first
 * comma or the end of its line. These patterns cannot identify every personal
 * detail in arbitrary prose; structured source ranges are needed for that.
 */
export function extractProtectedRanges(message: string): ProtectedRange[] {
  const ranges: ProtectedRange[] = [];
  const patterns: Array<{ expression: RegExp; capture?: number }> = [
    {
      expression: /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}[/.]\d{4})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?\b/gi,
    },
    { expression: /\b[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?)+\b/gi },
    { expression: /\bDear[ \t]+([^\r\n,]+,?)/gi, capture: 1 },
    { expression: /\bPEX[ \t]+(\d+(?:[ \t-]+\d+)*)\b/gi, capture: 1 },
    { expression: /\b\d{1,2}(?:st|nd|rd|th)?[ \t]+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[ \t]+\d{4}\b/gi },
    { expression: /(?:£|\bGBP[ \t]*)\d[\d,]*(?:\.\d{1,2})?\b/gi },
  ];

  for (const { expression, capture } of patterns) {
    for (const match of message.matchAll(expression)) {
      const value = capture === undefined ? match[0] : match[capture];
      // Captured values in these patterns always finish the full match.
      const start = match.index + match[0].length - value.length;
      ranges.push({ start, end: start + value.length });
    }
  }

  // Normalise labels so both "passport number" and "passportNumber" work.
  const sensitiveLabel = /^(?:(?:(?:applicant|customer|previous|former|maiden|birth|full|given|first|middle|last|family|staff|user|referee|countersignatory|parent|mother|father|grandparent|grandmother|grandfather)(?:'s)?\s+)*(?:name|surname)|(?:contact|contact details|email(?: address)?|e ?mail|phone(?: number)?|telephone(?: number)?|mobile(?: number)?)|(?:(?:(?:home|postal|delivery|residential|passport office|application specific passport office|contact)\s+)?address(?: line\s*\d+)?|postcode|postal code)|(?:(?:application|passport|referee|countersignatory|payment|transaction|allocation|naturalisation certificate|certificate)\s+(?:reference|ref|id|number|details|amount|allocation|issue date|expiry date))|(?:(?:staff|user)\s+(?:id|number))|(?:payment|amount|allocation)|(?:countersignatory|parent|mother|father|grandparent|grandmother|grandfather)(?:'s)?\s+(?:details|personal details))$/i;
  const labelledField = /^[ \t]*([A-Za-z][A-Za-z0-9 '’_-]*?)[ \t]*[:=][ \t]*([^\r\n]*\S)[ \t]*$/gm;
  for (const match of message.matchAll(labelledField)) {
    const label = match[1]
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .replace(/’/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
    if (!sensitiveLabel.test(label)) continue;
    const value = match[2];
    let start = match.index + match[0].lastIndexOf(value);
    // Keep the PEX prefix editable, including in labelled references.
    const pexPrefix = /^PEX[ \t]+(?=\d)/i.exec(value);
    if (pexPrefix) start += pexPrefix[0].length;
    ranges.push({ start, end: start + value.length - (pexPrefix?.[0].length || 0) });
  }

  // Protect the complete link when it contains an identifiable reference.
  const urls = /https?:\/\/[^\s<>"']+/gi;
  for (const match of message.matchAll(urls)) {
    if (/(?:\bpex(?:\d|%20|[+_-])|(?:application|referee|payment|passport|reference|ref|id)(?:=|%3d|\/|%2f|:|%3a|[-_]))/i.test(match[0])) {
      ranges.push({ start: match.index, end: match.index + match[0].length });
    }
  }

  ranges.sort((first, second) => first.start - second.start || first.end - second.end);
  const merged: ProtectedRange[] = [];
  for (const range of ranges) {
    const previous = merged[merged.length - 1];
    if (previous && range.start < previous.end) previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}
