import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
    listBatches,
    getBatch,
    createBatch,
    updateBatch,
    deleteBatch,
    updateBatchStatus,
    getMyBatches,
    getBatchOrders,
} from "./controller.js";

const router = express.Router();

router.get("/", listBatches);
router.get("/my", verifyToken, getMyBatches);
router.post("/", verifyToken, createBatch);
router.get("/:id", getBatch);
router.patch("/:id", verifyToken, updateBatch);
router.delete("/:id", verifyToken, deleteBatch);
router.patch("/:id/status", verifyToken, updateBatchStatus);
router.get("/:id/orders", verifyToken, getBatchOrders);

export default router;
