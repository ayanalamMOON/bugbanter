import {
  safeValidateDiagnosticEvent,
  type DiagnosticEvent,
} from "@bugbanter/diagnostic-schema";

import { AdapterRegistry } from "./adapter.js";
import { createDiagnosticContext } from "./context.js";
import type {
  PipelineError,
  PipelineResult,
  RawDiagnosticInput,
} from "./events.js";
import { PipelineLifecycle } from "./lifecycle.js";

export interface DiagnosticPipelineOptions {
  readonly registry?: AdapterRegistry;
  readonly lifecycle?: PipelineLifecycle;
}

export class DiagnosticPipeline {
  readonly registry: AdapterRegistry;
  readonly lifecycle: PipelineLifecycle;

  constructor(options: DiagnosticPipelineOptions = {}) {
    this.registry = options.registry ?? new AdapterRegistry();
    this.lifecycle = options.lifecycle ?? new PipelineLifecycle();
  }

  async process(input: RawDiagnosticInput): Promise<PipelineResult> {
    const context = createDiagnosticContext(input);
    const diagnostics: DiagnosticEvent[] = [];
    const errors: PipelineError[] = [];
    const matchedAdapters: string[] = [];
    const seenFingerprints = new Set<string>();

    errors.push(...this.lifecycle.emit({ type: "start", input }));

    for (const adapter of this.registry.list()) {
      let matched = false;
      try {
        matched = adapter.detect(input, context);
      } catch (cause) {
        const error: PipelineError = {
          stage: "detect",
          adapterId: adapter.id,
          message:
            cause instanceof Error ? cause.message : "Adapter detect() failed",
          cause,
        };
        errors.push(error);
        errors.push(...this.lifecycle.emit({ type: "error", error }));
        continue;
      }

      if (!matched) {
        continue;
      }

      matchedAdapters.push(adapter.id);

      let parsed: DiagnosticEvent[];
      try {
        parsed = await adapter.parse(input, context);
      } catch (cause) {
        const error: PipelineError = {
          stage: "parse",
          adapterId: adapter.id,
          message:
            cause instanceof Error ? cause.message : "Adapter parse() failed",
          cause,
        };
        errors.push(error);
        errors.push(...this.lifecycle.emit({ type: "error", error }));
        continue;
      }

      for (const candidate of parsed) {
        const validation = safeValidateDiagnosticEvent(candidate);
        if (!validation.success) {
          const error: PipelineError = {
            stage: "validate",
            adapterId: adapter.id,
            message: validation.error.message,
            cause: validation.error,
          };
          errors.push(error);
          errors.push(...this.lifecycle.emit({ type: "error", error }));
          continue;
        }

        const event = validation.data;
        if (seenFingerprints.has(event.fingerprint)) {
          continue;
        }
        seenFingerprints.add(event.fingerprint);
        diagnostics.push(event);
        errors.push(...this.lifecycle.emit({ type: "diagnostic", event }));
      }
    }

    const result: PipelineResult = {
      diagnostics,
      errors,
      matchedAdapters,
    };
    errors.push(...this.lifecycle.emit({ type: "complete", result }));
    return result;
  }
}
