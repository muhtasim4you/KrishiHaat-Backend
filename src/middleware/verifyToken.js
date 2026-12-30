import { createRemoteJWKSet, jwtVerify } from "jose";
import { getDB } from "../config/db.js";
import { ObjectId } from "mongodb";

let JWKS;

function getJWKS() {
    if (JWKS) return JWKS;

    if (!process.env.CLIENT_URL) {
        throw new Error("CLIENT_URL is not configured");
    }

    const clientURL = process.env.CLIENT_URL.replace(/\/+$/, "");
    JWKS = createRemoteJWKSet(new URL(`${clientURL}/api/auth/jwks`));
    return JWKS;
}

export async function verifyToken(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
        return res.status(401).json({ message: "Authorization token is required" });
    }

    const [scheme, token] = authHeader.split(" ");

    if (scheme !== "Bearer" || !token) {
        return res.status(401).json({ message: "Use: Bearer <token>" });
    }

    try {
        const { payload } = await jwtVerify(token, getJWKS());
        let user = payload;

        const userId = payload.sub;
        if (userId) {
            const db = getDB();
            const filter = ObjectId.isValid(userId)
                ? { _id: new ObjectId(userId) }
                : { _id: userId };

            const authUser = await db.collection("user").findOne(filter)
                || await db.collection("users").findOne(filter);

            if (authUser) {
                user = { ...payload, ...authUser, sub: payload.sub };
            }
        }

        req.user = user;
        next();
    } catch (error) {
        console.error("JWT verification failed:", error.message);
        return res.status(401).json({ message: "Invalid or expired token" });
    }
}