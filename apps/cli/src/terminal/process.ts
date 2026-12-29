import { spawn, type ChildProcess } from "node:child_process";
import { constants } from "node:os";

import { BoundedTextCollector } from "./streams.js";

export interface SupervisedProcessOptions {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly stdin?: NodeJS.ReadableStream | null;
  readonly stdout?: NodeJS.WritableStream;
  readonly stderr?: NodeJS.WritableStream;
  readonly maxCapturedStdoutBytes?: number;
  readonly maxCapturedStderrBytes?: number;
  readonly interactive?: boolean;
  readonly abortSignal?: AbortSignal;
}

export interface SupervisedProcessResult {
  readonly exitCode: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly capturedStdout: string;
  readonly stdoutTruncated: boolean;
  readonly capturedStderr: string;
  readonly stderrTruncated: boolean;
  readonly interactive: boolean;
  readonly spawnError?: NodeJS.ErrnoException;
  readonly ioError?: Error;
}

export function signalExitCode(signal: NodeJS.Signals | null): number {
  if (!signal) {
    return 1;
  }

  const signalNumber =
    constants.signals[signal as keyof typeof constants.signals];
  return typeof signalNumber === "number" ? 128 + signalNumber : 1;
}

function terminateWindowsProcessTree(
  child: ChildProcess,
  signal: NodeJS.Signals,
): void {
  if (child.pid === undefined) {
    child.kill(signal);
    return;
  }

  const killer = spawn(
    "taskkill.exe",
    ["/PID", String(child.pid), "/T", "/F"],
    { shell: false, stdio: "ignore", windowsHide: true },
  );
  killer.once("error", () => child.kill(signal));
  killer.once("close", (code) => {
    if (code !== 0 && !child.killed) {
      child.kill(signal);
    }
  });
}

export function runSupervisedProcess(
  options: SupervisedProcessOptions,
): Promise<SupervisedProcessResult> {
  const stdoutTarget = options.stdout ?? process.stdout;
  const stderrTarget = options.stderr ?? process.stderr;
  const stdinSource = options.stdin === undefined ? process.stdin : options.stdin;
  const stdoutCollector = new BoundedTextCollector(options.maxCapturedStdoutBytes);
  const stderrCollector = new BoundedTextCollector(options.maxCapturedStderrBytes);

  // Observed mode is the default even in a TTY: stdout/stderr must remain
  // observable so diagnostics can be parsed. Full TTY inheritance is opt-in
  // for interactive TUIs that require terminal control sequences.
  const interactive = options.interactive ?? false;

  let child: ChildProcess;
  try {
    child = spawn(options.command, [...options.args], {
      cwd: options.cwd ?? process.cwd(),
      env: options.env ?? process.env,
      shell: false,
      detached: !interactive && process.platform !== "win32",
      windowsHide: !interactive,
      stdio: interactive ? "inherit" : ["pipe", "pipe", "pipe"],
    });
  } catch (cause) {
    const spawnError =
      cause instanceof Error
        ? (cause as NodeJS.ErrnoException)
        : (new Error("Unable to start child process") as NodeJS.ErrnoException);
    return Promise.resolve({
      exitCode: 1,
      signal: null,
      capturedStdout: "",
      stdoutTruncated: false,
      capturedStderr: "",
      stderrTruncated: false,
      interactive,
      spawnError,
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    let terminationRequested = false;
    let spawnError: NodeJS.ErrnoException | undefined;
    let ioError: Error | undefined;

    const terminate = (signal: NodeJS.Signals): void => {
      if (terminationRequested || settled) {
        return;
      }
      terminationRequested = true;

      if (process.platform === "win32") {
        terminateWindowsProcessTree(child, signal);
        return;
      }

      if (!interactive && child.pid !== undefined) {
        try {
          // Non-interactive children lead their own process group. Signalling the
          // group prevents grandchildren from surviving the wrapped command.
          process.kill(-child.pid, signal);
          return;
        } catch {
          // The child may have exited between the signal and this call.
        }
      }

      child.kill(signal);
    };

    const onSigInt = (): void => terminate("SIGINT");
    const onSigTerm = (): void => terminate("SIGTERM");
    const onAbort = (): void => terminate("SIGTERM");
    const onStdinError = (error: Error): void => {
      ioError ??= error;
      terminate("SIGTERM");
    };
    const onChildStdinError = (error: NodeJS.ErrnoException): void => {
      // EPIPE is normal when a child intentionally stops reading stdin early.
      if (error.code !== "EPIPE") {
        ioError ??= error;
        terminate("SIGTERM");
      }
    };
    const onOutputError = (error: Error): void => {
      ioError ??= error;
      terminate("SIGTERM");
    };

    const cleanup = (): void => {
      if (!interactive) {
        process.removeListener("SIGINT", onSigInt);
        process.removeListener("SIGTERM", onSigTerm);
        stdinSource?.unpipe(child.stdin ?? undefined);
        child.stdout?.unpipe(stdoutTarget);
        child.stderr?.unpipe(stderrTarget);
      }
      options.abortSignal?.removeEventListener("abort", onAbort);
      stdinSource?.removeListener("error", onStdinError);
      stdoutTarget.removeListener("error", onOutputError);
      if (stderrTarget !== stdoutTarget) {
        stderrTarget.removeListener("error", onOutputError);
      }
      child.stdin?.removeListener("error", onChildStdinError);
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
        capturedStdout: stdoutCollector.toString(),
        stdoutTruncated: stdoutCollector.isTruncated(),
        capturedStderr: stderrCollector.toString(),
        stderrTruncated: stderrCollector.isTruncated(),
        interactive,
        spawnError,
        ioError,
      });
    };

    if (!interactive) {
      process.on("SIGINT", onSigInt);
      process.on("SIGTERM", onSigTerm);
      stdoutTarget.on("error", onOutputError);
      if (stderrTarget !== stdoutTarget) {
        stderrTarget.on("error", onOutputError);
      }

      if (stdinSource && child.stdin) {
        stdinSource.on("error", onStdinError);
        stdinSource.pipe(child.stdin);
        child.stdin.on("error", onChildStdinError);
      } else {
        child.stdin?.end();
      }

      if (child.stdout) {
        child.stdout.on("data", (chunk: Buffer | string) => {
          stdoutCollector.append(chunk);
        });
        // Readable.pipe handles pause/resume when the destination applies backpressure.
        child.stdout.pipe(stdoutTarget, { end: false });
      }
      if (child.stderr) {
        child.stderr.on("data", (chunk: Buffer | string) => {
          stderrCollector.append(chunk);
        });
        child.stderr.pipe(stderrTarget, { end: false });
      }
    }

    if (options.abortSignal) {
      if (options.abortSignal.aborted) {
        onAbort();
      } else {
        options.abortSignal.addEventListener("abort", onAbort, { once: true });
      }
    }

    child.once("error", (error: NodeJS.ErrnoException) => {
      spawnError = error;
      finish(error.code === "ENOENT" ? 127 : 1, null);
    });

    child.once("close", (code, signal) => {
      finish(code, signal);
    });
  });
}
