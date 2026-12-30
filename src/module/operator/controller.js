import { getDB } from "../../config/db.js";

export async function getOperatorStats(req, res) {
    if (req.user?.role !== "operator") return res.status(403).json({ message: "Operator access is required" });
    const operatorId = req.user.sub || req.user._id?.toString();
    const db = getDB();
    const [batches, openBatches, paidOrders] = await Promise.all([
        db.collection("batches").countDocuments({ operatorId }),
        db.collection("batches").countDocuments({ operatorId, status: "open" }),
        db.collection("orders").find({ operatorId, paymentStatus: "paid" }).toArray(),
    ]);
    res.json({
        totalBatches: batches,
        openBatches,
        totalKgSold: paidOrders.reduce((sum, order) => sum + Number(order.quantityKg), 0),
        totalRevenue: paidOrders.reduce((sum, order) => sum + Number(order.totalAmount), 0),
    });
}
