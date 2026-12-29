import { Command } from "commander";

import { executeRunCommand, parseRunCliOptions } from "./commands/run.js";

export function createCliProgram(): Command {
  const program = new Command();

  program
    .name("bugbanter")
    .description(
      "Local-first, language-agnostic developer diagnostics companion.",
    )
    .version("0.1.0");

  program
    .command("run")
    .description("Execute a command and analyze supported diagnostics.")
    .option(
      "--personality <id>",
      "Personality to use (professor, sarcastic, angry, dark, mentor)",
      "sarcastic",
    )
    .option(
      "--roast-level <level>",
      "Humour intensity (0=professional, 1=gentle, 2=sarcastic, 3=dramatic)",
      "1",
    )
    .option(
      "--format <format>",
      "Diagnostic output format (terminal, json)",
      "terminal",
    )
    .option("--quiet", "Suppress banter and print authoritative explanations only")
    .option("--no-color", "Disable ANSI colours in diagnostic output")
    .option("--deterministic", "Use deterministic template selection")
    .option("--interactive", "Inherit the terminal for full-screen interactive programs; diagnostic capture is disabled")
    .argument("<command>", "Executable to run")
    .argument("[args...]", "Arguments forwarded to the executable")
    .action(
      async (
        command: string,
        args: string[],
        rawOptions: {
          personality?: string;
          roastLevel?: string;
          format?: string;
          quiet?: boolean;
          color?: boolean;
          deterministic?: boolean;
          interactive?: boolean;
        },
      ) => {
        const options = parseRunCliOptions(rawOptions);
        const exitCode = await executeRunCommand(command, args, options);
        process.exitCode = exitCode;
      },
    );

  return program;
}
