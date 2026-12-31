import { findBuyerOrderBySession } from "../order/order.service.js";
import * as paymentService from "./payment.service.js";

const checkoutEvents = [
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "checkout.session.expired",
];

function redirectToClient(res, page, params = {}) {
    const clientUrl = (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/+$/, "");
    const query = new URLSearchParams(params).toString();
    res.redirect(303, `${clientUrl}/payment/${page}${query ? `?${query}` : ""}`);
}

function redirectAfterPayment(res, { order, paid }, unpaidPage) {
    if (paid) return redirectToClient(res, "success", { session_id: order.stripeSessionId });
    redirectToClient(res, unpaidPage, { batchId: order.batchId.toString() });
}

// Stripe sends the buyer's browser here after checkout.
export async function paymentSuccess(req, res) {
    try {
        redirectAfterPayment(res, await paymentService.processCheckout(req.query.session_id), "fail");
    } catch (error) {
        console.error("Payment validation failed:", error.message);
        redirectToClient(res, "fail", { reason: "unverified" });
    }
}

export async function paymentCancel(req, res) {
    try {
        redirectAfterPayment(res, await paymentService.cancelCheckout(req.query.tran_id), "cancel");
    } catch (error) {
        console.error("Payment cancellation failed:", error.message);
        redirectToClient(res, "cancel");
    }
}

// Covers buyers who pay but close the browser before being redirected.
export async function stripeWebhook(req, res) {
    const event = paymentService.readWebhook(req.body, req.headers["stripe-signature"]);
    if (checkoutEvents.includes(event.type)) {
        try {
            await paymentService.processCheckout(event.data.object.id);
        } catch (error) {
            // Retrying cannot help when the order does not exist or does not match.
            if (!error.status) throw error;
            console.error("Stripe webhook skipped:", error.message);
        }
    }
    res.json({ received: true });
}

export async function listMyPayments(req, res) {
    res.json({ payments: await paymentService.findBuyerPayments(req.user.email) });
}

export async function getPaidOrder(req, res) {
    res.json({ order: await findBuyerOrderBySession(req.user.email, req.query.session_id) });
}
