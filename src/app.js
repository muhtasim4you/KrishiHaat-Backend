import express from "express";
import cors from "cors";
import { databaseMiddleware } from "./middleware/databaseMiddleware.js";
import productRoutes from "./module/product/route.js";
import batchRoutes from "./module/batch/route.js";
import cropRoutes from "./module/crop/route.js";
import orderRoutes from "./module/order/route.js";
import paymentRoutes from "./module/payment/route.js";
import adminRoutes from "./module/admin/route.js";
import operatorRoutes from "./module/operator/route.js";
import aiRoutes from "./module/ai/route.js";
import { stripeWebhook } from "./module/payment/controller.js";

const app = express();

app.use(cors({
    origin: process.env.FRONTEND_URL || true,
    credentials: true,
}));

// Stripe signature verification requires the unparsed request body.
app.post("/api/payments/stripe/webhook", databaseMiddleware, express.raw({ type: "application/json" }), stripeWebhook);
app.use(express.json({ limit: "1mb" }));

app.get("/", (req, res) => {
    res.send("Hello World from PH.. Modular Server");
});

// Ensure the database is ready before module routes run.
app.use(databaseMiddleware);

app.use("/products", productRoutes);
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

app.use((error, req, res, next) => {
    console.error(error);
    res.status(error.status || 500).json({
        message: error.message || "Internal server error",
    });
});

export default app;