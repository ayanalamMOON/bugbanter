import { z } from "zod";

import { DiagnosticCategorySchema } from "@bugbanter/diagnostic-schema";

export const PersonalityIdSchema = z.enum([
  "professor",
  "sarcastic",
  "angry",
  "dark",
  "mentor",
]);

export const RoastLevelSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

export const ResponseTemplateSchema = z.object({
  id: z.string().min(1),
  personality: PersonalityIdSchema,
  categories: z.array(DiagnosticCategorySchema).min(1),
  roastLevel: RoastLevelSchema,
  locale: z.string().min(2).default("en"),
  template: z.string().min(1),
  requiredVariables: z.array(z.string()).default([]),
});

export type PersonalityId = z.infer<typeof PersonalityIdSchema>;
export type RoastLevel = z.infer<typeof RoastLevelSchema>;
export type ResponseTemplate = z.infer<typeof ResponseTemplateSchema>;

export const DEFAULT_TEMPLATES: readonly ResponseTemplate[] = [
  {
    id: "pro-shell-1",
    personality: "sarcastic",
    categories: ["build-shell-config"],
    roastLevel: 0,
    locale: "en",
    template: "Command or build configuration error: {{message}}",
    requiredVariables: ["message"],
  },
  {
    id: "pro-general-1",
    personality: "professor",
    categories: [
      "syntax",
      "undefined-symbol",
      "type-mismatch",
      "missing-dependency",
      "runtime-exception",
      "logic",
      "async-concurrency",
      "test-failure",
      "security",
      "build-shell-config",
      "unknown",
    ],
    roastLevel: 0,
    locale: "en",
    template: "Diagnostic ({{category}}): {{message}}",
    requiredVariables: ["category", "message"],
  },
  {
    id: "sarcastic-shell-1",
    personality: "sarcastic",
    categories: ["build-shell-config"],
    roastLevel: 1,
    locale: "en",
    template: "The shell looked for {{subject}} and returned empty-handed.",
    requiredVariables: ["subject"],
  },
  {
    id: "sarcastic-shell-2",
    personality: "sarcastic",
    categories: ["build-shell-config"],
    roastLevel: 2,
    locale: "en",
    template: "{{subject}} is not on your PATH. Bold strategy trying to run it anyway.",
    requiredVariables: ["subject"],
  },
  {
    id: "sarcastic-shell-3",
    personality: "sarcastic",
    categories: ["build-shell-config"],
    roastLevel: 3,
    locale: "en",
    template: "The shell searched every corner of your PATH for {{subject}}, sighed deeply, and gave up.",
    requiredVariables: ["subject"],
  },
  {
    id: "professor-shell-1",
    personality: "professor",
    categories: ["build-shell-config"],
    roastLevel: 1,
    locale: "en",
    template: "An instructive omission: {{subject}} does not appear in any executable directory on PATH.",
    requiredVariables: ["subject"],
  },
  {
    id: "professor-shell-2",
    personality: "professor",
    categories: ["build-shell-config"],
    roastLevel: 2,
    locale: "en",
    template: "In theory, {{subject}} might be a real program. In this environment, it is purely hypothetical.",
    requiredVariables: ["subject"],
  },
  {
    id: "professor-shell-3",
    personality: "professor",
    categories: ["build-shell-config"],
    roastLevel: 3,
    locale: "en",
    template: "A classic case of conjuring a command out of thin air: {{subject}} remains stubbornly imaginary.",
    requiredVariables: ["subject"],
  },
  {
    id: "mentor-shell-1",
    personality: "mentor",
    categories: ["build-shell-config"],
    roastLevel: 1,
    locale: "en",
    template: "Close! I couldn't find {{subject}} on this machine — double-check the spelling or install it.",
    requiredVariables: ["subject"],
  },
  {
    id: "mentor-shell-2",
    personality: "mentor",
    categories: ["build-shell-config"],
    roastLevel: 2,
    locale: "en",
    template: "{{subject}} is playing hide-and-seek outside your PATH. Let's check spelling or where it's installed.",
    requiredVariables: ["subject"],
  },
  {
    id: "angry-shell-2",
    personality: "angry",
    categories: ["build-shell-config"],
    roastLevel: 2,
    locale: "en",
    template: "I can't run {{subject}} if it doesn't exist! Check the spelling or fix your PATH.",
    requiredVariables: ["subject"],
  },
  {
    id: "angry-shell-3",
    personality: "angry",
    categories: ["build-shell-config"],
    roastLevel: 3,
    locale: "en",
    template: "WHOA — {{subject}} isn't installed, isn't on PATH, and isn't going to magically materialize!",
    requiredVariables: ["subject"],
  },
  {
    id: "dark-shell-2",
    personality: "dark",
    categories: ["build-shell-config"],
    roastLevel: 2,
    locale: "en",
    template: "You asked the shell to summon {{subject}}, and only silence answered.",
    requiredVariables: ["subject"],
  },
  {
    id: "dark-shell-3",
    personality: "dark",
    categories: ["build-shell-config"],
    roastLevel: 3,
    locale: "en",
    template: "{{subject}} has vanished into the void—assuming it was ever installed in the first place.",
    requiredVariables: ["subject"],
  },
];
