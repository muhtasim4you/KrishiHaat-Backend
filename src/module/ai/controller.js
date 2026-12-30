import { getDB } from "../../config/db.js";

export async function assistant(req, res) {
    const message = String(req.body.message || "").trim();
    if (!message) return res.status(400).json({ message: "Message is required" });

    if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ message: "GEMINI_API_KEY is not configured" });
    }

    const batches = await getDB().collection("batches")
        .find({ status: "open", availableKg: { $gt: 0 } })
        .sort({ harvestDate: 1 })
        .limit(20)
        .toArray();
    const context = batches.map((batch) =>
        `${batch.title} | ${batch.cropName} | ${batch.district} | ${batch.availableKg} kg | ৳${batch.pricePerKg}/kg`,
    ).join("\n");

    const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: `You are a harvest marketplace assistant. Use only the available batches below. User message: ${message}\nAvailable batches:\n${context || "No open batches"}` }] }],
        }),
    });
    if (!response.ok) {
        const detail = await response.text();
        console.error("Gemini API failed:", detail);
        return res.status(502).json({ message: "The AI assistant is currently unavailable" });
    }
    const data = await response.json();
    const answer = data.candidates?.[0]?.content?.parts?.map((part) => part.text).filter(Boolean).join("\n");
    if (!answer) return res.status(502).json({ message: "The AI assistant returned an empty response" });
    res.json({ answer });
}
