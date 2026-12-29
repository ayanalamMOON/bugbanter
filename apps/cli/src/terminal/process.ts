import { spawn } from "node:child_process";

import { BoundedTextCollector } from "./streams.js";

export interface SupervisedProcessOptions {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly stdin?: NodeJS.ReadableStream | null;
  readonly stdout?: NodeJS.WritableStream;
  readonly stderr?: NodeJS.WritableStream;
  readonly maxCapturedStderrBytes?: number;
}

export interface SupervisedProcessResult {
  readonly exitCode: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly capturedStderr: string;
  readonly stderrTruncated: boolean;
  readonly spawnError?: NodeJS.ErrnoException;
}

export function runSupervisedProcess(
  options: SupervisedProcessOptions,
): Promise<SupervisedProcessResult> {
  const stdoutTarget = options.stdout ?? process.stdout;
  const stderrTarget = options.stderr ?? process.stderr;
  const stdinSource = options.stdin === undefined ? process.stdin : options.stdin;
  const stderrCollector = new BoundedTextCollector(options.maxCapturedStderrBytes);

  return new Promise((resolve) => {
    const child = spawn(options.command, [...options.args], {
      cwd: options.cwd ?? process.cwd(),
      env: options.env ?? process.env,
      shell: false,
      stdio: ["pipe", "pipe", "pipe"],
    });

    let settled = false;
    let spawnError: NodeJS.ErrnoException | undefined;

    const onSigInt = (): void => {
      if (!child.killed) {
        child.kill("SIGINT");
      }
    };
    const onSigTerm = (): void => {
      if (!child.killed) {
        child.kill("SIGTERM");
      }
    };

    const cleanup = (): void => {
      process.removeListener("SIGINT", onSigInt);
      process.removeListener("SIGTERM", onSigTerm);
      if (stdinSource && child.stdin) {
        stdinSource.unpipe(child.stdin);
      }
    };

    const finish = (
      exitCode: number | null,
      signal: NodeJS.Signals | null,
    ): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve({
        exitCode,
        signal,
        capturedStderr: stderrCollector.toString(),
        stderrTruncated: stderrCollector.isTruncated(),
        spawnError,
      });
    };

    process.on("SIGINT", onSigInt);
    process.on("SIGTERM", onSigTerm);

    if (stdinSource && child.stdin) {
      stdinSource.pipe(child.stdin);
      child.stdin.on("error", () => {
        // Child may exit before consuming all piped stdin; exit code preserves child outcome.
      });
    } else if (child.stdin) {
      child.stdin.end();
    }

    if (child.stdout) {
      child.stdout.on("data", (chunk: Buffer) => {
        stdoutTarget.write(chunk);
      });
    }

    if (child.stderr) {
      child.stderr.on("data", (chunk: Buffer) => {
        stderrCollector.append(chunk);
        stderrTarget.write(chunk);
      });
    }

    child.on("error", (err: NodeJS.ErrnoException) => {
      spawnError = err;
      const fallbackExitCode = err.code === "ENOENT" ? 127 : 1;
      finish(fallbackExitCode, null);
    });

    child.on("close", (code, signal) => {
      finish(code, signal);
    });
  });
}
