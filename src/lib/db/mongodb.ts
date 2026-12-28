import mongoose from "mongoose";

import { env } from "@/lib/config/env";

interface MongooseCache {
  connection: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

const globalCache = globalThis as typeof globalThis & {
  mongooseCache?: MongooseCache;
};

const cache = globalCache.mongooseCache ?? {
  connection: null,
  promise: null,
};

globalCache.mongooseCache = cache;

export async function connectMongo(): Promise<typeof mongoose> {
  if (cache.connection) {
    return cache.connection;
  }

  if (!env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required to connect to MongoDB.");
  }

  if (!cache.promise) {
    cache.promise = mongoose.connect(env.MONGODB_URI, {
      bufferCommands: false,
    });
  }

  cache.connection = await cache.promise;
  return cache.connection;
}
