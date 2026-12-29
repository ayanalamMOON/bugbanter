import pc from "picocolors";

import type { DiagnosticEvent } from "@bugbanter/diagnostic-schema";
import type { RenderedPersonalityResponse } from "@bugbanter/personality";

import { sanitizeTerminalText, wrapText } from "../formatting/index.js";

export interface TerminalRenderOptions {
  readonly color?: boolean;
  readonly quiet?: boolean;
  readonly width?: number;
}

export function renderDiagnosticTerminal(
  event: DiagnosticEvent,
  response: RenderedPersonalityResponse,
  options: TerminalRenderOptions = {},
): string {
  const useColor = options.color ?? false;
  const width = options.width ?? 80;
  const label = (text: string): string => (useColor ? pc.cyan(pc.bold(text)) : text);
  const warn = (text: string): string => (useColor ? pc.yellow(text) : text);
  const dim = (text: string): string => (useColor ? pc.dim(text) : text);

  const lines: string[] = [];
  const header = `[BugBanter] ${event.category} (${event.severity})`;
  lines.push(label(header));

  if (!options.quiet && response.banter) {
    for (const wrapped of wrapText(sanitizeTerminalText(response.banter), width)) {
      lines.push(`  ${wrapped}`);
    }
  }

  for (const wrapped of wrapText(
    sanitizeTerminalText(response.explanation),
    width - 2,
  )) {
    lines.push(`  ${warn("Why:")} ${wrapped}`);
  }

  if (event.suggestions.length > 0) {
    for (const suggestion of event.suggestions) {
      if (suggestion.description === response.explanation) {
        continue;
      }
      lines.push(`  ${dim("Hint:")} ${sanitizeTerminalText(suggestion.description)}`);
    }
  }

  if (response.downgraded && response.downgradeReason && !options.quiet) {
    lines.push(`  ${dim(`Note: ${response.downgradeReason}`)}`);
  }

  return lines.join("\n");
}
