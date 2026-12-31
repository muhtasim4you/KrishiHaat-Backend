import Stripe from "stripe";
import { getDB } from "../../config/db.js";
import { batchesCollection, batchFilter } from "../batch/model.js";

function stripeClient() {
    if (!process.env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY is not configured");
    return new Stripe(process.env.STRIPE_SECRET_KEY);
}

function serializeOrder(order) {
    return {
        ...order,
        id: order.id || order._id?.toString(),
        _id: order._id?.toString(),
        createdAt: order.createdAt instanceof Date ? order.createdAt.toISOString() : order.createdAt,
        updatedAt: order.updatedAt instanceof Date ? order.updatedAt.toISOString() : order.updatedAt,
        harvestDate: order.harvestDate instanceof Date ? order.harvestDate.toISOString() : order.harvestDate,
    };
}

export async function createOrder(req, res) {
    if (req.user?.role !== "user") return res.status(403).json({ message: "Buyer account access is required" });
    const { batchId, quantityKg, buyerPhone, deliveryDistrict, deliveryAddress } = req.body;
    const quantity = Number(quantityKg);
    if (!batchId || !Number.isFinite(quantity) || quantity <= 0) return res.status(400).json({ message: "Valid batchId and quantityKg are required" });
    if (!buyerPhone || !deliveryDistrict || !deliveryAddress) return res.status(400).json({ message: "Phone, district, and address are required" });

    let releaseReservation;
    try {
        const batch = await batchesCollection().findOne(batchFilter(String(batchId)));
        if (!batch) return res.status(404).json({ message: "Batch not found" });
        if (batch.status !== "open") return res.status(400).json({ message: "This batch is not open" });
        if (new Date(batch.harvestDate) <= new Date()) return res.status(400).json({ message: "The harvest date has passed" });
        if (quantity < Number(batch.minOrderKg)) return res.status(400).json({ message: `Minimum order is ${batch.minOrderKg} kg` });
        if (quantity > Number(batch.availableKg)) return res.status(400).json({ message: "Not enough kg is available" });

        // Atomically reserve stock while the checkout is pending.
        const reserve = await batchesCollection().updateOne(
            { _id: batch._id, status: "open", availableKg: { $gte: quantity } },
            { $inc: { availableKg: -quantity }, $set: { updatedAt: new Date() } }
        );
        if (reserve.matchedCount === 0) return res.status(409).json({ message: "The batch availability changed. Please retry." });

        releaseReservation = () => batchesCollection().updateOne(
            { _id: batch._id },
            { $inc: { availableKg: quantity }, $set: { updatedAt: new Date() } },
        );

        const totalAmount = (quantity * Number(batch.pricePerKg)) + Number(batch.deliveryCharge || 0);
        const now = new Date();
        const order = {
            batchId: batch._id.toString(),
            batchTitle: batch.title,
            cropId: batch.cropId,
            cropName: batch.cropName,
            farmName: batch.farmName,
            operatorId: batch.operatorId,
            buyerId: req.user.sub || req.user._id?.toString(),
            buyerName: req.user.name,
            buyerEmail: req.user.email,
            buyerPhone: String(buyerPhone).trim(),
            deliveryDistrict: String(deliveryDistrict).trim(),
            deliveryAddress: String(deliveryAddress).trim(),
            quantityKg: quantity,
            pricePerKg: Number(batch.pricePerKg),
            deliveryCharge: Number(batch.deliveryCharge || 0),
            totalAmount,
            status: "pending",
            paymentStatus: "pending",
            harvestDate: batch.harvestDate,
            image: batch.image,
            createdAt: now,
            updatedAt: now,
        };
        const orderResult = await getDB().collection("orders").insertOne(order);
        const orderId = orderResult.insertedId.toString();
        const releaseStock = releaseReservation;
        releaseReservation = async () => {
            await releaseStock();
            await getDB().collection("orders").updateOne(
                { _id: orderResult.insertedId },
                { $set: { status: "failed", paymentStatus: "failed", updatedAt: new Date() } },
            );
        };

        const frontendURL = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/+$/, "");
        const session = await stripeClient().checkout.sessions.create({
            mode: "payment",
            success_url: `${frontendURL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${frontendURL}/payment/cancel?batchId=${batch._id}`,
            customer_email: req.user.email,
            line_items: [{
                quantity: 1,
                price_data: {
                    currency: "bdt",
                    unit_amount: Math.round(totalAmount * 100),
                    product_data: { name: `${batch.title} (${quantity} kg)` },
                },
            }],
            metadata: { orderId, batchId: batch._id.toString(), buyerId: order.buyerId },
        });
        // From here the Stripe webhook releases the stock if the session expires.
        releaseReservation = undefined;

        await getDB().collection("orders").updateOne(
            { _id: orderResult.insertedId },
            { $set: { stripeSessionId: session.id, updatedAt: new Date() } },
        );
        await getDB().collection("payments").insertOne({
            orderId,
            batchId: batch._id.toString(),
            batchTitle: batch.title,
            cropName: batch.cropName,
            farmName: batch.farmName,
            buyerId: order.buyerId,
            buyerName: order.buyerName,
            buyerEmail: order.buyerEmail,
            operatorId: batch.operatorId,
            operatorEmail: batch.operatorEmail,
            stripeSessionId: session.id,
            amount: totalAmount,
            method: "STRIPE_CARD",
            status: "PENDING",
            tranId: session.id,
            createdAt: now,
            updatedAt: now,
        });

        res.status(201).json({ checkoutUrl: session.url });
    } catch (error) {
        console.error("Create order failed:", error);
        if (releaseReservation) {
            await releaseReservation().catch((releaseError) => console.error("Could not release reserved stock:", releaseError));
        }
        res.status(error.status || 500).json({ message: error.message || "Failed to create order" });
    }
}

export async function getMyOrders(req, res) {
    const buyerId = req.user?.sub || req.user?._id?.toString();
    const filter = { buyerId };
    if (req.query.status) filter.status = req.query.status;
    const orders = await getDB().collection("orders").find(filter).sort({ createdAt: -1 }).toArray();
    res.json({ orders: orders.map(serializeOrder) });
}
