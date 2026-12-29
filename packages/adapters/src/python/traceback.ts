import type { DiagnosticEvent, DiagnosticLocation } from "@bugbanter/diagnostic-schema";

import type { AdapterContext, AdapterInput } from "../api/index.js";
import {
  createPythonDiagnosticEvent,
  normalizePythonExceptionName,
  stripPythonTerminalEscapes,
} from "./common.js";

interface PythonFrame {
  readonly file: string;
  readonly line: number;
  readonly functionName?: string;
  readonly snippet?: string;
}

interface ExceptionLine {
  readonly type: string;
  readonly message: string;
  readonly lineIndex: number;
}

function stripFramePrefix(line: string): string {
  return line.replace(/^\s*\|\s?/, "").trimEnd();
}

function parseFrame(line: string): PythonFrame | undefined {
  const normalized = stripFramePrefix(line).trimStart();
  const match = normalized.match(/^File ["'](.+?)["'], line (\d+)(?:, in (.+))?$/);
  if (match) {
    return {
      file: match[1] ?? "<unknown>",
      line: Number(match[2]),
      functionName: match[3],
    };
  }

  const ipython = normalized.match(/^Cell In\[[^\]]+\], line (\d+)$/);
  if (ipython) {
    return {
      file: "<ipython-cell>",
      line: Number(ipython[1]),
    };
  }

  return undefined;
}

function parseExceptionLine(line: string, lineIndex: number): ExceptionLine | undefined {
  const normalized = stripFramePrefix(line).trim();
  const withMessage = normalized.match(/^([A-Za-z_][\w.]*(?:Error|Exception|Group|Interrupt|Exit|Warning|Failure)?):\s*(.*)$/);
  if (withMessage) {
    return {
      type: normalizePythonExceptionName(withMessage[1] ?? "") ?? "Exception",
      message: withMessage[2] ?? "",
      lineIndex,
    };
  }

  const withoutMessage = normalized.match(/^(KeyboardInterrupt|SystemExit|GeneratorExit|StopIteration|StopAsyncIteration|MemoryError)$/);
  if (withoutMessage) {
    return {
      type: withoutMessage[1] ?? "Exception",
      message: "",
      lineIndex,
    };
  }

  return undefined;
}

function syntaxCaretLocation(
  lines: readonly string[],
  exceptionLineIndex: number,
): { readonly column?: number; readonly endColumn?: number; readonly snippet?: string } {
  for (let index = exceptionLineIndex - 1; index >= Math.max(0, exceptionLineIndex - 5); index -= 1) {
    const candidate = stripFramePrefix(lines[index] ?? "");
    const nextLine = stripFramePrefix(lines[index + 1] ?? "");
    const nextCaret = nextLine.match(/^\s*([~^]+)/);
    if (nextCaret?.[1] && candidate.trim()) {
      const leading = nextLine.length - nextLine.trimStart().length;
      return {
        column: leading + 1,
        endColumn: leading + nextCaret[1].length + 1,
        snippet: candidate.trim(),
      };
    }

    const currentCaret = candidate.match(/^\s*([~^]+)/);
    if (currentCaret?.[1] && index > 0) {
      const code = stripFramePrefix(lines[index - 1] ?? "");
      const leading = candidate.length - candidate.trimStart().length;
      return {
        column: leading + 1,
        endColumn: leading + currentCaret[1].length + 1,
        snippet: code.trim(),
      };
    }

    if (
      candidate.trim() &&
      !/^(?:File |Traceback |\+[-+]|SyntaxError:|IndentationError:)/.test(candidate.trim())
    ) {
      return { snippet: candidate.trim() };
    }
  }
  return {};
}

function frameSnippet(lines: readonly string[], frameLineIndex: number): string | undefined {
  const next = stripFramePrefix(lines[frameLineIndex + 1] ?? "").trim();
  if (!next || /^(?:File |Traceback |[A-Za-z_][\w.]*Error:)/.test(next)) {
    return undefined;
  }
  const caret = stripFramePrefix(lines[frameLineIndex + 2] ?? "").trim();
  return caret.startsWith("~") || caret.startsWith("^")
    ? `${next}\n${caret}`
    : next;
}

function buildLocation(
  frame: PythonFrame | undefined,
  column?: number,
  endColumn?: number,
): DiagnosticLocation | undefined {
  if (!frame) {
    return undefined;
  }
  return {
    file: frame.file,
    line: frame.line,
    column,
    endColumn,
    snippet: frame.snippet,
  };
}

function tracebackRanges(lines: readonly string[]): Array<{ start: number; end: number }> {
  const starts: number[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const normalized = stripFramePrefix(lines[index] ?? "").trim();
    if (/^(?:\+\s*)?(?:Exception Group )?Traceback \(most recent call last\):$/.test(normalized)) {
      starts.push(index);
    }
  }
  return starts.map((start, index) => ({
    start,
    end: starts[index + 1] ?? lines.length,
  }));
}

export interface ParsedPythonTraceback {
  readonly exceptionType: string;
  readonly message: string;
  readonly location?: DiagnosticLocation;
  readonly sourceSnippet?: string;
  readonly stackTrace: string;
  readonly frames: readonly PythonFrame[];
  readonly related: readonly { message: string; location?: DiagnosticLocation }[];
  readonly groupException?: boolean;
}

function parseTracebackBlock(
  lines: readonly string[],
  start: number,
  end: number,
): ParsedPythonTraceback[] {
  const block = lines.slice(start, end);
  const frames: PythonFrame[] = [];

  for (let index = 0; index < block.length; index += 1) {
    const frame = parseFrame(block[index] ?? "");
    if (!frame) {
      continue;
    }
    const enriched = {
      ...frame,
      snippet: frameSnippet(block, index),
    };
    frames.push(enriched);
  }

  const exceptions = block
    .map((line, index) => parseExceptionLine(line, index))
    .filter((entry): entry is ExceptionLine => entry !== undefined);

  if (exceptions.length === 0) {
    return [];
  }

  const outerGroup = exceptions.find((entry) =>
    /^(?:Base)?ExceptionGroup$/.test(entry.type),
  );
  const leafExceptions = exceptions.filter(
    (entry) => !/^(?:Base)?ExceptionGroup$/.test(entry.type),
  );
  const selected = leafExceptions.length > 0 ? leafExceptions : [exceptions.at(-1)!];
  const innermostFrame = frames.at(-1);
  return selected.map((exception) => {
    const syntax = exception.type === "SyntaxError" ||
      exception.type === "IndentationError" ||
      exception.type === "TabError"
      ? syntaxCaretLocation(block, exception.lineIndex)
      : {};
    const snippet = syntax.snippet ?? innermostFrame?.snippet;
    const frame = innermostFrame
      ? { ...innermostFrame, snippet }
      : undefined;
    const location = buildLocation(frame, syntax.column, syntax.endColumn);
    return {
      exceptionType: exception.type,
      message: exception.message,
      location,
      sourceSnippet: snippet,
      stackTrace: block.join("\n").slice(0, 12000),
      frames,
      related: outerGroup
        ? [{ message: `${outerGroup.type}: ${outerGroup.message}` }]
        : [],
      groupException: outerGroup !== undefined,
    };
  });
}

export function parsePythonTracebacks(text: string): ParsedPythonTraceback[] {
  const normalized = stripPythonTerminalEscapes(text);
  const lines = normalized.split(/\r?\n/);
  const ranges = tracebackRanges(lines);
  const parsed: ParsedPythonTraceback[] = [];

  for (let index = 0; index < ranges.length; index += 1) {
    const range = ranges[index];
    if (!range) {
      continue;
    }
    const current = parseTracebackBlock(lines, range.start, range.end);
    if (index > 0 && current.length > 0) {
      const previousRange = ranges[index - 1];
      const previous = parsed.at(-1);
      if (previousRange && previous) {
        const previousBlock = lines.slice(previousRange.start, previousRange.end).join("\\n");
        const hasCauseConnector =
          /The above exception was the direct cause of the following exception/.test(previousBlock) ||
          /During handling of the above exception, another exception occurred/.test(previousBlock);
        if (hasCauseConnector) {
          current[0] = {
            ...current[0]!,
            related: [
              ...current[0]!.related,
              {
                message: `Caused by ${previous.exceptionType}: ${previous.message}`,
                location: previous.location,
              },
            ],
          };
        }
      }
    }
    parsed.push(...current);
  }

  return parsed;
}

export function parsePythonTracebackDiagnostics(
  input: AdapterInput,
  context: AdapterContext,
): DiagnosticEvent[] {
  const parsed = parsePythonTracebacks(input.text);
  return parsed.map((traceback) =>
    createPythonDiagnosticEvent(
      {
        tool: "python",
        exceptionType: traceback.exceptionType,
        message: traceback.message || traceback.exceptionType,
        code: traceback.exceptionType,
        location: traceback.location,
        sourceSnippet: traceback.sourceSnippet,
        stackTrace: traceback.stackTrace,
        related: [...traceback.related],
        confidence: traceback.groupException ? 0.86 : 0.94,
        raw: {
          frameCount: traceback.frames.length,
          frames: traceback.frames,
          exceptionGroup: traceback.groupException ?? false,
        },
      },
      context,
    ),
  );
}
