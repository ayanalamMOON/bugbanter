const DEFAULT_MAX_CAPTURE_BYTES = 64 * 1024;

export class BoundedTextCollector {
  private readonly maxBytes: number;
  private readonly chunks: Buffer[] = [];
  private totalBytes = 0;
  private truncated = false;

  constructor(maxBytes = DEFAULT_MAX_CAPTURE_BYTES) {
    this.maxBytes = Math.max(1, maxBytes);
  }

  append(chunk: string | Buffer): void {
    const buffer = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
    if (buffer.length === 0) {
      return;
    }

    const remaining = this.maxBytes - this.totalBytes;
    if (remaining <= 0) {
      this.truncated = true;
      return;
    }

    if (buffer.length <= remaining) {
      this.chunks.push(buffer);
      this.totalBytes += buffer.length;
    } else {
      this.chunks.push(buffer.subarray(0, remaining));
      this.totalBytes += remaining;
      this.truncated = true;
    }
  }

  toString(): string {
    return Buffer.concat(this.chunks).toString("utf8");
  }

  isTruncated(): boolean {
    return this.truncated;
  }
}
