import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { serializeBatch } from "../batch/model.js";

function userFilter(id) {
    return /^[0-9a-fA-F]{24}$/.test(id)
        ? { $or: [{ _id: new ObjectId(id) }, { id }] }
        : { $or: [{ id }, { _id: id }] };
}

export async function listUsers(req, res) {
    const filter = req.query.role ? { role: req.query.role } : {};
    const db = getDB();
    let users = await db.collection("user").find(filter).sort({ createdAt: -1 }).toArray();
    if (!users.length) users = await db.collection("users").find(filter).sort({ createdAt: -1 }).toArray();
    res.json({
        users: users.map((user) => ({
            ...user,
            id: user.id || user._id?.toString(),
            _id: user._id?.toString(),
            isVerified: Boolean(user.isVerified),
            createdAt: user.createdAt instanceof Date ? user.createdAt.toISOString() : user.createdAt,
        })),
    });
}

export async function setUserVerification(req, res) {
    const db = getDB();
    const filter = userFilter(req.params.id);
    if (req.body.isVerified !== undefined) {
        if (typeof req.body.isVerified !== "boolean") return res.status(400).json({ message: "isVerified must be a boolean" });
    }
    const collection = await db.collection("user").find(filter).hasNext()
        ? db.collection("user")
        : db.collection("users");
    const user = await collection.findOne(filter);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.role !== "operator") return res.status(400).json({ message: "Only operator accounts can be verified" });
    const isVerified = req.body.isVerified === undefined ? !Boolean(user.isVerified) : req.body.isVerified;
    await collection.updateOne({ _id: user._id }, { $set: { isVerified, updatedAt: new Date() } });
    res.json({ success: true, isVerified });
}

export async function listAdminBatches(req, res) {
    const filter = req.query.status ? { status: req.query.status } : {};
    const batches = await getDB().collection("batches").find(filter).sort({ createdAt: -1 }).toArray();
    res.json({ batches: batches.map(serializeBatch) });
}

export async function listAdminPayments(req, res) {
    const filter = req.query.status ? { status: req.query.status } : {};
    const payments = await getDB().collection("payments").find(filter).sort({ createdAt: -1 }).toArray();
    res.json({
        payments: payments.map((payment) => ({
            ...payment,
            id: payment.id || payment._id?.toString(),
            _id: payment._id?.toString(),
            tran: payment.tranId,
            status: payment.status,
            date: payment.createdAt instanceof Date ? payment.createdAt.toISOString() : payment.createdAt,
            createdAt: payment.createdAt instanceof Date ? payment.createdAt.toISOString() : payment.createdAt,
        })),
    });
}

export async function getAdminStats(req, res) {
    const db = getDB();
    const [totalUsers, totalOperators, pendingOperators, totalBatches, paidOrders, paidPayments] = await Promise.all([
        db.collection("user").countDocuments(),
        db.collection("user").countDocuments({ role: "operator" }),
        db.collection("user").countDocuments({ role: "operator", isVerified: { $ne: true } }),
        db.collection("batches").countDocuments(),
        db.collection("orders").find({ paymentStatus: "paid" }).toArray(),
        db.collection("payments").find({ status: "VALID" }).toArray(),
    ]);
    const totalRevenue = paidPayments.reduce((sum, payment) => sum + Number(payment.amount), 0)
        || paidOrders.reduce((sum, order) => sum + Number(order.totalAmount), 0);

    const categoryRevenue = {};
    for (const payment of paidPayments.length ? paidPayments : []) {
        const category = payment.cropName || "Other";
        categoryRevenue[category] = (categoryRevenue[category] || 0) + Number(payment.amount);
    }
    const revenueByCategory = Object.entries(categoryRevenue).map(([name, revenue]) => ({ name, revenue }));
    res.json({ totalUsers, totalOperators, pendingOperators, totalBatches, totalRevenue, revenueByCategory });
}
