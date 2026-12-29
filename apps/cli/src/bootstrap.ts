import { Command } from "commander";

import { registerPersonaCommand } from "./commands/persona.js";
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
    )
    .option(
      "--roast-level <level>",
      "Humour intensity (0=professional, 1=gentle, 2=sarcastic, 3=dramatic)",
    )
    .option(
      "--format <format>",
      "Diagnostic output format (terminal, json)",
      "terminal",
    )
    .option("--quiet", "Suppress banter and print authoritative explanations only")
    .option("--no-color", "Disable ANSI colours in diagnostic output")
    .option("--deterministic", "Use deterministic template selection")
    .option("--language <language>", "Override language inference (python, javascript, typescript, java, rust)")
    .option("--archetype <id>", "Override the language's developer archetype for this run")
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
          language?: string;
          archetype?: string;
        },
      ) => {
        const options = parseRunCliOptions(rawOptions);
        const exitCode = await executeRunCommand(command, args, options);
        process.exitCode = exitCode;
      },
    );

  registerPersonaCommand(program);

  return program;
}
