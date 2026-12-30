# Intelligence package

`@bugbanter/intelligence` provides deterministic, local analysis over the canonical
diagnostic event. It does not parse compiler output, execute suggested fixes, or edit source
files.

## Typo suggestions

`analyzeDiagnosticContext()` accepts a validated diagnostic, the unresolved identifier
reported by an upstream adapter or language server, and the identifiers visible in that
diagnostic's lexical scope. It adds a suggestion only for `undefined-symbol` events and only
when one candidate is a sufficiently close, unambiguous spelling match. Existing suggestions
and the original diagnostic message are preserved.

`findTypoCandidates()` exposes the ranked candidates for callers that need to display or
inspect the matching evidence. It uses bounded optimal-string-alignment distance, so adjacent
transpositions are recognized while very distant names are rejected. Inputs are bounded, and
candidate names are treated as case-sensitive identifiers. `createTypoSuggestions()` converts
the best unambiguous match into a schema-compatible, heuristic suggestion.

The package intentionally does not guess an unresolved name by parsing free-form diagnostic
text or scrape every identifier from source text. Adapters and editor integrations must pass
the actual unresolved symbol and visible symbols from reliable compiler, AST, or scope
information; candidates alone are not proof that a replacement is semantically correct.

## Explanations and correction previews

`explainDiagnostic()` provides a conservative category-level explanation and carries through
the classifier's confidence and provenance. The original diagnostic remains authoritative.
`createCorrectionPreviews()` exposes replacement suggestions as unapplied previews; applying
edits is outside this package's responsibility.

All public APIs are exported from the package root. Inputs originating outside the package are
validated at the boundary with the diagnostic schema or suggestion schema.
