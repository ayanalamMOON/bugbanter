import type {
  AdapterContext,
  AdapterInput,
} from "@bugbanter/adapter-contract";

export type DiagnosticContext = AdapterContext;

export function createDiagnosticContext(
  input: AdapterInput,
): DiagnosticContext {
  return {
    cwd: input.cwd ?? process.cwd(),
    timestamp: input.timestamp ?? new Date().toISOString(),
    command: input.command,
    args: input.args ?? [],
    exitCode: input.exitCode,
    signal: input.signal,
    stream: input.stream ?? "stderr",
    truncated: input.truncated ?? false,
  };
}
