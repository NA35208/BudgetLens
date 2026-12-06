import { Router } from "express";
import { adminUpdateGroupConfig, adminUpdateUser, getAdminOverview } from "../controllers/admin.controller";
import { authenticate, requirePlatformAdmin } from "../middlewares/auth.middleware";

const router = Router();
router.use(authenticate);
router.get("/overview", getAdminOverview);
router.patch("/groups/:groupId", adminUpdateGroupConfig);
router.patch("/users/:userId", requirePlatformAdmin, adminUpdateUser);
export default router;
