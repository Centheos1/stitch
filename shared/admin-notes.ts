import { z } from "zod";

export const adminNoteSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  kind: z.enum(["note", "todo"]),
  completed: z.boolean(),
});

export type AdminNote = z.infer<typeof adminNoteSchema>;

export const adminNotesSchema = z.object({
  revision: z.number().int().nonnegative(),
  notes: z.array(adminNoteSchema),
});
