import mongoose from "mongoose";

let connectionPromise;

// The promise is cached so serverless invocations reuse one connection.
export function connectDB() {
    if (!process.env.MONGODB_URI) {
        return Promise.reject(new Error("MONGODB_URI is not configured"));
    }

    connectionPromise ??= mongoose
        .connect(process.env.MONGODB_URI, {
            dbName: process.env.MONGODB_DB_NAME || "krishihaat",
        })
        .catch((error) => {
            connectionPromise = undefined;
            throw error;
        });

    return connectionPromise;
}
