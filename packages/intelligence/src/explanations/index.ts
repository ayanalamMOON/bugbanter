import {
  DiagnosticEventSchema,
  type DiagnosticCategory,
} from "@bugbanter/diagnostic-schema";

export interface DiagnosticExplanation {
  readonly summary: string;
  readonly detail: string;
  readonly confidence: number;
  readonly evidence: readonly string[];
}

const CATEGORY_DETAILS: Record<DiagnosticCategory, string> = {
  syntax: "The source could not be parsed according to the language or tool's syntax rules.",
  "undefined-symbol": "A name or symbol used by the program could not be resolved in the reported context.",
  "type-mismatch": "An operation or value does not match the type contract expected at this point.",
  "missing-dependency": "A required module, package, or other dependency could not be found or loaded.",
  "runtime-exception": "Execution stopped because the program or runtime raised an exception.",
  logic: "The diagnostic points to behavior or a result that may violate the program's intended logic.",
  "async-concurrency": "The diagnostic concerns asynchronous execution, task coordination, or shared state.",
  "test-failure": "A test or assertion reported that observed behavior differed from its expectation.",
  security: "A security-related diagnostic was reported; review its native details before taking action.",
  "build-shell-config": "A build, shell, or configuration step reported a problem.",
  unknown: "The available evidence does not support a more specific explanation.",
};

export function explainDiagnostic(input: unknown): DiagnosticExplanation {
  const diagnostic = DiagnosticEventSchema.parse(input);
  const { category } = diagnostic;
  const evidence = [
    `Category: ${category}.`,
    `Classification provenance: ${diagnostic.classification.provenance}.`,
  ];

  if (diagnostic.location?.file !== undefined || diagnostic.location?.line !== undefined) {
    const file = diagnostic.location.file ?? "unknown file";
    const line = diagnostic.location.line === undefined
      ? ""
      : `:${diagnostic.location.line}`;
    const column = diagnostic.location.column === undefined
      ? ""
      : `:${diagnostic.location.column}`;
    evidence.push(`Reported location: ${file}${line}${column}.`);
  }

  return {
    summary: `Diagnostic categorized as ${category}.`,
    detail: CATEGORY_DETAILS[category],
    confidence: diagnostic.classification.confidence,
    evidence,
  };
}