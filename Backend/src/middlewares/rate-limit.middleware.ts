
import type { Request } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";

import { redis } from "../config/redis.js";

// =====================================
// Request Identity
// =====================================

type IdentityRequest = Request & {
  user?: {
    id: string;
    _id: string;
    role?: "user" | "admin";
  };
  guestId?: string;
};

const getIdentityKey = (req: Request): string => {
  const identityReq = req as IdentityRequest;

  if (identityReq.user?.id) {
    return `user:${identityReq.user.id}`;
  }

  if (identityReq.guestId) {
    return `guest:${identityReq.guestId}`;
  }

  return `ip:${ipKeyGenerator(req.ip ?? "unknown")}`;
};

// =====================================
// Shared Redis Store
// =====================================

const createRedisStore = (prefix: string) =>
  new RedisStore({
    sendCommand: (...args: string[]) =>
      redis.call(args[0]!, ...args.slice(1)) as Promise<any>,
    prefix,
  });

// =====================================
// General API Limiter
// =====================================

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,

  standardHeaders: "draft-7",
  legacyHeaders: false,

  store: createRedisStore("rate-limit:api:"),

  message: {
    success: false,
    message:
      "Too many requests. Please try again after 15 minutes.",
  },

  skip: (req) => req.method === "OPTIONS",

  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message:
        "Too many requests. Please try again after 15 minutes.",
    });
  },
});

// =====================================
// Authentication Limiter
// =====================================

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,

  standardHeaders: "draft-7",
  legacyHeaders: false,

  store: createRedisStore("rate-limit:auth:"),

  message: {
    success: false,
    message:
      "Too many authentication attempts. Please try again after 15 minutes.",
  },

  skip: (req) => req.method === "OPTIONS",

  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message:
        "Too many authentication attempts. Please try again after 15 minutes.",
    });
  },
});

// =====================================
// Document & Image Tool IP Limiter
// Maximum 10 requests per minute per IP
// =====================================

export const toolLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,

  standardHeaders: "draft-7",
  legacyHeaders: false,

  store: createRedisStore("rate-limit:tools:ip:"),

  skip: (req) => req.method === "OPTIONS",

  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message:
        "Maximum 10 tool requests allowed per minute. Please try again later.",
    });
  },
});

// =====================================
// Identity-Based Hourly Limiter
//
// Logged-in user: 20 per hour
// Guest: 10 per hour
// =====================================

export const identityToolHourlyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,

  limit: (req) => {
    const identityReq = req as IdentityRequest;

    return identityReq.user?.id ? 20 : 10;
  },

  keyGenerator: getIdentityKey,

  standardHeaders: "draft-7",
  legacyHeaders: false,

  store: createRedisStore("rate-limit:tools:identity:hourly:"),

  skip: (req) => req.method === "OPTIONS",

  handler: (req, res) => {
    const identityReq = req as IdentityRequest;

    res.status(429).json({
      success: false,
      message: identityReq.user?.id
        ? "You have reached your limit of 20 conversions per hour."
        : "You have reached your guest limit of 10 conversions per hour.",
    });
  },
});

// =====================================
// Identity-Based Daily Limiter
//
// Logged-in user: 50 per 24 hours
// Guest: 20 per 24 hours
// =====================================

export const identityToolDailyLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,

  limit: (req) => {
    const identityReq = req as IdentityRequest;

    return identityReq.user?.id ? 50 : 20;
  },

  keyGenerator: getIdentityKey,

  standardHeaders: "draft-7",
  legacyHeaders: false,

  store: createRedisStore("rate-limit:tools:identity:daily:"),

  skip: (req) => req.method === "OPTIONS",

  handler: (req, res) => {
    const identityReq = req as IdentityRequest;

    res.status(429).json({
      success: false,
      message: identityReq.user?.id
        ? "You have reached your limit of 50 conversions in 24 hours."
        : "You have reached your guest limit of 20 conversions in 24 hours.",
    });
  },
});
