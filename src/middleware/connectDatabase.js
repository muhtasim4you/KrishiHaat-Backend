import { connectDB } from "../config/db.js";

export async function connectDatabase(req, res, next) {
    try {
        await connectDB();
    } catch (error) {
        console.error("MongoDB connection error:", error);
        return res.status(500).json({ message: "Database connection failed" });
    }
    next();
}
