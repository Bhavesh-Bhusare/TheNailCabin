import { z } from "zod";

export const loginSchema = z.object({
  email: z.email("Please enter a valid email"),
  password: z.string().nonempty("Please enter your password"),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
