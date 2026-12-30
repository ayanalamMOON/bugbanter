# Intelligence: Context-Aware Typo Suggestions

## 1. Task and objective

Implement working behavior in `@bugbanter/intelligence`, especially deterministic typo
detection and evidence-backed suggestions for unresolved identifiers, without adding
compiler-specific parsing or automatic source edits.

## 2. Implementation completed

- Added bounded optimal-string-alignment matching with adjacent-transposition support, identifier
  validation, length and candidate-count limits, ranking, and conservative similarity scores.
- Added a suggestion generator that suppresses low-confidence and near-tied matches.
- Added diagnostic context enrichment for `undefined-symbol` events, preserving the input event
  and existing suggestions.
- Added category-level explanations that carry classifier confidence/provenance and location.
- Added unapplied correction previews for validated replacement suggestions.
- Published the package root export and added the diagnostic-schema workspace dependency.
- Documented API expectations and limitations in `docs/intelligence.md`.

## 3. Files created

- `packages/intelligence/src/index.ts` — public API exports.
- `packages/intelligence/src/index.test.ts` — behavior and boundary tests.
- `docs/intelligence.md` — public usage expectations and limitations.
- `docs/implementation-log/2026-12-30-intelligence-typo-suggestions.md` — this summary.

## 4. Files modified or removed

- `packages/intelligence/package.json` — added package exports and the schema dependency.
- `pnpm-lock.yaml` — recorded the workspace dependency link.
- `packages/intelligence/src/context-analysis/index.ts` — implemented validated undefined-symbol
  enrichment.
- `packages/intelligence/src/typo-detection/index.ts` — implemented bounded candidate ranking.
- `packages/intelligence/src/suggestions/index.ts` — implemented conservative suggestions.
- `packages/intelligence/src/explanations/index.ts` — implemented normalized-category
  explanations.
- `packages/intelligence/src/corrections/index.ts` — implemented unapplied previews.
- `docs/implementation-log/INDEX.md` — indexed this implementation.

## 5. Design decisions

- The intelligence layer receives an unresolved name and visible symbol candidates from its
  caller instead of parsing compiler messages or source text. This preserves adapter boundaries
  and avoids claiming that identifiers found in comments or strings are in scope.
- Candidate matching is case-sensitive and capped at 5,000 symbols / 256 identifier characters.
  Close ties yield no suggestion rather than a potentially misleading replacement.
- Correction previews are descriptive values only; no API applies edits or executes a fix.
- No additional runtime dependency was introduced; validation reuses
  `@bugbanter/diagnostic-schema`.

## 6. Tests added

- Typo tests cover transposed-character ranking, weak and ambiguous matches, invalid names,
  candidate bounds, and invalid result limits.
- Context tests cover event enrichment without mutation, category gating, and malformed-event
  rejection, plus preserving an existing compiler suggestion without duplication.
- Correction tests verify that suggestions without replacements are omitted and actual
  replacements remain unapplied.
- Explanation tests verify normalized category, classifier confidence/provenance, and location.

## 7. Validation executed

- `git diff --check` — passed.
- `node -e "const fs=require('node:fs'); JSON.parse(fs.readFileSync('packages/intelligence/package.json','utf8')); console.log('package.json parses')"` — passed.
- `node --experimental-strip-types --input-type=module -e "import assert from 'node:assert/strict'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path'; const typo = await import(pathToFileURL(resolve('packages\\intelligence\\src\\typo-detection\\index.ts'))); assert.equal(typo.findTypoCandidates('pritn', ['print'])[0]?.distance, 1); assert.equal(typo.findTypoCandidates('pring', ['print', 'prong']).length, 2); assert.equal(typo.findTypoCandidates('café', ['caffé'])[0]?.distance, 1); assert.equal(typo.findTypoCandidates('cat', ['car'])[0]?.distance, 1); assert.throws(() => typo.findTypoCandidates('not an identifier', []), TypeError); console.log('typo detection smoke checks passed');"` — passed against the real typo-detection module using Node's TypeScript stripping.
- `pnpm.cmd --filter @bugbanter/intelligence test` — failed to start because the pnpm shim references missing `C:\nvm4w\nodejs\node_modules\pnpm\bin\pnpm.cjs`.
- `pnpm install --lockfile-only` — failed because PowerShell blocked the `pnpm.ps1` shim with `AuthorizationManager check failed`.
- `pnpm.cmd install --lockfile-only` — failed because the pnpm shim references the missing pnpm installation above.
- `corepack pnpm --version` — not available; `corepack` is not installed.
- `npm.cmd exec --yes --package=pnpm@12.31.0 -- pnpm install --lockfile-only` — failed because npm shims reference missing `C:\nvm4w\nodejs\node_modules\npm\bin\npm-cli.js`.
- Full Vitest, TypeScript typecheck, ESLint, and package build were not run; no `node_modules` is present and the workspace package managers are unusable.
- A Node native-TypeScript attempt to import the suggestion module directly failed because the source uses NodeNext `.js` import specifiers that resolve to unbuilt JavaScript files. The standalone typo-detection source smoke checks above passed; integration tests still require the package build/test toolchain.

## 8. Manual verification

- No CLI or editor workflow was exercised. The standalone typo-detector smoke checks are listed
  in the validation section.

## 9. Limitations and unsupported cases

- No upstream adapter currently wires language-server/compiler scope data into this package.
  Callers must supply the unresolved symbol and visible identifiers.
- Suggestions are spelling-based heuristics and do not prove semantic compatibility.
- No parsing of arbitrary diagnostics, automatic fixes, source edits, explanation localization,
  or compiler-specific semantic analysis is provided.

## 10. Follow-up work

- Connect Python and future language-server/compiler adapters to supply actual unresolved names
  and lexical-scope symbols where their structured diagnostics provide them.
- Add language-server integration tests once an editor diagnostics adapter exists.
