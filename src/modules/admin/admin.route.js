import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyRole.js";
import { getStats, listBatches, listPayments, listUsers, setUserVerification } from "./admin.controller.js";

const router = express.Router();

router.use(verifyToken, verifyAdmin);
router.get("/users", listUsers);
router.patch("/users/:id/verify", setUserVerification);
router.get("/batches", listBatches);
router.get("/payments", listPayments);
router.get("/stats", getStats);

export default router;
