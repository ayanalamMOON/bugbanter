#!/usr/bin/env node
import { createCliProgram } from "./bootstrap.js";

const program = createCliProgram();

program.parseAsync(process.argv).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`bugbanter error: ${message}\n`);
  process.exitCode = 1;
});
