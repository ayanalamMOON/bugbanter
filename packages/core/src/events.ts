import type { DiagnosticEvent, SourceKind } from "@bugbanter/diagnostic-schema";

export interface RawDiagnosticInput {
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

export interface PipelineError {
  readonly stage: "detect" | "parse" | "validate" | "lifecycle";
  readonly adapterId?: string;
  readonly message: string;
  readonly cause?: unknown;
}

export interface PipelineResult {
  readonly diagnostics: DiagnosticEvent[];
  readonly errors: PipelineError[];
  readonly matchedAdapters: string[];
}

export type PipelineEvent =
  | { readonly type: "start"; readonly input: RawDiagnosticInput }
  | { readonly type: "diagnostic"; readonly event: DiagnosticEvent }
  | { readonly type: "error"; readonly error: PipelineError }
  | { readonly type: "complete"; readonly result: PipelineResult };

export type PipelineListener = (event: PipelineEvent) => void;
