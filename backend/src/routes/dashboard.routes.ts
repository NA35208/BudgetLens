import { Router } from "express";
import { getMemberDashboard } from "../controllers/dashboard.controller";
import { authenticate } from "../middlewares/auth.middleware";

const router = Router();
router.use(authenticate);
router.get("/member", getMemberDashboard);
export default router;
