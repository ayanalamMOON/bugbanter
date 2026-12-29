import { describe, expect, it } from "vitest";

import { shellCommandNotFoundAdapter } from "./command-not-found.js";

const baseContext = {
  cwd: "/tmp",
  timestamp: "2026-12-29T09:15:00.000Z",
  args: [] as string[],
  stream: "stderr" as const,
  truncated: false,
};

describe("shellCommandNotFoundAdapter", () => {
  it.each([
    ["bash: foobar: command not found", "bash", "foobar"],
    ["bash: line 4: gitx: command not found", "bash", "gitx"],
    ["/bin/sh: 1: pythn: not found", "sh", "pythn"],
    ["zsh: command not found: nmp", "zsh", "nmp"],
    ["zsh:2: command not found: dockr", "zsh", "dockr"],
    ["fish: Unknown command: grpe", "fish", "grpe"],
    ["fish: Unknown command 'mkdr'", "fish", "mkdr"],
    [
      "foo : The term 'foo' is not recognized as the name of a cmdlet, function, script file, or operable program.",
      "powershell",
      "foo",
    ],
    [
      "'barbaz' is not recognized as an internal or external command,",
      "cmd",
      "barbaz",
    ],
  ])("parses %s", async (text, expectedShell, expectedCommand) => {
    expect(await shellCommandNotFoundAdapter.detect({ text }, baseContext)).toBe(true);
    const events = await shellCommandNotFoundAdapter.parse({ text }, baseContext);
    expect(events).toHaveLength(1);
    expect(events[0]?.category).toBe("build-shell-config");
    expect(events[0]?.source.toolName).toBe(expectedShell);
    expect(events[0]?.raw?.["missingCommand"]).toBe(expectedCommand);
  });

  it("handles ANSI-styled stderr lines", async () => {
    const text = "\u001B[31mbash: missingcmd: command not found\u001B[0m";
    const events = await shellCommandNotFoundAdapter.parse({ text }, baseContext);
    expect(events).toHaveLength(1);
    expect(events[0]?.raw?.["missingCommand"]).toBe("missingcmd");
  });

  it("does not treat an arbitrary exit code 127 as command-not-found", async () => {
    const context = { ...baseContext, command: "application", exitCode: 127 };
    expect(await shellCommandNotFoundAdapter.detect({ text: "" }, context)).toBe(false);
    expect(await shellCommandNotFoundAdapter.parse({ text: "" }, context)).toEqual([]);
  });

  it("ignores unrelated error text", async () => {
    const text = "TypeError: Cannot read properties of undefined";
    expect(await shellCommandNotFoundAdapter.detect({ text }, baseContext)).toBe(false);
    expect(await shellCommandNotFoundAdapter.parse({ text }, baseContext)).toEqual([]);
  });
});
