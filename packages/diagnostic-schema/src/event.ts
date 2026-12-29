import { z } from "zod";

import { DiagnosticCategorySchema } from "./category.js";
import { DiagnosticLocationSchema } from "./location.js";
import { SeveritySchema } from "./severity.js";

export const SourceKindSchema = z.enum([
  "shell",
  "compiler",
  "runtime",
  "linter",
  "test",
  "language-server",
  "sarif",
  "lsp",
  "unknown",
]);

export const SourceMetadataSchema = z.object({
  adapter: z.string().min(1),
  sourceKind: SourceKindSchema,
  toolName: z.string().min(1).optional(),
  toolVersion: z.string().min(1).optional(),
  language: z.string().min(1).optional(),
  ecosystem: z.string().min(1).optional(),
});

export const OriginalDiagnosticSchema = z.object({
  message: z.string(),
  code: z.string().min(1).optional(),
});

export const EvidenceSuggestionSchema = z.object({
  description: z.string().min(1),
  replacement: z.string().optional(),
  confidence: z.number().min(0).max(1),
  provenance: z.enum(["compiler", "rule", "context", "heuristic", "unknown"]),
});

export const ClassificationSchema = z.object({
  confidence: z.number().min(0).max(1),
  provenance: z.enum(["native-code", "rule", "heuristic", "unknown"]),
});

export const DiagnosticEventSchema = z.object({
  schemaVersion: z.literal("1.0"),
  id: z.string().min(1),
  fingerprint: z.string().min(1),
  timestamp: z.string().datetime(),
  source: SourceMetadataSchema,
  original: OriginalDiagnosticSchema,
  severity: SeveritySchema,
  category: DiagnosticCategorySchema,
  location: DiagnosticLocationSchema.optional(),
  related: z.array(z.object({
    message: z.string(),
    location: DiagnosticLocationSchema.optional(),
  })).default([]),
  sourceSnippet: z.string().optional(),
  stackTrace: z.string().optional(),
  suggestions: z.array(EvidenceSuggestionSchema).default([]),
  classification: ClassificationSchema,
  raw: z.record(z.string(), z.unknown()).optional(),
}).passthrough();

export type SourceKind = z.infer<typeof SourceKindSchema>;
export type SourceMetadata = z.infer<typeof SourceMetadataSchema>;
export type OriginalDiagnostic = z.infer<typeof OriginalDiagnosticSchema>;
export type EvidenceSuggestion = z.infer<typeof EvidenceSuggestionSchema>;
export type Classification = z.infer<typeof ClassificationSchema>;
export type DiagnosticEvent = z.infer<typeof DiagnosticEventSchema>;