import { Command } from "commander";

import {
  loadUserConfig,
  resetLanguagePersonaConfig,
  resolveUserConfigPath,
  saveUserConfig,
  setLanguagePersonaConfig,
  type LanguagePersonaConfig,
} from "@bugbanter/configuration";
import {
  DEVELOPER_ARCHETYPES,
  DeveloperArchetypeIdSchema,
  LANGUAGE_DISPLAY_NAMES,
  LANGUAGE_PERSONALITY_DEFAULTS,
  LanguageIdSchema,
  PersonalityIdSchema,
  RoastLevelSchema,
  resolveDeveloperPersona,
} from "@bugbanter/personality";

function parseLanguage(value: string): (typeof LanguageIdSchema)["_output"] {
  const parsed = LanguageIdSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(
      `Unsupported language "${value}". Choose python, javascript, typescript, java, or rust.`,
    );
  }
  return parsed.data;
}

function printPersona(
  language: (typeof LanguageIdSchema)["_output"],
  override: LanguagePersonaConfig | undefined,
): void {
  const resolved = resolveDeveloperPersona(language, override);
  const source = override ? "user-configured" : "language default";
  process.stdout.write(
    [
      `${LANGUAGE_DISPLAY_NAMES[language]} (${source})`,
      `  Archetype: ${resolved.name} [${resolved.id}]`,
      `  Voice: ${resolved.personality} · roast level ${resolved.roastLevel}`,
      `  Approach: ${resolved.debuggingApproach}`,
      `  Focus: ${resolved.debuggingFocus.join("; ")}`,
      "",
    ].join("\n"),
  );
}

export function registerPersonaCommand(program: Command): void {
  const persona = program
    .command("persona")
    .description("Inspect and configure language-specific developer archetypes.");

  persona
    .command("list")
    .description("List available archetypes and the language defaults.")
    .action(() => {
      process.stdout.write("Language defaults:\n");
      for (const [language, archetypeId] of Object.entries(
        LANGUAGE_PERSONALITY_DEFAULTS,
      )) {
        const archetype = DEVELOPER_ARCHETYPES[archetypeId];
        process.stdout.write(
          `  ${LANGUAGE_DISPLAY_NAMES[language as keyof typeof LANGUAGE_DISPLAY_NAMES]}: ${archetype.name} (${archetype.id})\n`,
        );
      }

      process.stdout.write("\nAvailable archetypes:\n");
      for (const archetype of Object.values(DEVELOPER_ARCHETYPES)) {
        process.stdout.write(
          `  ${archetype.id} — ${archetype.name}\n    ${archetype.description}\n`,
        );
      }
    });

  persona
    .command("show")
    .description("Show the effective persona for one language or every language.")
    .argument("[language]", "python, javascript, typescript, java, or rust")
    .action(async (rawLanguage?: string) => {
      const config = await loadUserConfig();
      if (rawLanguage) {
        const language = parseLanguage(rawLanguage);
        printPersona(language, config.languages[language]);
        return;
      }

      for (const language of LanguageIdSchema.options) {
        printPersona(language, config.languages[language]);
      }
      process.stdout.write(`Configuration file: ${resolveUserConfigPath()}\n`);
    });

  persona
    .command("set")
    .description("Persist a language archetype and optional voice overrides.")
    .argument("<language>", "python, javascript, typescript, java, or rust")
    .argument("<archetype>", "The developer archetype to use")
    .option("--personality <id>", "Override the voice: professor, sarcastic, angry, dark, mentor")
    .option("--roast-level <level>", "Override humour intensity from 0 to 3")
    .action(
      async (
        rawLanguage: string,
        rawArchetype: string,
        options: { personality?: string; roastLevel?: string },
      ) => {
        const language = parseLanguage(rawLanguage);
        const archetype = DeveloperArchetypeIdSchema.safeParse(rawArchetype);
        if (!archetype.success) {
          throw new Error(
            `Unknown archetype "${rawArchetype}". Run "bugbanter persona list" to see valid archetypes.`,
          );
        }

        const profile: {
          archetype: (typeof DeveloperArchetypeIdSchema)["_output"];
          personality?: (typeof PersonalityIdSchema)["_output"];
          roastLevel?: (typeof RoastLevelSchema)["_output"];
        } = { archetype: archetype.data };

        if (options.personality !== undefined) {
          const personality = PersonalityIdSchema.safeParse(options.personality);
          if (!personality.success) {
            throw new Error(
              `Unknown personality "${options.personality}". Choose professor, sarcastic, angry, dark, or mentor.`,
            );
          }
          profile.personality = personality.data;
        }

        if (options.roastLevel !== undefined) {
          const roastLevel = RoastLevelSchema.safeParse(Number(options.roastLevel));
          if (!roastLevel.success) {
            throw new Error("Roast level must be 0, 1, 2, or 3.");
          }
          profile.roastLevel = roastLevel.data;
        }

        const config = await loadUserConfig();
        const updated = setLanguagePersonaConfig(config, language, profile);
        const path = await saveUserConfig(updated);
        printPersona(language, updated.languages[language]);
        process.stdout.write(`Saved to ${path}\n`);
      },
    );

  persona
    .command("reset")
    .description("Remove a language override and restore its built-in defaults.")
    .argument("<language>", "python, javascript, typescript, java, or rust")
    .action(async (rawLanguage: string) => {
      const language = parseLanguage(rawLanguage);
      const config = await loadUserConfig();
      const updated = resetLanguagePersonaConfig(config, language);
      const path = await saveUserConfig(updated);
      process.stdout.write(
        `${LANGUAGE_DISPLAY_NAMES[language]} restored to its default archetype.\nSaved to ${path}\n`,
      );
    });

  persona
    .command("path")
    .description("Print the user configuration file path.")
    .action(async () => {
      process.stdout.write(`${resolveUserConfigPath()}\n`);
    });
}
