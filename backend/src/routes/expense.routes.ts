import { Router } from "express";
import { createExpense, deleteExpense, listExpenses, updateExpense } from "../controllers/expense.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { validateBody } from "../middlewares/validate.middleware";
import { createExpenseSchema, updateExpenseSchema } from "../validators/expense.validator";

const router = Router();
router.use(authenticate);
router.get("/", listExpenses);
router.post("/", validateBody(createExpenseSchema), createExpense);
router.patch("/:expenseId", validateBody(updateExpenseSchema), updateExpense);
router.delete("/:expenseId", deleteExpense);
export default router;
