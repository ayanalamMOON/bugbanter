import { DiagnosticEventSchema, type DiagnosticEvent } from "./event.js";

export function validateDiagnosticEvent(input: unknown): DiagnosticEvent {
  return DiagnosticEventSchema.parse(input);
}

export function safeValidateDiagnosticEvent(
  input: unknown,
): ReturnType<typeof DiagnosticEventSchema.safeParse> {
  return DiagnosticEventSchema.safeParse(input);
}