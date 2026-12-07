"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorHandler = exports.notFoundHandler = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const ApiError_1 = require("../utils/ApiError");
const notFoundHandler = (req, _res, next) => {
    next(new ApiError_1.ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};
exports.notFoundHandler = notFoundHandler;
const errorHandler = (err, _req, res, _next) => {
    if (err instanceof ApiError_1.ApiError) {
        res.status(err.statusCode).json({
            success: false,
            message: err.message,
            details: err.details,
        });
        return;
    }
    if (err instanceof mongoose_1.default.Error.ValidationError) {
        res.status(400).json({
            success: false,
            message: "Database validation failed",
            details: Object.values(err.errors).map((e) => e.message),
        });
        return;
    }
    if (err instanceof mongoose_1.default.Error.CastError) {
        res.status(400).json({
            success: false,
            message: `Invalid identifier format for ${err.path}`,
        });
        return;
    }
    if (typeof err === "object" &&
        err !== null &&
        "code" in err &&
        err.code === 11000) {
        res.status(409).json({
            success: false,
            message: "A record with this unique value already exists",
        });
        return;
    }
    console.error("Unhandled API Error:", err);
    res.status(500).json({
        success: false,
        message: "Internal server error",
    });
};
exports.errorHandler = errorHandler;
