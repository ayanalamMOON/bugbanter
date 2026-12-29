import { z } from "zod";

export const DiagnosticCategorySchema = z.enum([
  "syntax",
  "undefined-symbol",
  "type-mismatch",
  "missing-dependency",
  "runtime-exception",
  "logic",
  "async-concurrency",
  "test-failure",
  "security",
  "build-shell-config",
  "unknown",
]);

export type DiagnosticCategory = z.infer<typeof DiagnosticCategorySchema>;