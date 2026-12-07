"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateBody = void 0;
const ApiError_1 = require("../utils/ApiError");
const validateBody = (schema) => (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
        const flattened = parsed.error.flatten();
        next(new ApiError_1.ApiError(400, "Validation failed", {
            fieldErrors: flattened.fieldErrors,
            formErrors: flattened.formErrors,
        }));
        return;
    }
    req.body = parsed.data;
    next();
};
exports.validateBody = validateBody;
