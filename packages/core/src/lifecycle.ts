import type { PipelineError, PipelineEvent, PipelineListener } from "./events.js";

export class PipelineLifecycle {
  private readonly listeners = new Set<PipelineListener>();

  subscribe(listener: PipelineListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: PipelineEvent): PipelineError[] {
    const errors: PipelineError[] = [];
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (cause) {
        errors.push({
          stage: "lifecycle",
          message:
            cause instanceof Error
              ? cause.message
              : "Unknown lifecycle listener error",
          cause,
        });
      }
    }
    return errors;
  }
}
