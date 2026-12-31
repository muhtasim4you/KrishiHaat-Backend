import express from "express";
import cors from "cors";
import { connectDatabase } from "./middleware/connectDatabase.js";
import { errorHandler } from "./middleware/errorHandler.js";
import adminRoutes from "./modules/admin/admin.route.js";
import aiRoutes from "./modules/ai/ai.route.js";
import batchRoutes from "./modules/batch/batch.route.js";
import cropRoutes from "./modules/crop/crop.route.js";
import operatorRoutes from "./modules/operator/operator.route.js";
import orderRoutes from "./modules/order/order.route.js";
import { stripeWebhook } from "./modules/payment/payment.controller.js";
import paymentRoutes from "./modules/payment/payment.route.js";

const app = express();

// Vercel terminates HTTPS, so the original protocol comes from its proxy headers.
app.set("trust proxy", 1);

app.use(cors({
    origin: process.env.FRONTEND_URL?.replace(/\/+$/, "") || true,
    credentials: true,
}));

app.get("/", (req, res) => {
    res.send("KrishiHaat API is running");
});

// Ensure the database is ready before module routes run.
app.use(connectDatabase);

// Stripe signature verification requires the unparsed request body.
app.post("/api/payments/stripe/webhook", express.raw({ type: "application/json" }), stripeWebhook);
app.use(express.json({ limit: "1mb" }));

app.use("/api/batches", batchRoutes);
app.use("/api/crops", cropRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/operator", operatorRoutes);
app.use("/api/ai", aiRoutes);

app.use((req, res) => {
    res.status(404).json({ message: "Route not found" });
});

app.use(errorHandler);

export default app;
