import { Batch } from "../batch/batch.model.js";
import { Payment } from "../payment/payment.model.js";
import { User } from "../user/user.model.js";

export async function getAdminStats() {
    const [[users], [batches], [revenue], revenueByCategory] = await Promise.all([
        User.aggregate([{
            $group: {
                _id: null,
                totalUsers: { $sum: 1 },
                totalOperators: { $sum: { $cond: [{ $eq: ["$role", "operator"] }, 1, 0] } },
                pendingOperators: {
                    $sum: { $cond: [{ $and: [{ $eq: ["$role", "operator"] }, { $ne: ["$isVerified", true] }] }, 1, 0] },
                },
            },
        }]),
        Batch.aggregate([{ $group: { _id: null, totalBatches: { $sum: 1 } } }]),
        Payment.aggregate([
            { $match: { status: "VALID" } },
            { $group: { _id: null, totalRevenue: { $sum: "$amount" } } },
        ]),
        Payment.aggregate([
            { $match: { status: "VALID" } },
            { $lookup: { from: Batch.collection.name, localField: "batchId", foreignField: "_id", as: "batch" } },
            { $group: { _id: { $ifNull: [{ $first: "$batch.category" }, "Other"] }, revenue: { $sum: "$amount" } } },
            { $project: { _id: 0, name: "$_id", revenue: 1 } },
            { $sort: { revenue: -1 } },
        ]),
    ]);

    return {
        totalUsers: users?.totalUsers || 0,
        totalOperators: users?.totalOperators || 0,
        pendingOperators: users?.pendingOperators || 0,
        totalBatches: batches?.totalBatches || 0,
        totalRevenue: revenue?.totalRevenue || 0,
        revenueByCategory,
    };
}
