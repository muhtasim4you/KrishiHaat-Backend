import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyUser } from "../../middleware/verifyRole.js";
import { getPaidOrder, listMyPayments, paymentCancel, paymentSuccess } from "./payment.controller.js";

const router = express.Router();

router.get("/success", paymentSuccess);
router.get("/cancel", paymentCancel);
router.get("/my", verifyToken, verifyUser, listMyPayments);
router.get("/stripe/session", verifyToken, verifyUser, getPaidOrder);

export default router;
