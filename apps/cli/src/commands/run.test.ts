import { Readable, Writable } from "node:stream";

import { describe, expect, it } from "vitest";

import { createCommandNotFoundEvent } from "@bugbanter/adapters";
import type { DiagnosticAdapterContract } from "@bugbanter/adapter-contract";
import { runSupervisedProcess, signalExitCode } from "../terminal/process.js";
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

  it("analyzes Pytest output from a Python wrapper and uses the test-runner tool identity", async () => {
    const stdout = createMemoryWriter();
    const stderr = createMemoryWriter();
    const pytestSummary = "FAILED tests/test_api.py::test_create_user - AssertionError: expected 201, got 500";

    const code = await executeRunCommand(
      process.execPath,
      ["-e", `process.stderr.write(${JSON.stringify(pytestSummary)}); process.exit(1);`],
      {
        stdout: stdout.stream,
        stderr: stderr.stream,
        stdin: null,
        language: "python",
        configPath: "/tmp/bugbanter-m2-pytest-config.yaml",
      },
    );

    expect(code).toBe(1);
    expect(stderr.getText()).toContain("[BugBanter] test-failure");
  });

  it("analyzes Python diagnostics written to stdout while preserving the stream", async () => {
    const stdout = createMemoryWriter();
    const stderr = createMemoryWriter();
    const diagnostic = [
      "F401 [*] `json` imported but unused",
      " --> src/app.py:1:8",
      "  |",
      "1 | import json",
      "  |        ^^^^",
    ].join("\n");

    const code = await executeRunCommand(
      process.execPath,
      ["-e", `process.stdout.write(${JSON.stringify(diagnostic)}); process.exit(1);`],
      {
        stdout: stdout.stream,
        stderr: stderr.stream,
        stdin: null,
        language: "python",
        deterministic: true,
        configPath: "/tmp/bugbanter-m2-no-config.yaml",
      },
    );

    expect(code).toBe(1);
    expect(stdout.getText()).toContain("F401");
    expect(stderr.getText()).toContain("[BugBanter] logic");
    expect(stderr.getText()).toContain("Pythonic Pragmatist");
  });

  it("does not misclassify a real command that exits with code 127", async () => {
    const stdout = createMemoryWriter();
    const stderr = createMemoryWriter();
    const code = await executeRunCommand(
      process.execPath,
      ["-e", "process.exit(127)"],
      { stdout: stdout.stream, stderr: stderr.stream, stdin: null, format: "json" },
    );
    expect(code).toBe(127);
    expect(stderr.getText()).toBe("");
  });

  it("writes adapter failures with a real line ending", async () => {
    const stdout = createMemoryWriter();
    const stderr = createMemoryWriter();
    const failingAdapter: DiagnosticAdapterContract = {
      id: "test-failing-adapter",
      sourceKind: "runtime",
      supportedTools: ["node"],
      detect: () => {
        throw new Error("synthetic detector failure");
      },
      parse: () => [],
    };

    await executeRunCommand(
      process.execPath,
      ["-e", "process.stderr.write('DIAGNOSTIC_MARKER')"],
      {
        stdout: stdout.stream,
        stderr: stderr.stream,
        stdin: null,
        adapters: [failingAdapter],
      },
    );

    expect(stderr.getText()).toContain("synthetic detector failure\n");
    expect(stderr.getText()).not.toContain("synthetic detector failure\\n");
  });

  it("uses adapters supplied by the caller in the real CLI execution path", async () => {
    const stdout = createMemoryWriter();
    const stderr = createMemoryWriter();
    const customAdapter: DiagnosticAdapterContract = {
      id: "test-runtime-adapter",
      sourceKind: "runtime",
      supportedTools: ["node"],
      detect: (input) => input.text.includes("BUGBANTER_TEST_DIAGNOSTIC"),
      parse: (_input, context) => [
        createCommandNotFoundEvent({
          command: "test-runtime",
          shell: "unknown",
          originalMessage: "BUGBANTER_TEST_DIAGNOSTIC",
          code: "TEST_DIAGNOSTIC",
          timestamp: context.timestamp,
          confidence: 1,
        }),
      ],
    };

    const code = await executeRunCommand(
      process.execPath,
      ["-e", "process.stderr.write('BUGBANTER_TEST_DIAGNOSTIC'); process.exit(2)"],
      {
        stdout: stdout.stream,
        stderr: stderr.stream,
        stdin: null,
        adapters: [customAdapter],
        deterministic: true,
      },
    );

    expect(code).toBe(2);
    expect(stderr.getText()).toContain("[BugBanter]");
    expect(stderr.getText()).toContain("test-runtime");
  });

  it("uses the Python adapter and Pythonic developer archetype in the run pipeline", async () => {
    const stdout = createMemoryWriter();
    const stderr = createMemoryWriter();
    const pythonTraceback = [
      "Traceback (most recent call last):",
      '  File "demo.py", line 3, in main',
      "    total = 10 / count",
      "ZeroDivisionError: division by zero",
    ].join("\n");

    const code = await executeRunCommand(
      process.execPath,
      ["-e", `process.stderr.write(${JSON.stringify(pythonTraceback)}); process.exit(1);`],
      {
        stdout: stdout.stream,
        stderr: stderr.stream,
        stdin: null,
        language: "python",
        deterministic: true,
        configPath: "/tmp/bugbanter-milestone2-missing-config.yaml",
      },
    );

    expect(code).toBe(1);
    expect(stderr.getText()).toContain("[BugBanter] runtime-exception");
    expect(stderr.getText()).toContain("The Pythonic Pragmatist");
    expect(stderr.getText()).toContain("ZeroDivisionError");
  });

  it("streams large output while keeping stderr capture bounded", async () => {
    const stdout = createMemoryWriter();
    const stderr = createMemoryWriter();
    const result = await runSupervisedProcess({
      command: process.execPath,
      args: [
        "-e",
        "process.stdout.write('o'.repeat(200000)); process.stderr.write('e'.repeat(200000));",
      ],
      stdin: null,
      stdout: stdout.stream,
      stderr: stderr.stream,
      maxCapturedStdoutBytes: 2048,
      maxCapturedStderrBytes: 1024,
    });

    expect(result.exitCode).toBe(0);
    expect(stdout.getText()).toHaveLength(200000);
    expect(stderr.getText()).toHaveLength(200000);
    expect(result.capturedStdout).toHaveLength(2048);
    expect(result.stdoutTruncated).toBe(true);
    expect(result.capturedStderr).toHaveLength(1024);
    expect(result.stderrTruncated).toBe(true);
  });

  it("forwards stdin and preserves arguments containing spaces and Unicode", async () => {
    const stdout = createMemoryWriter();
    const stderr = createMemoryWriter();
    const input = Readable.from(["input-data"]);
    const stdinResult = await runSupervisedProcess({
      command: process.execPath,
      args: [
        "-e",
        "let value=''; process.stdin.setEncoding('utf8'); process.stdin.on('data', chunk => value += chunk); process.stdin.on('end', () => { process.stdout.write(value); process.stderr.write('captured diagnostic'); });",
      ],
      stdin: input,
      stdout: stdout.stream,
      stderr: stderr.stream,
    });
    expect(stdinResult.exitCode).toBe(0);
    expect(stdinResult.interactive).toBe(false);
    expect(stdinResult.capturedStderr).toBe("captured diagnostic");
    expect(stdout.getText()).toBe("input-data");

    const argumentOutput = createMemoryWriter();
    const argumentResult = await runSupervisedProcess({
      command: process.execPath,
      args: ["-e", "process.stdout.write(process.argv[1] ?? '')", "folder with spaces/Ω"],
      stdin: null,
      stdout: argumentOutput.stream,
      stderr: createMemoryWriter().stream,
    });
    expect(argumentResult.exitCode).toBe(0);
    expect(argumentOutput.getText()).toBe("folder with spaces/Ω");
  });

  it("terminates an active child when its abort signal is triggered", async () => {
    const abort = new AbortController();
    const stdout = createMemoryWriter();
    const stderr = createMemoryWriter();
    const pending = runSupervisedProcess({
      command: process.execPath,
      args: ["-e", "setInterval(() => undefined, 1000)"],
      stdin: null,
      stdout: stdout.stream,
      stderr: stderr.stream,
      abortSignal: abort.signal,
    });
    setTimeout(() => abort.abort(), 100);
    const result = await pending;
    expect(
      result.signal === "SIGTERM" ||
        (process.platform === "win32" && result.exitCode !== null),
    ).toBe(true);
  });

  it("maps signal termination to conventional shell exit codes", () => {
    expect(signalExitCode("SIGINT")).toBe(130);
    expect(signalExitCode("SIGTERM")).toBe(143);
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
        language: "python",
        archetype: "ownership-coach",
      }),
    ).toMatchObject({
      personality: "mentor",
      roastLevel: 2,
      format: "terminal",
      quiet: true,
      color: false,
      interactive: false,
    });

    expect(parseRunCliOptions({ interactive: true }).interactive).toBe(true);
  });
});
