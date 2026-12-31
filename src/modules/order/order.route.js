import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyUser } from "../../middleware/verifyRole.js";
import { createOrder, listMyOrders } from "./order.controller.js";

const router = express.Router();

router.post("/", verifyToken, verifyUser, createOrder);
router.get("/my", verifyToken, verifyUser, listMyOrders);

export default router;
