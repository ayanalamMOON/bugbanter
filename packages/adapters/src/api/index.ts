import type { DiagnosticEvent, SourceKind } from "@bugbanter/diagnostic-schema";

export interface AdapterInput {
  readonly text: string;
  readonly sourceKind?: SourceKind;
  readonly toolName?: string;
  readonly command?: string;
  readonly args?: readonly string[];
  readonly exitCode?: number | null;
  readonly signal?: string | null;
  readonly cwd?: string;
  readonly stream?: "stdout" | "stderr" | "combined";
  readonly timestamp?: string;
}

export interface AdapterContext {
  readonly cwd: string;
  readonly timestamp: string;
  readonly command?: string;
  readonly args: readonly string[];
  readonly exitCode?: number | null;
  readonly signal?: string | null;
  readonly stream: "stdout" | "stderr" | "combined";
}

export interface DiagnosticAdapterContract {
  readonly id: string;
  readonly sourceKind: SourceKind;
  readonly supportedTools: readonly string[];
  detect(input: AdapterInput, context: AdapterContext): boolean;
  parse(
    input: AdapterInput,
    context: AdapterContext,
  ): DiagnosticEvent[] | Promise<DiagnosticEvent[]>;
}
