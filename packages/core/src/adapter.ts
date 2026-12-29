import type { DiagnosticEvent, SourceKind } from "@bugbanter/diagnostic-schema";

import type { DiagnosticContext } from "./context.js";
import type { RawDiagnosticInput } from "./events.js";

export interface DiagnosticAdapter {
  readonly id: string;
  readonly sourceKind: SourceKind;
  readonly supportedTools: readonly string[];
  detect(input: RawDiagnosticInput, context: DiagnosticContext): boolean;
  parse(
    input: RawDiagnosticInput,
    context: DiagnosticContext,
  ): DiagnosticEvent[] | Promise<DiagnosticEvent[]>;
}

export class AdapterRegistry {
  private readonly adapters = new Map<string, DiagnosticAdapter>();

  register(adapter: DiagnosticAdapter): void {
    if (!adapter.id.trim()) {
      throw new Error("Adapter id must be a non-empty string");
    }
    if (this.adapters.has(adapter.id)) {
      throw new Error(`Adapter with id "${adapter.id}" is already registered`);
    }
    this.adapters.set(adapter.id, adapter);
  }

  unregister(adapterId: string): boolean {
    return this.adapters.delete(adapterId);
  }

  list(): DiagnosticAdapter[] {
    return Array.from(this.adapters.values());
  }

  get(adapterId: string): DiagnosticAdapter | undefined {
    return this.adapters.get(adapterId);
  }
}
