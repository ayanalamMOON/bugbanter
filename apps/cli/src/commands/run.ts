import type { DiagnosticAdapterContract } from "@bugbanter/adapter-contract";
import { loadUserConfig } from "@bugbanter/configuration";
import {
  createCommandNotFoundEvent,
  inferPythonTool,
  pythonDiagnosticAdapter,
  shellCommandNotFoundAdapter,
} from "@bugbanter/adapters";
import { DiagnosticEngine } from "@bugbanter/core";
import {
  DeveloperArchetypeIdSchema,
  inferLanguageFromCommand,
  LanguageIdSchema,
  PersonalityEngine,
  PersonalityIdSchema,
  RoastLevelSchema,
  type DeveloperArchetypeId,
  type LanguageId,
  type PersonalityId,
  type RoastLevel,
  resolveDeveloperPersona,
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
  readonly language?: LanguageId;
  readonly archetype?: DeveloperArchetypeId;
  /** Test seam for isolated configuration files; not exposed as a CLI option. */
  readonly configPath?: string;
}

export interface ParsedRunCliOptions {
  readonly personality?: PersonalityId;
  readonly roastLevel?: RoastLevel;
  readonly format: OutputFormat;
  readonly quiet: boolean;
  readonly color: boolean;
  readonly deterministic: boolean;
  readonly interactive: boolean;
  readonly language?: LanguageId;
  readonly archetype?: DeveloperArchetypeId;
}

export function parseRunCliOptions(raw: {
  personality?: string;
  roastLevel?: string | number;
  format?: string;
  quiet?: boolean;
  color?: boolean;
  deterministic?: boolean;
  interactive?: boolean;
  language?: string;
  archetype?: string;
}): ParsedRunCliOptions {
  let personality: PersonalityId | undefined;
  if (raw.personality !== undefined) {
    const result = PersonalityIdSchema.safeParse(raw.personality);
    if (!result.success) {
      throw new Error(
        `Invalid personality "${raw.personality}". Expected one of: professor, sarcastic, angry, dark, mentor.`,
      );
    }
    personality = result.data;
  }

  let roastLevel: RoastLevel | undefined;
  if (raw.roastLevel !== undefined) {
    const result = RoastLevelSchema.safeParse(Number(raw.roastLevel));
    if (!result.success) {
      throw new Error(
        `Invalid roast level "${raw.roastLevel}". Expected 0, 1, 2, or 3.`,
      );
    }
    roastLevel = result.data;
  }

  const format = raw.format ?? "terminal";
  if (format !== "terminal" && format !== "json") {
    throw new Error(`Invalid format "${format}". Expected "terminal" or "json".`);
  }

  let language: LanguageId | undefined;
  if (raw.language !== undefined) {
    const result = LanguageIdSchema.safeParse(raw.language);
    if (!result.success) {
      throw new Error(
        `Invalid language "${raw.language}". Expected python, javascript, typescript, java, or rust.`,
      );
    }
    language = result.data;
  }

  let archetype: DeveloperArchetypeId | undefined;
  if (raw.archetype !== undefined) {
    const result = DeveloperArchetypeIdSchema.safeParse(raw.archetype);
    if (!result.success) {
      throw new Error(
        `Invalid archetype "${raw.archetype}". Run "bugbanter persona list" to inspect available archetypes.`,
      );
    }
    archetype = result.data;
  }

  const isTty = Boolean(process.stderr.isTTY);
  const noColorEnv = Boolean(process.env["NO_COLOR"]);
  const color = raw.color ?? (isTty && !noColorEnv);

  return {
    personality,
    roastLevel,
    format,
    quiet: Boolean(raw.quiet),
    color,
    deterministic: Boolean(raw.deterministic),
    interactive: Boolean(raw.interactive),
    language,
    archetype,
  };
}

export async function executeRunCommand(
  command: string,
  args: readonly string[],
  options: RunCommandOptions = {},
): Promise<number> {
  const stderr = options.stderr ?? process.stderr;
  const quiet = Boolean(options.quiet);
  const color = options.color ?? false;
  const format = options.format ?? "terminal";
  const deterministic = Boolean(options.deterministic);
  const language = options.language ?? inferLanguageFromCommand(command, args);

  if (options.archetype && !language) {
    stderr.write(
      "[BugBanter] An archetype requires a known language. Use --language or a recognizable executable/script extension.\n",
    );
    return 2;
  }

  let developerPersona:
    | ReturnType<typeof resolveDeveloperPersona>
    | undefined;
  if (language) {
    try {
      const config = await loadUserConfig({ path: options.configPath });
      const override = config.languages[language];
      developerPersona = resolveDeveloperPersona(language, {
        archetype: options.archetype ?? override?.archetype,
        personality: options.personality ?? override?.personality,
        roastLevel: options.roastLevel ?? override?.roastLevel,
      });
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      stderr.write(
        `[BugBanter] Could not load language persona configuration: ${reason}. Built-in defaults will be used.\n`,
      );
      developerPersona = resolveDeveloperPersona(language, {
        archetype: options.archetype,
        personality: options.personality,
        roastLevel: options.roastLevel,
      });
    }
  }

  const personality = options.personality ?? developerPersona?.personality ?? "sarcastic";
  const roastLevel = options.roastLevel ?? developerPersona?.roastLevel ?? 1;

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
    options.adapters ?? [shellCommandNotFoundAdapter, pythonDiagnosticAdapter],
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
    stderr.write(`${command}: ${result.spawnError.message}\\n`);
  } else if (!result.interactive) {
    const outputStreams = [
      {
        text: result.capturedStdout,
        stream: "stdout" as const,
        truncated: result.stdoutTruncated,
      },
      {
        text: result.capturedStderr,
        stream: "stderr" as const,
        truncated: result.stderrTruncated,
      },
    ];

    const seenFingerprints = new Set<string>();
    for (const output of outputStreams) {
      if (!output.text.trim()) {
        continue;
      }
      const pipelineResult = await engine.analyze({
        text: output.text,
        command,
        args,
        exitCode: result.exitCode,
        signal: result.signal,
        cwd: options.cwd ?? process.cwd(),
        stream: output.stream,
        truncated: output.truncated,
        toolName:
          language === "python"
            ? inferPythonTool({ text: output.text, command, args }) ?? "python"
            : undefined,
      });
      for (const event of pipelineResult.diagnostics) {
        if (!seenFingerprints.has(event.fingerprint)) {
          seenFingerprints.add(event.fingerprint);
          diagnostics.push(event);
        }
      }
      for (const error of pipelineResult.errors) {
        const adapter = error.adapterId ? ` "${error.adapterId}"` : "";
        stderr.write(
          `[BugBanter] Adapter${adapter} ${error.stage} failed: ${error.message}\\n`,
        );
      }
    }
  }

  for (const event of diagnostics) {
    const response = personalityEngine.respond(event, {
      personality,
      roastLevel: quiet ? 0 : roastLevel,
      deterministic,
      language: developerPersona?.language,
      archetype: developerPersona?.id,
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
