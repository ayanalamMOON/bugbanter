import { describe, expect, it } from "vitest";

import {
  DEVELOPER_ARCHETYPES,
  LANGUAGE_PERSONALITY_DEFAULTS,
  inferLanguageFromCommand,
  resolveDeveloperPersona,
} from "./archetypes.js";

describe("language developer archetypes", () => {
  it.each([
    ["python", "pythonic-pragmatist", "mentor"],
    ["javascript", "async-detective", "professor"],
    ["typescript", "async-detective", "professor"],
    ["java", "jvm-architect", "professor"],
    ["rust", "ownership-coach", "mentor"],
  ] as const)(
    "resolves the %s language default",
    (language, expectedArchetype, expectedPersonality) => {
      const resolved = resolveDeveloperPersona(language);
      expect(resolved.id).toBe(expectedArchetype);
      expect(resolved.personality).toBe(expectedPersonality);
      expect(resolved.roastLevel).toBe(1);
      expect(resolved.debuggingFocus.length).toBeGreaterThan(0);
    },
  );

  it("allows the developer to override the archetype and voice independently", () => {
    const resolved = resolveDeveloperPersona("python", {
      archetype: "ownership-coach",
      personality: "sarcastic",
      roastLevel: 2,
    });

    expect(resolved.id).toBe("ownership-coach");
    expect(resolved.personality).toBe("sarcastic");
    expect(resolved.roastLevel).toBe(2);
    expect(resolved.language).toBe("python");
  });

  it("provides a complete, stable preset for every archetype", () => {
    expect(Object.keys(DEVELOPER_ARCHETYPES)).toHaveLength(4);
    expect(Object.keys(LANGUAGE_PERSONALITY_DEFAULTS)).toEqual([
      "python",
      "javascript",
      "typescript",
      "java",
      "rust",
    ]);
  });
});

describe("inferLanguageFromCommand", () => {
  it.each([
    ["python", ["app.py"], "python"],
    ["python3.12", ["-m", "pytest"], "python"],
    ["uv", ["run", "python", "app.py"], "python"],
    ["pytest", ["tests/"], "python"],
    ["node", ["server.js"], "javascript"],
    ["bun", ["src/index.ts"], "typescript"],
    ["npm", ["exec", "tsx", "src/index.ts"], "typescript"],
    ["tsc", ["--noEmit"], "typescript"],
    ["java", ["Main"], "java"],
    ["javac", ["Main.java"], "java"],
    ["./gradlew", ["test"], "java"],
    ["cargo", ["test"], "rust"],
    ["rustc", ["src/main.rs"], "rust"],
  ] as const)("recognizes %s %s", (command, args, expected) => {
    expect(inferLanguageFromCommand(command, args)).toBe(expected);
  });

  it("does not guess a language for an unrelated executable", () => {
    expect(inferLanguageFromCommand("git", ["status"])).toBeUndefined();
  });
});
