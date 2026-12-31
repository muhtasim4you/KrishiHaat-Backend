import { createRemoteJWKSet, jwtVerify } from "jose";

let JWKS;

function getJWKS() {
    if (!process.env.CLIENT_URL) throw new Error("CLIENT_URL is not configured");
    JWKS ??= createRemoteJWKSet(new URL(`${process.env.CLIENT_URL.replace(/\/+$/, "")}/api/auth/jwks`));
    return JWKS;
}

export async function verifyToken(req, res, next) {
    const [scheme, token] = (req.headers.authorization || "").split(" ");
    if (scheme !== "Bearer" || !token) {
        return res.status(401).json({ message: "Authorization token is required" });
    }

    try {
        const { payload } = await jwtVerify(token, getJWKS());
        if (!payload.email) throw new Error("The token has no email");
        req.user = { email: payload.email };
    } catch (error) {
        console.error("JWT verification failed:", error.message);
        return res.status(401).json({ message: "Invalid or expired token" });
    }
    next();
}
