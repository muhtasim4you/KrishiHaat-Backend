import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { requireVerifiedOperator, verifyOperator } from "../../middleware/verifyRole.js";
import {
    listBatches,
    getBatch,
    listMyBatches,
    createBatch,
    updateBatch,
    deleteBatch,
    changeBatchStatus,
    getBatchOrders,
} from "./batch.controller.js";

const router = express.Router();

router.get("/", listBatches);
router.get("/my", verifyToken, verifyOperator, listMyBatches);
router.get("/:id", getBatch);
router.get("/:id/orders", verifyToken, verifyOperator, getBatchOrders);
router.post("/", verifyToken, verifyOperator, requireVerifiedOperator, createBatch);
router.patch("/:id", verifyToken, verifyOperator, requireVerifiedOperator, updateBatch);
router.patch("/:id/status", verifyToken, verifyOperator, requireVerifiedOperator, changeBatchStatus);
router.delete("/:id", verifyToken, verifyOperator, requireVerifiedOperator, deleteBatch);

export default router;
