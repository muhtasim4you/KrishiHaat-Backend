import { randomBytes } from "node:crypto";
import { getStripe } from "../../config/stripe.js";
import { httpError } from "../../utils/httpError.js";
import { getBatch } from "../batch/batch.service.js";
import { Order } from "./order.model.js";

// Stripe requires a checkout to stay open for at least 30 minutes.
export const CHECKOUT_MINUTES = 31;

function validateOrder(batch, quantityKg) {
    if (batch.status !== "open") throw httpError(400, "This batch is not open");
    if (batch.harvestDate <= new Date()) throw httpError(400, "The harvest date has passed");
    if (!Number.isInteger(quantityKg)) throw httpError(400, "Quantity must be a whole number");
    if (quantityKg < batch.minOrderKg) throw httpError(400, `Minimum order is ${batch.minOrderKg} kg`);
    if (quantityKg > batch.availableKg) throw httpError(400, `Only ${batch.availableKg} kg is available`);
}

// Saves a pending order and returns the Stripe Checkout URL.
// Stock is only reduced later, once the payment is validated.
export async function createOrder(body, buyer, serverUrl) {
    const batch = await getBatch(body?.batchId);
    const quantityKg = Number(body.quantityKg);
    validateOrder(batch, quantityKg);

    const order = await Order.create({
        batchId: batch._id,
        batchTitle: batch.title,
        cropName: batch.cropName,
        image: batch.image,
        harvestDate: batch.harvestDate,
        operatorEmail: batch.operatorEmail,
        farmName: batch.farmName,
        buyerName: buyer.name,
        buyerEmail: buyer.email,
        buyerPhone: body.buyerPhone,
        deliveryDistrict: body.deliveryDistrict,
        deliveryAddress: body.deliveryAddress,
        quantityKg,
        pricePerKg: batch.pricePerKg,
        deliveryCharge: batch.deliveryCharge,
        totalAmount: quantityKg * batch.pricePerKg + batch.deliveryCharge,
        tranId: `KH-${randomBytes(10).toString("hex").toUpperCase()}`,
    });

    try {
        const session = await getStripe().checkout.sessions.create({
            mode: "payment",
            allowed_payment_method_types: ["card"],
            success_url: `${serverUrl}/api/payments/success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${serverUrl}/api/payments/cancel?tran_id=${order.tranId}`,
            expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_MINUTES * 60,
            customer_email: buyer.email,
            line_items: [{
                quantity: 1,
                price_data: {
                    currency: "bdt",
                    unit_amount: Math.round(order.totalAmount * 100),
                    product_data: { name: `${batch.title} (${quantityKg} kg)` },
                },
            }],
            metadata: { tranId: order.tranId },
        });
        order.stripeSessionId = session.id;
        await order.save();
        return session.url;
    } catch (error) {
        console.error("Stripe checkout failed:", error.message);
        await Order.updateOne({ _id: order._id }, { $set: { status: "failed" } });
        throw httpError(502, "Could not start the payment. Please try again.");
    }
}

export function findBuyerOrders(buyerEmail, status) {
    return Order.find({ buyerEmail, ...(status && { status: String(status) }) }).sort({ createdAt: -1 });
}

export async function findBuyerOrderBySession(buyerEmail, sessionId) {
    if (!sessionId) throw httpError(400, "session_id is required");
    const order = await Order.findOne({ buyerEmail, stripeSessionId: String(sessionId) });
    if (!order) throw httpError(404, "Order not found");
    return order;
}
