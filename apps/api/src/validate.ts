import type { z } from "zod";
import { HttpError } from "./errors.js";

/** Parse a request body with a shared zod schema. Failures become a 400. */
export function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new HttpError(
      400,
      "validation_error",
      "Check the form and try again.",
      result.error.flatten(),
    );
  }
  return result.data;
}

export function parseQuery<T extends z.ZodType>(schema: T, query: unknown): z.infer<T> {
  const result = schema.safeParse(query);
  if (!result.success) {
    throw new HttpError(400, "validation_error", "Invalid query.", result.error.flatten());
  }
  return result.data;
}
