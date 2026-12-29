export type {
  AdapterContext,
  AdapterInput,
  DiagnosticAdapterContract,
} from "./api/index.js";
export {
  createCommandNotFoundEvent,
  extractShellCommandNotFoundMatches,
  shellCommandNotFoundAdapter,
  type CommandNotFoundEventParams,
  type SupportedShell,
} from "./shell/command-not-found.js";
