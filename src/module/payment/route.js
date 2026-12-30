import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { getMyPayments, getStripeSession } from "./controller.js";

const router = express.Router();

router.get("/my", verifyToken, getMyPayments);
router.get("/stripe/session", verifyToken, getStripeSession);

export default router;
