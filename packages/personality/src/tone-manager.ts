import type { DiagnosticEvent } from "@bugbanter/diagnostic-schema";

import type { RoastLevel } from "./templates.js";

const LOW_CONFIDENCE_THRESHOLD = 0.6;

export interface ToneDecision {
  readonly effectiveRoastLevel: RoastLevel;
  readonly downgraded: boolean;
  readonly reason?: string;
}

export function resolveEffectiveRoastLevel(
  requested: RoastLevel,
  event: DiagnosticEvent,
): ToneDecision {
  if (requested === 0) {
    return { effectiveRoastLevel: 0, downgraded: false };
  }

  if (event.category === "security") {
    return {
      effectiveRoastLevel: 0,
      downgraded: true,
      reason: "Security diagnostics default to professional tone.",
    };
  }

  if (event.classification.confidence < LOW_CONFIDENCE_THRESHOLD) {
    return {
      effectiveRoastLevel: 0,
      downgraded: true,
      reason: "Low-confidence classification defaults to professional tone.",
    };
  }

  return { effectiveRoastLevel: requested, downgraded: false };
}
