export class RepetitionTracker {
  private readonly history = new Map<string, string[]>();
  private readonly maxRecent: number;

  constructor(maxRecent = 5) {
    this.maxRecent = Math.max(1, maxRecent);
  }

  getRecent(key: string): readonly string[] {
    return this.history.get(key) ?? [];
  }

  record(key: string, templateId: string): void {
    const existing = this.history.get(key) ?? [];
    const next = [...existing.filter((id) => id !== templateId), templateId];
    if (next.length > this.maxRecent) {
      next.splice(0, next.length - this.maxRecent);
    }
    this.history.set(key, next);
  }

  clear(): void {
    this.history.clear();
  }
}
