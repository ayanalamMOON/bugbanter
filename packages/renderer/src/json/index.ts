import type { DiagnosticEvent } from "@bugbanter/diagnostic-schema";
import type { RenderedPersonalityResponse } from "@bugbanter/personality";

export interface JsonDiagnosticOutput {
  readonly schemaVersion: "1.0";
  readonly diagnostic: DiagnosticEvent;
  readonly response: RenderedPersonalityResponse;
}

export function renderDiagnosticJson(
  event: DiagnosticEvent,
  response: RenderedPersonalityResponse,
  pretty = false,
): string {
  const payload: JsonDiagnosticOutput = {
    schemaVersion: "1.0",
    diagnostic: event,
    response,
  };
  return JSON.stringify(payload, null, pretty ? 2 : undefined);
}
