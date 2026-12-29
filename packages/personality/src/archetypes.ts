import { z } from "zod";

import { PersonalityIdSchema, RoastLevelSchema } from "./templates.js";

export const LanguageIdSchema = z.enum([
  "python",
  "javascript",
  "typescript",
  "java",
  "rust",
]);

export const DeveloperArchetypeIdSchema = z.enum([
  "pythonic-pragmatist",
  "async-detective",
  "jvm-architect",
  "ownership-coach",
]);

export type LanguageId = z.infer<typeof LanguageIdSchema>;
export type DeveloperArchetypeId = z.infer<typeof DeveloperArchetypeIdSchema>;

export interface DeveloperArchetype {
  readonly id: DeveloperArchetypeId;
  readonly name: string;
  readonly description: string;
  readonly debuggingApproach: string;
  readonly debuggingFocus: readonly string[];
  readonly defaultPersonality: z.infer<typeof PersonalityIdSchema>;
  readonly defaultRoastLevel: z.infer<typeof RoastLevelSchema>;
}

export interface DeveloperPersonaOverrides {
  readonly archetype?: DeveloperArchetypeId;
  readonly personality?: z.infer<typeof PersonalityIdSchema>;
  readonly roastLevel?: z.infer<typeof RoastLevelSchema>;
}

export interface ResolvedDeveloperPersona extends DeveloperArchetype {
  readonly language: LanguageId;
  readonly personality: z.infer<typeof PersonalityIdSchema>;
  readonly roastLevel: z.infer<typeof RoastLevelSchema>;
}

export const DEVELOPER_ARCHETYPES: Readonly<
  Record<DeveloperArchetypeId, DeveloperArchetype>
> = {
  "pythonic-pragmatist": {
    id: "pythonic-pragmatist",
    name: "The Pythonic Pragmatist",
    description:
      "Readable, idiomatic fixes with a preference for the smallest change that makes the program correct.",
    debuggingApproach:
      "Read the traceback from the bottom, inspect the failing frame, then check the value and contract at that exact boundary.",
    debuggingFocus: [
      "Traceback and innermost frame",
      "Python data model and object types",
      "Idiomatic standard-library solutions",
    ],
    defaultPersonality: "mentor",
    defaultRoastLevel: 1,
  },
  "async-detective": {
    id: "async-detective",
    name: "The Async Detective",
    description:
      "Evidence-led debugging of runtime values, promises, event-loop scheduling, and module boundaries.",
    debuggingApproach:
      "Trace the value across the call boundary, establish whether execution is synchronous or asynchronous, and inspect the first rejected or unexpected transition.",
    debuggingFocus: [
      "Promise and event-loop state",
      "Runtime values and type coercion",
      "Imports, package boundaries, and module format",
    ],
    defaultPersonality: "professor",
    defaultRoastLevel: 1,
  },
  "jvm-architect": {
    id: "jvm-architect",
    name: "The JVM Architect",
    description:
      "Contract-oriented debugging across static types, object lifecycles, classpaths, modules, and build tooling.",
    debuggingApproach:
      "Identify the failing compilation or runtime boundary, verify the declared contract, and then inspect the classpath or lifecycle that supplies it.",
    debuggingFocus: [
      "Static types, generics, and API contracts",
      "JVM, classpath, and module resolution",
      "Object lifecycle and build configuration",
    ],
    defaultPersonality: "professor",
    defaultRoastLevel: 1,
  },
  "ownership-coach": {
    id: "ownership-coach",
    name: "The Ownership Coach",
    description:
      "A systematic guide through ownership, borrowing, lifetimes, trait bounds, and safe systems-level design.",
    debuggingApproach:
      "Follow the value's ownership path, identify the exact borrow or trait constraint, and prefer a safe structural fix over a workaround.",
    debuggingFocus: [
      "Ownership, moves, and borrows",
      "Lifetimes, trait bounds, and type inference",
      "Error propagation and async execution",
    ],
    defaultPersonality: "mentor",
    defaultRoastLevel: 1,
  },
};

export const LANGUAGE_PERSONALITY_DEFAULTS: Readonly<
  Record<LanguageId, DeveloperArchetypeId>
> = {
  python: "pythonic-pragmatist",
  javascript: "async-detective",
  typescript: "async-detective",
  java: "jvm-architect",
  rust: "ownership-coach",
};

export const LANGUAGE_DISPLAY_NAMES: Readonly<Record<LanguageId, string>> = {
  python: "Python",
  javascript: "JavaScript",
  typescript: "TypeScript",
  java: "Java",
  rust: "Rust",
};

export function resolveDeveloperPersona(
  language: LanguageId,
  overrides: DeveloperPersonaOverrides = {},
): ResolvedDeveloperPersona {
  const archetypeId = overrides.archetype ?? LANGUAGE_PERSONALITY_DEFAULTS[language];
  const archetype = DEVELOPER_ARCHETYPES[archetypeId];

  return {
    ...archetype,
    language,
    personality: overrides.personality ?? archetype.defaultPersonality,
    roastLevel: overrides.roastLevel ?? archetype.defaultRoastLevel,
  };
}

function basename(token: string): string {
  return token.split(/[\\/]/).at(-1)?.toLowerCase() ?? token.toLowerCase();
}

export function inferLanguageFromCommand(
  command: string,
  args: readonly string[] = [],
): LanguageId | undefined {
  const tokens = [command, ...args].map(basename);

  // File extensions are stronger evidence than the process wrapper. This lets
  // "node app.ts", "bun worker.ts", and "javac Main.java" resolve correctly.
  const extensionRules: readonly [RegExp, LanguageId][] = [
    [/\.(?:py|pyw|ipynb)$/, "python"],
    [/\.(?:mts|cts|tsx|ts)$/, "typescript"],
    [/\.(?:mjs|cjs|jsx|js)$/, "javascript"],
    [/\.(?:java|jar)$/, "java"],
    [/\.rs$/, "rust"],
  ];
  for (const token of tokens) {
    const match = extensionRules.find(([pattern]) => pattern.test(token));
    if (match) {
      return match[1];
    }
  }

  const executableRules: readonly [RegExp, LanguageId][] = [
    [/^(?:python|pythonw|py)(?:\d+(?:\.\d+)*)?$/, "python"],
    [/^(?:pytest|unittest|ruff|flake8|pylint|mypy|pyright|pip|pip3|uv|poetry|pipenv|pdm|hatch|tox|nox)$/, "python"],
    [/^(?:tsx|ts-node|ts-node-esm|tsc)$/, "typescript"],
    [/^(?:node|nodejs|bun|deno|npm|npx|pnpm|yarn)$/, "javascript"],
    [/^(?:java|javac|jshell|mvn|mvnw|gradle|gradlew)$/, "java"],
    [/^(?:cargo|rustc|rustfmt)$/, "rust"],
  ];
  for (const token of tokens) {
    const match = executableRules.find(([pattern]) => pattern.test(token));
    if (match) {
      return match[1];
    }
  }

  return undefined;
}
