import { Router } from "express";
import {
  addGroupMember,
  createGroup,
  deleteOrArchiveGroup,
  getGroupDetails,
  listMyGroups,
  removeGroupMember,
  updateGroup,
  updateGroupMemberRole,
} from "../controllers/group.controller";
import { authenticate, requireGroupAdmin, requireGroupMember } from "../middlewares/auth.middleware";
import { validateBody } from "../middlewares/validate.middleware";
import { addMemberSchema, createGroupSchema, updateGroupSchema, updateMemberRoleSchema } from "../validators/group.validator";

const router = Router();
router.use(authenticate);
router.get("/", listMyGroups);
router.post("/", validateBody(createGroupSchema), createGroup);
router.get("/:groupId", requireGroupMember("groupId"), getGroupDetails);
router.patch("/:groupId", requireGroupMember("groupId"), requireGroupAdmin, validateBody(updateGroupSchema), updateGroup);
router.delete("/:groupId", requireGroupMember("groupId"), requireGroupAdmin, deleteOrArchiveGroup);
router.post("/:groupId/members", requireGroupMember("groupId"), requireGroupAdmin, validateBody(addMemberSchema), addGroupMember);
router.patch("/:groupId/members/:userId", requireGroupMember("groupId"), requireGroupAdmin, validateBody(updateMemberRoleSchema), updateGroupMemberRole);
router.delete("/:groupId/members/:userId", requireGroupMember("groupId"), requireGroupAdmin, removeGroupMember);
export default router;
