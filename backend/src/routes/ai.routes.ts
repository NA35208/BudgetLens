import { Router } from "express";
import { getOrGenerateMonthlyDigest, listAlerts, reviewAlert, suggestExpenseSplit } from "../controllers/ai.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { validateBody } from "../middlewares/validate.middleware";
import { reviewAlertSchema, suggestSplitRequestSchema } from "../validators/ai.validator";

const router = Router();
router.use(authenticate);
router.post("/ai/suggest-split", validateBody(suggestSplitRequestSchema), suggestExpenseSplit);
router.get("/alerts", listAlerts);
router.patch("/alerts/:alertId/review", validateBody(reviewAlertSchema), reviewAlert);
router.get("/digests", getOrGenerateMonthlyDigest);
router.post("/digests/generate", getOrGenerateMonthlyDigest);
export default router;
