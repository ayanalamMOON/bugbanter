export {
  PersonalityEngine,
  type PersonalityRenderOptions,
  type RenderedPersonalityResponse,
} from "./personality-engine.js";
export { RepetitionTracker } from "./repetition.js";
export {
  selectTemplate,
  type TemplateSelectionOptions,
} from "./template-selector.js";
export {
  DEFAULT_TEMPLATES,
  PersonalityIdSchema,
  ResponseTemplateSchema,
  RoastLevelSchema,
  type PersonalityId,
  type ResponseTemplate,
  type RoastLevel,
} from "./templates.js";
export {
  resolveEffectiveRoastLevel,
  type ToneDecision,
} from "./tone-manager.js";
