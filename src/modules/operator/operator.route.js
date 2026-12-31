import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyOperator } from "../../middleware/verifyRole.js";
import { getOperatorStats } from "./operator.controller.js";

const router = express.Router();

router.get("/stats", verifyToken, verifyOperator, getOperatorStats);

export default router;
