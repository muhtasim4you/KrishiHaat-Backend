import { ObjectId } from "mongodb";
import Stripe from "stripe";
import { getDB } from "../../config/db.js";
import { batchesCollection, batchFilter, syncPaidOrders } from "../batch/model.js";

function stripeClient() {
    if (!process.env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY is not configured");
    return new Stripe(process.env.STRIPE_SECRET_KEY);
}

function serializePayment(payment) {
    return {
        ...payment,
        id: payment.id || payment._id?.toString(),
        _id: payment._id?.toString(),
        tran: payment.tranId,
        date: payment.createdAt instanceof Date ? payment.createdAt.toISOString() : payment.createdAt,
        createdAt: payment.createdAt instanceof Date ? payment.createdAt.toISOString() : payment.createdAt,
    };
}

export async function getMyPayments(req, res) {
    const buyerId = req.user?.sub || req.user?._id?.toString();
    const payments = await getDB().collection("payments").find({ buyerId }).sort({ createdAt: -1 }).toArray();
    res.json({ payments: payments.map(serializePayment) });
}

export async function getStripeSession(req, res) {
    const { session_id } = req.query;
    if (!session_id) return res.status(400).json({ message: "session_id is required" });
    try {
        const session = await stripeClient().checkout.sessions.retrieve(session_id);
        const orderId = session.metadata?.orderId;
        if (!orderId) return res.status(404).json({ message: "Order not found" });
        const db = getDB();
        const orderFilter = /^[0-9a-fA-F]{24}$/.test(orderId)
            ? { _id: new ObjectId(orderId) }
            : { id: orderId };
        const order = await db.collection("orders").findOne(orderFilter);
        if (!order) return res.status(404).json({ message: "Order not found" });
        const userId = req.user?.sub || req.user?._id?.toString();
        if (req.user.role !== "admin" && order.buyerId !== userId) return res.status(403).json({ message: "Access denied" });
        const payment = await db.collection("payments").findOne({ orderId });
        res.json({
            order: {
                ...serializePayment(order),
                ...(payment ? serializePayment(payment) : {}),
                status: order.status,
                paymentStatus: order.paymentStatus,
            },
        });
    } catch (error) {
        res.status(error.statusCode || 500).json({ message: error.message || "Could not verify Stripe session" });
    }
}

export async function stripeWebhook(req, res) {
    const signature = req.headers["stripe-signature"];
    if (!process.env.STRIPE_WEBHOOK_SECRET) {
        console.error("STRIPE_WEBHOOK_SECRET is not configured");
        return res.status(500).send("Webhook secret is not configured");
    }

    let event;
    try {
        event = stripeClient().webhooks.constructEvent(req.body, signature, process.env.STRIPE_WEBHOOK_SECRET);
    } catch (error) {
        console.error("Stripe webhook signature failed:", error.message);
        return res.status(400).send(`Webhook Error: ${error.message}`);
    }

    const db = getDB();
    const now = new Date();
    try {
        if (event.type === "checkout.session.completed") {
            const session = event.data.object;
            const orderId = session.metadata?.orderId;
            if (orderId) {
                const filter = /^[0-9a-fA-F]{24}$/.test(orderId) ? { _id: new ObjectId(orderId) } : { id: orderId };
                // Only pending records change, so a repeated webhook cannot undo a later status.
                await db.collection("orders").updateOne({ ...filter, paymentStatus: "pending" }, {
                    $set: { status: "confirmed", paymentStatus: "paid", paidAt: now, updatedAt: now, stripePaymentIntentId: session.payment_intent },
                });
                await db.collection("payments").updateOne({ orderId, status: "PENDING" }, {
                    $set: { status: "VALID", paidAt: now, updatedAt: now, stripePaymentIntentId: session.payment_intent },
                });
                // The batch may have been dispatched, cancelled or removed during checkout.
                const order = await db.collection("orders").findOne(filter);
                if (order) {
                    const batch = await batchesCollection().findOne(batchFilter(order.batchId));
                    await syncPaidOrders(order.batchId, batch?.status ?? "cancelled", order._id);
                }
            }
        }

        if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
            const session = event.data.object;
            const orderId = session.metadata?.orderId;
            if (orderId) {
                const filter = /^[0-9a-fA-F]{24}$/.test(orderId) ? { _id: new ObjectId(orderId) } : { id: orderId };
                // Only a pending order holds stock, so a repeated webhook cannot release it twice.
                const order = await db.collection("orders").findOneAndUpdate(
                    { ...filter, paymentStatus: "pending" },
                    { $set: { status: "failed", paymentStatus: "failed", updatedAt: now } },
                );
                if (!order) return res.json({ received: true });
                await db.collection("payments").updateOne({ orderId }, { $set: { status: "FAILED", updatedAt: now } });
                if (order.batchId && order.quantityKg) {
                    await db.collection("batches").updateOne(
                        { _id: new ObjectId(order.batchId) },
                        { $inc: { availableKg: Number(order.quantityKg) }, $set: { updatedAt: now } },
                    );
                }
            }
        }
        res.json({ received: true });
    } catch (error) {
        console.error("Stripe webhook processing failed:", error);
        res.status(500).json({ message: "Webhook processing failed" });
    }
}
