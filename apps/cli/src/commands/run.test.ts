import { Writable } from "node:stream";

import { describe, expect, it } from "vitest";

import { executeRunCommand, parseRunCliOptions } from "./run.js";

function createMemoryWriter(): { stream: Writable; getText: () => string } {
  const chunks: Buffer[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      callback();
    },
  });
  return {
    stream,
    getText: () => Buffer.concat(chunks).toString("utf8"),
  };
}

describe("bugbanter run command", () => {
  it("preserves stdout, stderr, and non-zero exit code from child process", async () => {
    const stdout = createMemoryWriter();
    const stderr = createMemoryWriter();

    const code = await executeRunCommand(
      process.execPath,
      [
        "-e",
        "process.stdout.write('hello stdout'); process.stderr.write('hello stderr'); process.exit(7);",
      ],
      { stdout: stdout.stream, stderr: stderr.stream, stdin: null },
    );

    expect(code).toBe(7);
    expect(stdout.getText()).toBe("hello stdout");
    expect(stderr.getText()).toBe("hello stderr");
  });

  it("handles missing executables with exit code 127 and JSON diagnostic output", async () => {
    const stdout = createMemoryWriter();
    const stderr = createMemoryWriter();

    const code = await executeRunCommand(
      "definitely-not-a-real-bugbanter-command-xyz",
      [],
      {
        stdout: stdout.stream,
        stderr: stderr.stream,
        stdin: null,
        format: "json",
        personality: "professor",
        roastLevel: 1,
        deterministic: true,
      },
    );

    expect(code).toBe(127);
    expect(stdout.getText()).toBe("");
    const stderrLines = stderr.getText().trim().split(/\r?\n/);
    expect(stderrLines[0]).toContain("command not found");
    const json = JSON.parse(stderrLines[stderrLines.length - 1] ?? "{}") as {
      diagnostic: { category: string; original: { code?: string } };
      response: { personality: string };
    };
    expect(json.diagnostic.category).toBe("build-shell-config");
    expect(json.diagnostic.original.code).toBe("ENOENT");
    expect(json.response.personality).toBe("professor");
  });

  it("validates CLI options strictly", () => {
    expect(() => parseRunCliOptions({ personality: "unknown" })).toThrow();
    expect(() => parseRunCliOptions({ roastLevel: "9" })).toThrow();
    expect(() => parseRunCliOptions({ format: "xml" })).toThrow();
    expect(
      parseRunCliOptions({
        personality: "mentor",
        roastLevel: "2",
        format: "terminal",
        quiet: true,
        color: false,
      }),
    ).toMatchObject({
      personality: "mentor",
      roastLevel: 2,
      format: "terminal",
      quiet: true,
      color: false,
    });
  });
});
