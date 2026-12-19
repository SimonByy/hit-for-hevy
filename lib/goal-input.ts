import { z } from "zod";

const kg = (min: number) => z.number().min(min).max(1000).transform((value) => Math.round(value * 100) / 100);

/** A goal as sent by the Goals screen. Weights in kg. */
export const goalInput = z
  .discriminatedUnion("kind", [
    z.object({
      kind: z.literal("strength"),
      templateId: z.string().min(1).max(100),
      title: z.string().max(200),
      startKg: kg(0),
      targetKg: kg(1),
    }),
    z.object({ kind: z.literal("bodyweight"), startKg: kg(20), targetKg: kg(20) }),
  ])
  .refine((goal) => goal.startKg !== goal.targetKg);

/** Editing changes the numbers only; another exercise is another goal. */
export const goalPatch = z.object({ startKg: kg(0), targetKg: kg(1) }).refine((goal) => goal.startKg !== goal.targetKg);
