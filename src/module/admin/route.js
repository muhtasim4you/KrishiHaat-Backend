import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import {
    listUsers,
    setUserVerification,
    listAdminBatches,
    listAdminPayments,
    getAdminStats,
} from "./controller.js";

const router = express.Router();

router.use(verifyToken, verifyAdmin);
router.get("/users", listUsers);
router.patch("/users/:id/verify", setUserVerification);
router.get("/batches", listAdminBatches);
router.get("/payments", listAdminPayments);
router.get("/stats", getAdminStats);

export default router;
