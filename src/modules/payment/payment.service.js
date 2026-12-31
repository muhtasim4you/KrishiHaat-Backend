import mongoose from "mongoose";
import { getStripe } from "../../config/stripe.js";
import { httpError } from "../../utils/httpError.js";
import { Batch } from "../batch/batch.model.js";
import { Order } from "../order/order.model.js";
import { Payment } from "./payment.model.js";

function paymentRecord(order, status, details = {}) {
    return {
        orderId: order._id,
        batchId: order.batchId,
        tranId: order.tranId,
        amount: order.totalAmount,
        batchTitle: order.batchTitle,
        cropName: order.cropName,
        buyerEmail: order.buyerEmail,
        operatorEmail: order.operatorEmail,
        status,
        ...details,
    };
}

function matchesOrder(session, order) {
    return session.metadata?.tranId === order.tranId
        && session.currency === "bdt"
        && session.amount_total === Math.round(order.totalAmount * 100);
}

// Confirms the order and reduces the stock exactly once, even if Stripe's
// redirect and webhook arrive together.
async function confirmOrder(order, session) {
    const card = session.payment_intent?.latest_charge?.payment_method_details?.card;

    return mongoose.connection.transaction(async (dbSession) => {
        const confirmed = await Order.findOneAndUpdate(
            { _id: order._id, status: "pending", paymentStatus: "unpaid" },
            { $set: { status: "confirmed", paymentStatus: "paid" } },
            { session: dbSession, returnDocument: "after" },
        );
        if (!confirmed) return Order.findById(order._id).session(dbSession);

        await Payment.create([paymentRecord(order, "VALID", {
            valId: session.payment_intent?.id,
            cardType: card?.brand?.toUpperCase() || "CARD",
        })], { session: dbSession });

        const batch = await Batch.findOneAndUpdate(
            { _id: order.batchId, status: "open", availableKg: { $gte: order.quantityKg } },
            { $inc: { availableKg: -order.quantityKg } },
            { session: dbSession },
        );
        if (!batch) {
            // Sold out or closed while the buyer was paying.
            confirmed.set({ status: "cancelled", paymentStatus: "refund_pending" });
            await confirmed.save({ session: dbSession });
        }
        return confirmed;
    });
}

async function closeOrder(order, paymentStatus) {
    return mongoose.connection.transaction(async (dbSession) => {
        const closed = await Order.findOneAndUpdate(
            { _id: order._id, status: "pending", paymentStatus: "unpaid" },
            { $set: { status: "failed" } },
            { session: dbSession, returnDocument: "after" },
        );
        if (closed) await Payment.create([paymentRecord(order, paymentStatus)], { session: dbSession });
        return closed;
    });
}

// Always asks Stripe for the real payment state instead of trusting the caller.
export async function processCheckout(sessionId) {
    const session = await getStripe().checkout.sessions.retrieve(String(sessionId), {
        expand: ["payment_intent.latest_charge"],
    });
    const order = await Order.findOne({ stripeSessionId: session.id });
    if (!order) throw httpError(404, "Order not found");

    if (session.payment_status === "paid") {
        if (!matchesOrder(session, order)) throw httpError(400, "The payment does not match the order");
        return { order: await confirmOrder(order, session), paid: true };
    }
    if (session.status === "expired") await closeOrder(order, "FAILED");
    return { order, paid: false };
}

export async function cancelCheckout(tranId) {
    const order = await Order.findOne({ tranId: String(tranId) });
    if (!order) throw httpError(404, "Order not found");
    if (order.status !== "pending" || !order.stripeSessionId) return { order, paid: order.paymentStatus !== "unpaid" };

    try {
        // An expired checkout can no longer be paid, so nothing is charged after this.
        await getStripe().checkout.sessions.expire(order.stripeSessionId);
    } catch {
        return processCheckout(order.stripeSessionId);
    }
    await closeOrder(order, "CANCELLED");
    return { order, paid: false };
}

export function readWebhook(body, signature) {
    if (!process.env.STRIPE_WEBHOOK_SECRET) throw httpError(500, "Webhook secret is not configured");
    try {
        return getStripe().webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET);
    } catch {
        throw httpError(400, "Invalid webhook signature");
    }
}

export function findBuyerPayments(buyerEmail) {
    return Payment.find({ buyerEmail }).sort({ createdAt: -1 });
}

export function findAllPayments(status) {
    return Payment.find(status ? { status: String(status) } : {}).sort({ createdAt: -1 });
}
