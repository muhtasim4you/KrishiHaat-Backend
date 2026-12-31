import { Batch } from "../batch/batch.model.js";
import { Order } from "../order/order.model.js";
import { Payment } from "../payment/payment.model.js";

export async function getOperatorStats(operatorEmail) {
    const [[batches], [orders], [payments]] = await Promise.all([
        Batch.aggregate([
            { $match: { operatorEmail } },
            {
                $group: {
                    _id: null,
                    totalBatches: { $sum: 1 },
                    openBatches: { $sum: { $cond: [{ $eq: ["$status", "open"] }, 1, 0] } },
                },
            },
        ]),
        Order.aggregate([
            { $match: { operatorEmail, paymentStatus: "paid" } },
            { $group: { _id: null, totalKgSold: { $sum: "$quantityKg" } } },
        ]),
        Payment.aggregate([
            { $match: { operatorEmail, status: "VALID" } },
            { $group: { _id: null, totalRevenue: { $sum: "$amount" } } },
        ]),
    ]);

    return {
        totalBatches: batches?.totalBatches || 0,
        openBatches: batches?.openBatches || 0,
        totalKgSold: orders?.totalKgSold || 0,
        totalRevenue: payments?.totalRevenue || 0,
    };
}
