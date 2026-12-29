# Implementation Log

This directory is the durable hand-off record for AI agents and human contributors.

After every completed implementation task or code-generation batch:

1. Create `YYYY-MM-DD-<short-task-slug>.md` using the current date.
2. Record what is actually implemented, files changed, design decisions, tests, commands and
   observed results, limitations, and the next concrete tasks.
3. Add the summary to `INDEX.md` in reverse chronological order.
4. Never overwrite an earlier summary.

Use `TEMPLATE.md` as the section checklist. Do not claim work or verification that did not
happen. Investigation-only work should not be mislabeled as an implementation.
