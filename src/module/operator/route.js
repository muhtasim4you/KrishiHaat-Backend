import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { getOperatorStats } from "./controller.js";

const router = express.Router();

router.get("/stats", verifyToken, getOperatorStats);

export default router;
