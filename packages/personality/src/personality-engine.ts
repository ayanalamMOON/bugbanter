import type { DiagnosticEvent } from "@bugbanter/diagnostic-schema";

import {
  resolveDeveloperPersona,
  type DeveloperArchetypeId,
  type LanguageId,
} from "./archetypes.js";
import { RepetitionTracker } from "./repetition.js";
import { selectTemplate } from "./template-selector.js";
import {
  DEFAULT_TEMPLATES,
  ResponseTemplateSchema,
  type PersonalityId,
  type ResponseTemplate,
  type RoastLevel,
} from "./templates.js";
import { resolveEffectiveRoastLevel } from "./tone-manager.js";

export interface PersonalityRenderOptions {
  readonly personality?: PersonalityId;
  readonly roastLevel?: RoastLevel;
  readonly locale?: string;
  readonly deterministic?: boolean;
  readonly language?: LanguageId;
  readonly archetype?: DeveloperArchetypeId;
}

export interface RenderedPersonalityResponse {
  readonly personality: PersonalityId;
  readonly requestedRoastLevel: RoastLevel;
  readonly effectiveRoastLevel: RoastLevel;
  readonly downgraded: boolean;
  readonly downgradeReason?: string;
  readonly templateId?: string;
  readonly banter?: string;
  readonly explanation: string;
  readonly language?: LanguageId;
  readonly developerArchetype?: DeveloperArchetypeId;
  readonly archetypeName?: string;
  readonly debuggingApproach?: string;
  readonly debuggingFocus?: readonly string[];
}

function sanitizeValue(value: string): string {
  // Remove control characters except tab/newline to prevent terminal escape injection.
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "");
}

function interpolateTemplate(
  template: string,
  variables: Readonly<Record<string, string>>,
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key: string) => {
    const val = variables[key];
    return val !== undefined ? sanitizeValue(val) : "";
  });
}

function buildVariables(event: DiagnosticEvent): Record<string, string> {
  const vars: Record<string, string> = {
    category: event.category,
    severity: event.severity,
    message: event.original.message,
  };
  const missingCommand = event.raw?.["missingCommand"];
  if (typeof missingCommand === "string" && missingCommand.trim()) {
    vars["subject"] = `"${missingCommand.trim()}"`;
    vars["command"] = missingCommand.trim();
  }
  return vars;
}

function buildAuthoritativeExplanation(event: DiagnosticEvent): string {
  if (event.suggestions.length > 0 && event.suggestions[0]) {
    return event.suggestions[0].description;
  }
  return event.original.message;
}

export class PersonalityEngine {
  private readonly templates: ResponseTemplate[];
  private readonly tracker = new RepetitionTracker();

  constructor(templates: readonly ResponseTemplate[] = DEFAULT_TEMPLATES) {
    this.templates = templates.map((tpl) => ResponseTemplateSchema.parse(tpl));
  }

  respond(
    event: DiagnosticEvent,
    options: PersonalityRenderOptions = {},
  ): RenderedPersonalityResponse {
    const languagePersona = options.language
      ? resolveDeveloperPersona(options.language, {
          archetype: options.archetype,
          personality: options.personality,
          roastLevel: options.roastLevel,
        })
      : undefined;
    const personality =
      options.personality ?? languagePersona?.personality ?? "sarcastic";
    const requestedRoastLevel =
      options.roastLevel ?? languagePersona?.roastLevel ?? 1;
    const tone = resolveEffectiveRoastLevel(requestedRoastLevel, event);
    const explanation = buildAuthoritativeExplanation(event);
    const personaMetadata = languagePersona
      ? {
          language: languagePersona.language,
          developerArchetype: languagePersona.id,
          archetypeName: languagePersona.name,
          debuggingApproach: languagePersona.debuggingApproach,
          debuggingFocus: languagePersona.debuggingFocus,
        }
      : {};

    if (tone.effectiveRoastLevel === 0) {
      return {
        personality,
        requestedRoastLevel,
        effectiveRoastLevel: 0,
        downgraded: tone.downgraded,
        downgradeReason: tone.reason,
        explanation,
        ...personaMetadata,
      };
    }

    const variables = buildVariables(event);
    const key = `${personality}:${event.category}:${tone.effectiveRoastLevel}`;
    const selected = selectTemplate(
      {
        personality,
        category: event.category,
        roastLevel: tone.effectiveRoastLevel,
        locale: options.locale,
        availableVariables: new Set(Object.keys(variables)),
        recentlyUsedIds: this.tracker.getRecent(key),
        deterministicSeed: options.deterministic ? event.fingerprint : undefined,
      },
      this.templates,
    );

    if (!selected) {
      return {
        personality,
        requestedRoastLevel,
        effectiveRoastLevel: tone.effectiveRoastLevel,
        downgraded: tone.downgraded,
        downgradeReason: tone.reason,
        explanation,
        ...personaMetadata,
      };
    }

    this.tracker.record(key, selected.id);
    return {
      personality,
      requestedRoastLevel,
      effectiveRoastLevel: tone.effectiveRoastLevel,
      downgraded: tone.downgraded,
      downgradeReason: tone.reason,
      templateId: selected.id,
      banter: interpolateTemplate(selected.template, variables),
      explanation,
      ...personaMetadata,
    };
  }
}
