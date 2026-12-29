import { z } from "zod";

export const SourcePositionSchema = z.object({
  line: z.number().int().positive(),
  column: z.number().int().positive().optional(),
});

export const DiagnosticLocationSchema = z.object({
  file: z.string().min(1).optional(),
  line: z.number().int().positive().optional(),
  column: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
  endColumn: z.number().int().positive().optional(),
  snippet: z.string().optional(),
}).refine(
  (location) =>
    location.endLine === undefined ||
    location.line === undefined ||
    location.endLine >= location.line,
  { message: "endLine must not precede line", path: ["endLine"] },
);

export type SourcePosition = z.infer<typeof SourcePositionSchema>;
export type DiagnosticLocation = z.infer<typeof DiagnosticLocationSchema>;