import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../src/config/db.js";
import { Batch } from "../src/modules/batch/batch.model.js";
import { Crop } from "../src/modules/crop/crop.model.js";
import { Order } from "../src/modules/order/order.model.js";
import { Payment } from "../src/modules/payment/payment.model.js";
import { User } from "../src/modules/user/user.model.js";

const password = process.env.SEED_PASSWORD;
const clientUrl = (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/+$/, "");

const accounts = {
    rahim: { name: "Rahim Uddin", email: "rahim.operator@example.com", role: "operator", phone: "+8801700000001", district: "Rajshahi", address: "Charghat, Rajshahi", farmName: "Barind Growers Group" },
    nasrin: { name: "Nasrin Akter", email: "nasrin.operator@example.com", role: "operator", phone: "+8801700000002", district: "Khulna", address: "Dacope, Khulna", farmName: "Sundar Farmers Collective" },
    mina: { name: "Mina Rahman", email: "mina.buyer@example.com", role: "user", phone: "+8801700000003", district: "Dhaka", address: "Dhanmondi, Dhaka" },
};

const photo = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1200&q=80`;

const crops = [
    { name: "Himsagar Mango", category: "Fruit", season: "May to July", image: photo("1553279768-865429fa0078"), description: "Sweet, fibreless mango from the north-west" },
    { name: "Madhupur Pineapple", category: "Fruit", season: "June to August", image: photo("1550258987-190a2d41a8ba"), description: "Juicy pineapple from the Madhupur tract" },
    { name: "Red Tomato", category: "Vegetable", season: "November to March", image: photo("1592924357228-91a4daadcfea"), description: "Vine-ripened winter tomato" },
    { name: "Sweet Pumpkin", category: "Vegetable", season: "October to February", image: photo("1506917728037-b6af01a7d403"), description: "Firm, naturally sweet pumpkin" },
    { name: "Chinigura Rice", category: "Rice & Grain", season: "November to January", image: photo("1586201375761-83865001e31c"), description: "Small-grain aromatic rice" },
    { name: "Fresh River Fish", category: "Fish", season: "Year round", image: photo("1498654200943-1088dd4438ae"), description: "River fish, ice-packed on the day of harvest" },
    { name: "Sundarbans Honey", category: "Honey & Dairy", season: "March to May", image: photo("1587049352851-8d4e89133924"), description: "Raw forest honey" },
    { name: "Hill Spice Mix", category: "Spice", season: "January to March", image: photo("1596040033229-a9821ebd058d"), description: "Whole spices from small hill farms" },
];

// [owner, crop, title, district, days until harvest, total kg, BDT per kg, minimum kg, delivery, status, ordered kg]
const batches = [
    ["rahim", "Himsagar Mango", "Rajshahi Himsagar Mango, early harvest", "Rajshahi", 150, 2000, 120, 5, 160, "open", 20],
    ["rahim", "Himsagar Mango", "Chapai Himsagar, family orchard", "Chapai Nawabganj", 165, 900, 135, 5, 180, "open", 0],
    ["rahim", "Red Tomato", "Bogura vine-ripened tomatoes", "Bogura", 40, 1200, 65, 5, 140, "open", 0],
    ["rahim", "Sweet Pumpkin", "Rangpur sweet pumpkins", "Rangpur", 30, 1600, 48, 5, 150, "open", 0],
    ["rahim", "Chinigura Rice", "Naogaon aromatic Chinigura rice", "Naogaon", 60, 2200, 92, 10, 190, "open", 0],
    ["nasrin", "Sundarbans Honey", "Satkhira forest blossom honey", "Satkhira", 95, 360, 880, 2, 220, "open", 0],
    ["nasrin", "Hill Spice Mix", "Rangamati hill spices", "Rangamati", 55, 700, 160, 3, 140, "open", 0],
    ["nasrin", "Madhupur Pineapple", "Madhupur pineapples, summer harvest", "Tangail", 170, 800, 70, 5, 160, "open", 0],
    ["nasrin", "Sundarbans Honey", "Wild Sundarbans honey, first collection", "Khulna", 85, 30, 850, 2, 220, "open", 30],
    ["rahim", "Red Tomato", "Mymensingh early tomatoes", "Mymensingh", 25, 40, 70, 5, 150, "open", 40],
    ["nasrin", "Fresh River Fish", "Pabna river fish harvest", "Pabna", -2, 300, 420, 2, 260, "dispatched", 5],
    ["rahim", "Chinigura Rice", "Jashore Chinigura, new crop", "Jashore", -20, 1000, 95, 10, 200, "delivered", 25],
    ["nasrin", "Sweet Pumpkin", "Khulna field pumpkins", "Khulna", -30, 500, 45, 5, 150, "delivered", 15],
];

const orderStatus = { open: "confirmed", dispatched: "dispatched", delivered: "delivered" };

async function ensureAccount(account) {
    let user = await User.findOne({ email: account.email });
    if (!user) {
        // Better Auth creates the account, so the password is hashed the normal way.
        const response = await fetch(`${clientUrl}/api/auth/sign-up/email`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: clientUrl },
            body: JSON.stringify({ ...account, password }),
        });
        if (!response.ok) throw new Error(`Could not register ${account.email}: ${response.status} ${await response.text()}`);
        user = await User.findOne({ email: account.email });
        if (!user) throw new Error("The client uses a different database from this server");
    }
    if (user.role !== account.role) throw new Error(`${account.email} already exists with another role`);
    if (account.role === "operator" && !user.isVerified) {
        user.isVerified = true;
        await user.save();
    }
    return user;
}

async function seedBatch(row, people, cropsByName) {
    const [owner, cropName, title, district, days, totalKg, pricePerKg, minOrderKg, deliveryCharge, status, orderedKg] = row;
    const operator = people[owner];
    const crop = cropsByName[cropName];
    if (await Batch.exists({ title, operatorEmail: operator.email })) return false;

    const buyer = people.mina;
    await mongoose.connection.transaction(async (session) => {
        const [batch] = await Batch.create([{
            cropId: crop._id, cropName, category: crop.category, title, district,
            description: `${crop.description}. Grown by ${operator.farmName} in ${district} and packed on the day of harvest.`,
            image: crop.image,
            harvestDate: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
            totalKg, availableKg: totalKg - orderedKg, pricePerKg, minOrderKg, deliveryCharge, status,
            operatorName: operator.name, operatorEmail: operator.email, farmName: operator.farmName,
        }], { session });
        if (!orderedKg) return;

        const tranId = `KH-DEMO-${batch.id.slice(-10).toUpperCase()}`;
        const totalAmount = orderedKg * pricePerKg + deliveryCharge;
        const [order] = await Order.create([{
            batchId: batch._id, batchTitle: title, cropName, image: batch.image, harvestDate: batch.harvestDate,
            operatorEmail: operator.email, farmName: operator.farmName, buyerName: buyer.name, buyerEmail: buyer.email,
            buyerPhone: buyer.phone, deliveryDistrict: buyer.district, deliveryAddress: buyer.address,
            quantityKg: orderedKg, pricePerKg, deliveryCharge, totalAmount, tranId,
            status: orderStatus[status], paymentStatus: "paid",
        }], { session });
        await Payment.create([{
            orderId: order._id, batchId: batch._id, tranId, valId: "demo", amount: totalAmount, status: "VALID", cardType: "VISA",
            batchTitle: title, cropName, buyerEmail: buyer.email, operatorEmail: operator.email,
        }], { session });
    });
    return true;
}

async function seed() {
    if (!password) throw new Error("Set SEED_PASSWORD to the password for the demo accounts");
    await connectDB();
    await Promise.all([Crop, Batch, Order, Payment].map((model) => model.init()));

    const people = {};
    for (const [key, account] of Object.entries(accounts)) people[key] = await ensureAccount(account);

    const cropsByName = {};
    for (const crop of crops) {
        cropsByName[crop.name] = await Crop.findOne({ name: crop.name }) || await Crop.create(crop);
    }

    let added = 0;
    for (const row of batches) if (await seedBatch(row, people, cropsByName)) added += 1;
    console.log(`Seed complete: ${crops.length} crops and ${batches.length} batches checked, ${added} batches added`);
}

seed()
    .catch((error) => {
        console.error("Seed failed:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
