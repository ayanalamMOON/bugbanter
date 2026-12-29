import type {
  AdapterInput,
} from "@bugbanter/adapter-contract";
import type { DiagnosticEvent } from "@bugbanter/diagnostic-schema";

export type RawDiagnosticInput = AdapterInput;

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
