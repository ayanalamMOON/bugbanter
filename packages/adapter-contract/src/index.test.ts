import { describe, expect, it } from "vitest";

import type { DiagnosticAdapterContract } from "./index.js";

describe("DiagnosticAdapterContract", () => {
  it("allows asynchronous detection and parsing implementations", async () => {
    const adapter: DiagnosticAdapterContract = {
      id: "async-contract-test",
      sourceKind: "runtime",
      supportedTools: ["test-runtime"],
      detect: async (input) => input.text.includes("diagnostic"),
      parse: async () => [],
    };

    await expect(adapter.detect({ text: "diagnostic" }, {
      cwd: process.cwd(),
      timestamp: "2026-12-29T00:00:00.000Z",
      args: [],
      stream: "stderr",
      truncated: false,
    })).resolves.toBe(true);
    await expect(adapter.parse({ text: "diagnostic" }, {
      cwd: process.cwd(),
      timestamp: "2026-12-29T00:00:00.000Z",
      args: [],
      stream: "stderr",
      truncated: false,
    })).resolves.toEqual([]);
  });
});
