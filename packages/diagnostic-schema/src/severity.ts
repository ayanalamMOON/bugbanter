import { z } from "zod";

export const SeveritySchema = z.enum([
  "debug",
  "info",
  "warning",
  "error",
  "fatal",
]);

export type Severity = z.infer<typeof SeveritySchema>;