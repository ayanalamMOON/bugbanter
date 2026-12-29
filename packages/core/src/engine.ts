import { AdapterRegistry, type DiagnosticAdapter } from "./adapter.js";
import type {
  PipelineListener,
  PipelineResult,
  RawDiagnosticInput,
} from "./events.js";
import { PipelineLifecycle } from "./lifecycle.js";
import { DiagnosticPipeline } from "./pipeline.js";

export class DiagnosticEngine {
  readonly registry: AdapterRegistry;
  readonly lifecycle: PipelineLifecycle;
  readonly pipeline: DiagnosticPipeline;

  constructor(adapters: readonly DiagnosticAdapter[] = []) {
    this.registry = new AdapterRegistry();
    this.lifecycle = new PipelineLifecycle();
    for (const adapter of adapters) {
      this.registry.register(adapter);
    }
    this.pipeline = new DiagnosticPipeline({
      registry: this.registry,
      lifecycle: this.lifecycle,
    });
  }

  registerAdapter(adapter: DiagnosticAdapter): void {
    this.registry.register(adapter);
  }

  subscribe(listener: PipelineListener): () => void {
    return this.lifecycle.subscribe(listener);
  }

  analyze(input: RawDiagnosticInput): Promise<PipelineResult> {
    return this.pipeline.process(input);
  }
}
