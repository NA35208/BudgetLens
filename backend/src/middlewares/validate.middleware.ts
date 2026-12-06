import { NextFunction, Request, Response } from "express";
import { ZodType } from "zod";
import { ApiError } from "../utils/ApiError";

export const validateBody =
  (schema: ZodType) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const flattened = parsed.error.flatten();
      next(
        new ApiError(400, "Validation failed", {
          fieldErrors: flattened.fieldErrors,
          formErrors: flattened.formErrors,
        })
      );
      return;
    }
    req.body = parsed.data;
    next();
  };
