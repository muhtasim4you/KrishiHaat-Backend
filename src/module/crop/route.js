import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { listCrops, createCrop, updateCrop, deleteCrop } from "./controller.js";

const router = express.Router();

router.get("/", listCrops);
router.post("/", verifyToken, verifyAdmin, createCrop);
router.patch("/:id", verifyToken, verifyAdmin, updateCrop);
router.delete("/:id", verifyToken, verifyAdmin, deleteCrop);

export default router;
