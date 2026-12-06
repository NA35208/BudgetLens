import { Router } from "express";
import { createSettlement, getBalancesOverview, listSettlements, updateSettlementStatus } from "../controllers/settlement.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { validateBody } from "../middlewares/validate.middleware";
import { createSettlementSchema, updateSettlementStatusSchema } from "../validators/settlement.validator";

const router = Router();
router.use(authenticate);
router.get("/balances", getBalancesOverview);
router.get("/", listSettlements);
router.post("/", validateBody(createSettlementSchema), createSettlement);
router.patch("/:settlementId/status", validateBody(updateSettlementStatusSchema), updateSettlementStatus);
export default router;
