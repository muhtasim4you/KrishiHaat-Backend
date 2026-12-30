import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { assistant } from "./controller.js";

const router = express.Router();

router.post("/assistant", verifyToken, assistant);

export default router;
