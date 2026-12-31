import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyUser } from "../../middleware/verifyRole.js";
import { chat } from "./ai.controller.js";

const router = express.Router();

router.post("/chat", verifyToken, verifyUser, chat);

export default router;
