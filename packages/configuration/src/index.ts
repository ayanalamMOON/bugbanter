import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

import { parse, stringify } from "yaml";
import { z } from "zod";

import {
  DeveloperArchetypeIdSchema,
  LanguageIdSchema,
} from "@bugbanter/personality";
import { PersonalityIdSchema, RoastLevelSchema } from "@bugbanter/personality";

export const LanguagePersonaConfigSchema = z.object({
  archetype: DeveloperArchetypeIdSchema.optional(),
  personality: PersonalityIdSchema.optional(),
  roastLevel: RoastLevelSchema.optional(),
}).strict();

export const BugBanterUserConfigSchema = z.object({
  version: z.literal(1),
  languages: z.object({
    python: LanguagePersonaConfigSchema.optional(),
    javascript: LanguagePersonaConfigSchema.optional(),
    typescript: LanguagePersonaConfigSchema.optional(),
    java: LanguagePersonaConfigSchema.optional(),
    rust: LanguagePersonaConfigSchema.optional(),
  }).strict().default({}),
}).strict();

export type LanguagePersonaConfig = z.infer<typeof LanguagePersonaConfigSchema>;
export type BugBanterUserConfig = z.infer<typeof BugBanterUserConfigSchema>;
export type ConfigLanguage = z.infer<typeof LanguageIdSchema>;

export interface ConfigIOOptions {
  readonly path?: string;
  readonly env?: NodeJS.ProcessEnv;
}

export function defaultUserConfig(): BugBanterUserConfig {
  return {
    version: 1,
    languages: {},
  };
}

export function resolveUserConfigPath(
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (env["BUGBANTER_CONFIG_PATH"]) {
    return env["BUGBANTER_CONFIG_PATH"];
  }
  if (env["XDG_CONFIG_HOME"]) {
    return join(env["XDG_CONFIG_HOME"], "bugbanter", "config.yaml");
  }
  if (env["APPDATA"]) {
    return join(env["APPDATA"], "BugBanter", "config.yaml");
  }

  const home = env["HOME"] ?? env["USERPROFILE"] ?? homedir();
  return join(home, ".config", "bugbanter", "config.yaml");
}

export async function loadUserConfig(
  options: ConfigIOOptions = {},
): Promise<BugBanterUserConfig> {
  const filePath = options.path ?? resolveUserConfigPath(options.env);
  let source: string;

  try {
    source = await readFile(filePath, "utf8");
  } catch (cause) {
    if (
      cause instanceof Error &&
      "code" in cause &&
      cause.code === "ENOENT"
    ) {
      return defaultUserConfig();
    }
    throw cause;
  }

  let document: unknown;
  try {
    document = parse(source);
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : "Unknown YAML parse error";
    throw new Error(`Unable to parse BugBanter configuration at ${filePath}: ${reason}`, {
      cause,
    });
  }

  const parsed = BugBanterUserConfigSchema.safeParse(document);
  if (!parsed.success) {
    throw new Error(
      `Invalid BugBanter configuration at ${filePath}: ${parsed.error.issues
        .map((issue) => `${issue.path.join(".") || "<root>"}: ${issue.message}`)
        .join("; ")}`,
      { cause: parsed.error },
    );
  }
  return parsed.data;
}

export async function saveUserConfig(
  config: BugBanterUserConfig,
  options: ConfigIOOptions = {},
): Promise<string> {
  const validated = BugBanterUserConfigSchema.parse(config);
  const filePath = options.path ?? resolveUserConfigPath(options.env);
  const directory = dirname(filePath);
  const temporaryPath = join(directory, `.config-${randomUUID()}.tmp`);

  await mkdir(directory, { recursive: true, mode: 0o700 });
  try {
    await writeFile(temporaryPath, stringify(validated), {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx",
    });
    await rename(temporaryPath, filePath);
  } catch (cause) {
    await rm(temporaryPath, { force: true }).catch(() => undefined);
    throw cause;
  }

  return filePath;
}

export function setLanguagePersonaConfig(
  config: BugBanterUserConfig,
  language: ConfigLanguage,
  profile: LanguagePersonaConfig,
): BugBanterUserConfig {
  const validatedProfile = LanguagePersonaConfigSchema.parse(profile);
  const existingProfile = config.languages[language] ?? {};
  return BugBanterUserConfigSchema.parse({
    ...config,
    languages: {
      ...config.languages,
      [language]: {
        ...existingProfile,
        ...validatedProfile,
      },
    },
  });
}

export function resetLanguagePersonaConfig(
  config: BugBanterUserConfig,
  language: ConfigLanguage,
): BugBanterUserConfig {
  const languages = { ...config.languages };
  delete languages[language];
  return BugBanterUserConfigSchema.parse({
    ...config,
    languages,
  });
}
