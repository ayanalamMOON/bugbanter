import type {
  DiagnosticAdapterContract,
} from "@bugbanter/adapter-contract";

export type DiagnosticAdapter = DiagnosticAdapterContract;

export class AdapterRegistry {
  private readonly adapters = new Map<string, DiagnosticAdapter>();

  register(adapter: DiagnosticAdapter): void {
    const id = adapter.id.trim();
    if (!id || id !== adapter.id) {
      throw new Error("Adapter id must be a non-empty, trimmed string");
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

  has(adapterId: string): boolean {
    return this.adapters.has(adapterId);
  }
}
