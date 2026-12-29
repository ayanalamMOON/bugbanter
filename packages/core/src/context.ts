import type { RawDiagnosticInput } from "./events.js";

export interface DiagnosticContext {
  readonly cwd: string;
  readonly timestamp: string;
  readonly command?: string;
  readonly args: readonly string[];
  readonly exitCode?: number | null;
  readonly signal?: string | null;
  readonly stream: "stdout" | "stderr" | "combined";
}

export function createDiagnosticContext(
  input: RawDiagnosticInput,
): DiagnosticContext {
  return {
    cwd: input.cwd ?? process.cwd(),
    timestamp: input.timestamp ?? new Date().toISOString(),
    command: input.command,
    args: input.args ?? [],
    exitCode: input.exitCode,
    signal: input.signal,
    stream: input.stream ?? "stderr",
  };
}
