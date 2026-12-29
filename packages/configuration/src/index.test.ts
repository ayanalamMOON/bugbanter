import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  BugBanterUserConfigSchema,
  defaultUserConfig,
  loadUserConfig,
  resetLanguagePersonaConfig,
  resolveUserConfigPath,
  saveUserConfig,
  setLanguagePersonaConfig,
} from "./index.js";

const temporaryDirectories: string[] = [];

async function temporaryConfigPath(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "bugbanter-config-"));
  temporaryDirectories.push(directory);
  return join(directory, "config.yaml");
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  );
});

describe("BugBanter user configuration", () => {
  it("returns defaults when the configuration file does not exist", async () => {
    const path = await temporaryConfigPath();
    await expect(loadUserConfig({ path })).resolves.toEqual(defaultUserConfig());
  });

  it("writes and reloads per-language persona overrides", async () => {
    const path = await temporaryConfigPath();
    const config = setLanguagePersonaConfig(defaultUserConfig(), "python", {
      archetype: "ownership-coach",
      personality: "professor",
      roastLevel: 2,
    });

    await saveUserConfig(config, { path });
    await expect(loadUserConfig({ path })).resolves.toEqual(config);
    const raw = await readFile(path, "utf8");
    expect(raw).toContain("ownership-coach");
    expect(raw).toContain("python:");
  });

  it("preserves independent voice and roast overrides when changing an archetype", () => {
    const configured = setLanguagePersonaConfig(defaultUserConfig(), "python", {
      archetype: "pythonic-pragmatist",
      personality: "sarcastic",
      roastLevel: 3,
    });

    const changedArchetype = setLanguagePersonaConfig(configured, "python", {
      archetype: "ownership-coach",
    });

    expect(changedArchetype.languages.python).toEqual({
      archetype: "ownership-coach",
      personality: "sarcastic",
      roastLevel: 3,
    });
  });

  it("resets only the selected language profile", () => {
    const config = setLanguagePersonaConfig(
      setLanguagePersonaConfig(defaultUserConfig(), "python", {
        archetype: "pythonic-pragmatist",
      }),
      "rust",
      { archetype: "ownership-coach" },
    );

    const reset = resetLanguagePersonaConfig(config, "python");
    expect(reset.languages.python).toBeUndefined();
    expect(reset.languages.rust?.archetype).toBe("ownership-coach");
  });

  it("rejects invalid archetypes, roast levels, and unexpected keys", () => {
    expect(() =>
      BugBanterUserConfigSchema.parse({
        version: 1,
        languages: {
          python: { archetype: "made-up-persona" },
        },
      }),
    ).toThrow();
    expect(() =>
      BugBanterUserConfigSchema.parse({
        version: 1,
        languages: {
          rust: { roastLevel: 9 },
        },
      }),
    ).toThrow();
    expect(() =>
      BugBanterUserConfigSchema.parse({
        version: 1,
        surprise: true,
      }),
    ).toThrow();
  });

  it("resolves platform and XDG configuration paths", () => {
    expect(
      resolveUserConfigPath({ XDG_CONFIG_HOME: "/tmp/config-home" }),
    ).toBe(join("/tmp/config-home", "bugbanter", "config.yaml"));
    expect(
      resolveUserConfigPath({ APPDATA: "C:\\Users\\dev\\AppData\\Roaming" }),
    ).toContain("BugBanter");
    expect(
      resolveUserConfigPath({ BUGBANTER_CONFIG_PATH: "/workspace/custom.yaml" }),
    ).toBe("/workspace/custom.yaml");
  });
});
