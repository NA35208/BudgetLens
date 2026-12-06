import { Router } from "express";
import { getMe, login, register, updateProfile } from "../controllers/auth.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { validateBody } from "../middlewares/validate.middleware";
import { loginSchema, registerSchema, updateProfileSchema } from "../validators/auth.validator";

const router = Router();
router.post("/register", validateBody(registerSchema), register);
router.post("/login", validateBody(loginSchema), login);
router.get("/me", authenticate, getMe);
router.patch("/me", authenticate, validateBody(updateProfileSchema), updateProfile);
export default router;
