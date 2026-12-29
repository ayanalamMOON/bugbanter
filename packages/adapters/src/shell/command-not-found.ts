import { createHash } from "node:crypto";

import {
  validateDiagnosticEvent,
  type DiagnosticEvent,
} from "@bugbanter/diagnostic-schema";

import type {
  AdapterContext,
  AdapterInput,
  DiagnosticAdapterContract,
} from "../api/index.js";

export type SupportedShell = "bash" | "zsh" | "fish" | "powershell" | "cmd" | "sh" | "unknown";

interface ShellMatch {
  readonly shell: SupportedShell;
  readonly command: string;
  readonly line: string;
  readonly code: string;
  readonly confidence: number;
}

const SHELL_PATTERNS: readonly {
  readonly shell: SupportedShell;
  readonly code: string;
  readonly confidence: number;
  readonly pattern: RegExp;
  readonly extractCommand: (match: RegExpMatchArray) => string | undefined;
}[] = [
  {
    shell: "bash",
    code: "SHELL_COMMAND_NOT_FOUND",
    confidence: 0.96,
    pattern: /^(?:bash|\/[^\s:]*\/bash):(?: line \d+:)?\s*([^\s:]+):\s*command not found\s*$/,
    extractCommand: (match) => match[1],
  },
  {
    shell: "sh",
    code: "SHELL_COMMAND_NOT_FOUND",
    confidence: 0.94,
    pattern: /^(?:sh|dash|ash|\/[^\s:]*\/(?:sh|dash|ash)):(?:\s*\d+:)?\s*([^\s:]+):\s*(?:command )?not found\s*$/,
    extractCommand: (match) => match[1],
  },
  {
    shell: "zsh",
    code: "SHELL_COMMAND_NOT_FOUND",
    confidence: 0.96,
    pattern: /^(?:zsh|\/[^\s:]*\/zsh):(?:\d+:)?\s*command not found:\s*([^\s]+)\s*$/,
    extractCommand: (match) => match[1],
  },
  {
    shell: "fish",
    code: "SHELL_COMMAND_NOT_FOUND",
    confidence: 0.96,
    pattern: /^fish:\s*Unknown command(?::\s*([^\s'"]+)|\s+'([^']+)'|\s+"([^"]+)")\s*$/,
    extractCommand: (match) => match[1] ?? match[2] ?? match[3],
  },
  {
    shell: "powershell",
    code: "PS_COMMAND_NOT_FOUND",
    confidence: 0.95,
    pattern: /^([^:]+?)\s*:\s*The term '([^']+)' is not recognized as the name of a cmdlet, function, script file, or operable program\.?/i,
    extractCommand: (match) => match[2] ?? match[1]?.trim(),
  },
  {
    shell: "cmd",
    code: "CMD_COMMAND_NOT_FOUND",
    confidence: 0.94,
    pattern: /^'([^']+)' is not recognized as an internal or external command,?/i,
    extractCommand: (match) => match[1],
  },
];

function stripAnsi(value: string): string {
  // Remove standard ANSI CSI escape sequences so terminal styling does not break detection.
  // eslint-disable-next-line no-control-regex
  return value.replace(/\u001B\[[0-?]*[ -/]*[@-~]/g, "");
}

function buildFingerprint(shell: string, command: string): string {
  const digest = createHash("sha256")
    .update(`shell-command-not-found|${shell}|${command.toLowerCase()}`)
    .digest("hex")
    .slice(0, 16);
  return `shell-cnf:${shell}:${digest}`;
}

function matchShellCommandNotFoundLine(rawLine: string): ShellMatch | undefined {
  const line = stripAnsi(rawLine).trim();
  if (!line) {
    return undefined;
  }

  for (const entry of SHELL_PATTERNS) {
    const match = line.match(entry.pattern);
    if (!match) {
      continue;
    }
    const command = entry.extractCommand(match)?.trim();
    if (!command) {
      continue;
    }
    return {
      shell: entry.shell,
      command,
      line,
      code: entry.code,
      confidence: entry.confidence,
    };
  }
  return undefined;
}

export function extractShellCommandNotFoundMatches(text: string): ShellMatch[] {
  const matches: ShellMatch[] = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const matched = matchShellCommandNotFoundLine(line);
    if (matched) {
      matches.push(matched);
    }
  }
  return matches;
}

export interface CommandNotFoundEventParams {
  readonly command: string;
  readonly shell?: SupportedShell;
  readonly originalMessage: string;
  readonly code?: string;
  readonly timestamp?: string;
  readonly exitCode?: number | null;
  readonly signal?: string | null;
  readonly confidence?: number;
  readonly provenance?: "native-code" | "rule" | "heuristic" | "unknown";
  readonly raw?: Record<string, unknown>;
}

export function createCommandNotFoundEvent(
  params: CommandNotFoundEventParams,
): DiagnosticEvent {
  const shell = params.shell ?? "unknown";
  const timestamp = params.timestamp ?? new Date().toISOString();
  const fingerprint = buildFingerprint(shell, params.command);
  const id = `${fingerprint}:${timestamp}`;

  return validateDiagnosticEvent({
    schemaVersion: "1.0",
    id,
    fingerprint,
    timestamp,
    source: {
      adapter: "shell-command-not-found",
      sourceKind: "shell",
      toolName: shell === "unknown" ? "shell" : shell,
      ecosystem: "shell",
    },
    original: {
      message: params.originalMessage,
      code: params.code ?? "SHELL_COMMAND_NOT_FOUND",
    },
    severity: "error",
    category: "build-shell-config",
    related: [],
    suggestions: [
      {
        description: `Verify that "${params.command}" is spelled correctly and available on your PATH.`,
        confidence: 0.9,
        provenance: "rule",
      },
    ],
    classification: {
      confidence: params.confidence ?? 0.95,
      provenance: params.provenance ?? "rule",
    },
    raw: {
      missingCommand: params.command,
      shell,
      exitCode: params.exitCode ?? undefined,
      signal: params.signal ?? undefined,
      ...params.raw,
    },
  });
}

export const shellCommandNotFoundAdapter: DiagnosticAdapterContract = {
  id: "shell-command-not-found",
  sourceKind: "shell",
  supportedTools: ["bash", "sh", "zsh", "fish", "powershell", "pwsh", "cmd"],

  detect(input: AdapterInput, context: AdapterContext): boolean {
    if (input.text && extractShellCommandNotFoundMatches(input.text).length > 0) {
      return true;
    }
    if (context.command && context.exitCode === 127) {
      return true;
    }
    return false;
  },

  parse(input: AdapterInput, context: AdapterContext): DiagnosticEvent[] {
    const matches = extractShellCommandNotFoundMatches(input.text);
    if (matches.length > 0) {
      return matches.map((match) =>
        createCommandNotFoundEvent({
          command: match.command,
          shell: match.shell,
          originalMessage: match.line,
          code: match.code,
          timestamp: context.timestamp,
          exitCode: context.exitCode,
          signal: context.signal,
          confidence: match.confidence,
          provenance: "rule",
        }),
      );
    }

    if (context.command && context.exitCode === 127) {
      return [
        createCommandNotFoundEvent({
          command: context.command,
          shell: "unknown",
          originalMessage:
            input.text.trim() || `${context.command}: command not found (exit code 127)`,
          code: "ENOENT",
          timestamp: context.timestamp,
          exitCode: context.exitCode,
          signal: context.signal,
          confidence: 0.9,
          provenance: "native-code",
        }),
      ];
    }

    return [];
  },
};
