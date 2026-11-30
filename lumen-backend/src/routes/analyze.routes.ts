// src/routes/analyze.routes.ts
import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { analyzeController } from "../controllers/analyze.controller";
import { claimCheckController } from "../controllers/claim.controller";
import { analyzeRateLimit, claimCheckRateLimit } from "../middleware/rateLimit.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { claimCheckSchema } from "../schemas/claim.schemas";

const router = Router();

router.post("/", authMiddleware, analyzeRateLimit, analyzeController);
router.post("/claim", authMiddleware, claimCheckRateLimit, validateBody(claimCheckSchema), claimCheckController);

export default router;
