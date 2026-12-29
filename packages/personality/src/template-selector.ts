import {
  DEFAULT_TEMPLATES,
  type PersonalityId,
  type ResponseTemplate,
  type RoastLevel,
} from "./templates.js";

export interface TemplateSelectionOptions {
  readonly personality: PersonalityId;
  readonly category: ResponseTemplate["categories"][number];
  readonly roastLevel: RoastLevel;
  readonly locale?: string;
  readonly availableVariables: ReadonlySet<string>;
  readonly recentlyUsedIds?: readonly string[];
  readonly deterministicSeed?: string;
}

function stableIndex(seed: string, length: number): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % length;
}

export function selectTemplate(
  options: TemplateSelectionOptions,
  templates: readonly ResponseTemplate[] = DEFAULT_TEMPLATES,
): ResponseTemplate | undefined {
  const locale = options.locale ?? "en";
  const hasAllVars = (tpl: ResponseTemplate): boolean =>
    tpl.requiredVariables.every((name) => options.availableVariables.has(name));

  const candidates = templates.filter(
    (tpl) =>
      tpl.locale === locale &&
      tpl.categories.includes(options.category) &&
      tpl.roastLevel <= options.roastLevel &&
      hasAllVars(tpl),
  );

  if (candidates.length === 0) {
    return undefined;
  }

  const exactPersonalityAndLevel = candidates.filter(
    (tpl) =>
      tpl.personality === options.personality &&
      tpl.roastLevel === options.roastLevel,
  );
  const exactPersonality = candidates.filter(
    (tpl) => tpl.personality === options.personality,
  );
  const sameLevel = candidates.filter(
    (tpl) => tpl.roastLevel === options.roastLevel,
  );

  const pool =
    exactPersonalityAndLevel.length > 0
      ? exactPersonalityAndLevel
      : exactPersonality.length > 0
        ? exactPersonality
        : sameLevel.length > 0
          ? sameLevel
          : candidates;

  const recentSet = new Set(options.recentlyUsedIds ?? []);
  const fresh = pool.filter((tpl) => !recentSet.has(tpl.id));
  const finalPool = fresh.length > 0 ? fresh : pool;

  if (options.deterministicSeed !== undefined) {
    return finalPool[stableIndex(options.deterministicSeed, finalPool.length)];
  }
  return finalPool[0];
}
