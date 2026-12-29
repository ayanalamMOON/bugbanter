import type { DiagnosticAdapterContract } from "@bugbanter/adapter-contract";
import {
  createCommandNotFoundEvent,
  shellCommandNotFoundAdapter,
} from "@bugbanter/adapters";
import { DiagnosticEngine } from "@bugbanter/core";
import {
  PersonalityEngine,
  PersonalityIdSchema,
  RoastLevelSchema,
  type PersonalityId,
  type RoastLevel,
} from "@bugbanter/personality";
import {
  renderDiagnosticJson,
  renderDiagnosticTerminal,
} from "@bugbanter/renderer";

import { runSupervisedProcess, signalExitCode } from "../terminal/process.js";

export type OutputFormat = "terminal" | "json";

export interface RunCommandOptions {
  readonly personality?: PersonalityId;
  readonly roastLevel?: RoastLevel;
  readonly format?: OutputFormat;
  readonly quiet?: boolean;
  readonly color?: boolean;
  readonly deterministic?: boolean;
  readonly cwd?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly stdin?: NodeJS.ReadableStream | null;
  readonly stdout?: NodeJS.WritableStream;
  readonly stderr?: NodeJS.WritableStream;
  readonly adapters?: readonly DiagnosticAdapterContract[];
  readonly abortSignal?: AbortSignal;
  readonly interactive?: boolean;
}

export interface ParsedRunCliOptions {
  readonly personality: PersonalityId;
  readonly roastLevel: RoastLevel;
  readonly format: OutputFormat;
  readonly quiet: boolean;
  readonly color: boolean;
  readonly deterministic: boolean;
  readonly interactive: boolean;
}

export function parseRunCliOptions(raw: {
  personality?: string;
  roastLevel?: string | number;
  format?: string;
  quiet?: boolean;
  color?: boolean;
  deterministic?: boolean;
  interactive?: boolean;
}): ParsedRunCliOptions {
  const personalityResult = PersonalityIdSchema.safeParse(
    raw.personality ?? "sarcastic",
  );
  if (!personalityResult.success) {
    throw new Error(
      `Invalid personality "${raw.personality}". Expected one of: professor, sarcastic, angry, dark, mentor.`,
    );
  }

  const parsedLevel =
    raw.roastLevel === undefined ? 1 : Number(raw.roastLevel);
  const levelResult = RoastLevelSchema.safeParse(parsedLevel);
  if (!levelResult.success) {
    throw new Error(
      `Invalid roast level "${raw.roastLevel}". Expected 0, 1, 2, or 3.`,
    );
  }

  const format = raw.format ?? "terminal";
  if (format !== "terminal" && format !== "json") {
    throw new Error(`Invalid format "${format}". Expected "terminal" or "json".`);
  }

  const isTty = Boolean(process.stderr.isTTY);
  const noColorEnv = Boolean(process.env["NO_COLOR"]);
  const color = raw.color ?? (isTty && !noColorEnv);

  return {
    personality: personalityResult.data,
    roastLevel: levelResult.data,
    format,
    quiet: Boolean(raw.quiet),
    color,
    deterministic: Boolean(raw.deterministic),
    interactive: Boolean(raw.interactive),
  };
}

export async function executeRunCommand(
  command: string,
  args: readonly string[],
  options: RunCommandOptions = {},
): Promise<number> {
  const stderr = options.stderr ?? process.stderr;
  const personality = options.personality ?? "sarcastic";
  const roastLevel = options.roastLevel ?? 1;
  const format = options.format ?? "terminal";
  const quiet = Boolean(options.quiet);
  const color = options.color ?? false;
  const deterministic = Boolean(options.deterministic);

  const result = await runSupervisedProcess({
    command,
    args,
    cwd: options.cwd,
    env: options.env,
    stdin: options.stdin,
    stdout: options.stdout,
    stderr,
    abortSignal: options.abortSignal,
    interactive: options.interactive ?? false,
  });

  if (result.ioError && !result.spawnError) {
    stderr.write(`[BugBanter] Process I/O warning: ${result.ioError.message}\n`);
  }

  const engine = new DiagnosticEngine(
    options.adapters ?? [shellCommandNotFoundAdapter],
  );
  const personalityEngine = new PersonalityEngine();
  const diagnostics = [];

  if (result.spawnError?.code === "ENOENT") {
    stderr.write(`${command}: command not found\n`);
    diagnostics.push(
      createCommandNotFoundEvent({
        command,
        shell: "unknown",
        originalMessage: result.spawnError.message,
        code: "ENOENT",
        exitCode: result.exitCode,
        signal: result.signal,
        confidence: 0.98,
        provenance: "native-code",
      }),
    );
  } else if (result.spawnError) {
    stderr.write(`${command}: ${result.spawnError.message}\n`);
  } else if (!result.interactive && result.capturedStderr.length > 0) {
    const pipelineResult = await engine.analyze({
      text: result.capturedStderr,
      command,
      args,
      exitCode: result.exitCode,
      signal: result.signal,
      cwd: options.cwd ?? process.cwd(),
      stream: "stderr",
      truncated: result.stderrTruncated,
    });
    diagnostics.push(...pipelineResult.diagnostics);
    for (const error of pipelineResult.errors) {
      const adapter = error.adapterId ? ` "${error.adapterId}"` : "";
      stderr.write(`[BugBanter] Adapter${adapter} ${error.stage} failed: ${error.message}\n`);
    }
  }

  for (const event of diagnostics) {
    const response = personalityEngine.respond(event, {
      personality,
      roastLevel: quiet ? 0 : roastLevel,
      deterministic,
    });
    const rendered =
      format === "json"
        ? renderDiagnosticJson(event, response)
        : renderDiagnosticTerminal(event, response, {
            color,
            quiet,
            width: process.stderr.columns ?? 80,
          });
    stderr.write(`${rendered}\n`);
  }

  return result.signal ? signalExitCode(result.signal) : (result.exitCode ?? 1);
}
