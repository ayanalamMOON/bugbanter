export function sanitizeTerminalText(input: string): string {
  // Strip control characters except tab and newline to prevent untrusted escape sequences.
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "");
}

export function wrapText(text: string, width: number): string[] {
  const safeWidth = Math.max(20, width);
  const lines: string[] = [];
  for (const rawParagraph of text.split(/\r?\n/)) {
    const words = rawParagraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= safeWidth) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) {
      lines.push(current);
    }
  }
  return lines;
}
