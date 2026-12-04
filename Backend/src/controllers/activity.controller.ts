
import mongoose from "mongoose";

import type {
  Response,
} from "express";

import {
  ActivityLog,
} from "../models/ActivityLog.model.js";

import {
  asyncHandler,
} from "../utils/asyncHandler.js";

import {
  ApiError,
} from "../utils/ApiError.js";

import {
  STATUS_CODES,
} from "../utils/statusCodes.js";

import type {
  AuthenticatedRequest,
} from "../middlewares/auth.middleware.js";

import {
  getCache,
  setCache,
} from "../service/cache.service.js";

import {
  hashCacheValue,
} from "../config/cacheKey.js";

// =====================================
// Get User Activity History
// GET /api/v1/activity
// =====================================

const ACTIVITY_CACHE_TTL = 120;

export const getUserActivities =
  asyncHandler(
    async (
      req: AuthenticatedRequest,
      res: Response
    ) => {
      // Get authenticated user ID.
      const rawUserId =
        req.user?.id ??
        req.user?._id;

      const userId =
        rawUserId?.toString();

      if (
        !userId ||
        !mongoose.isValidObjectId(userId)
      ) {
        throw new ApiError(
          STATUS_CODES.UNAUTHORIZED,
          "Unauthorized. Please log in."
        );
      }

      // Create user-specific cache key.
      const ownerCacheId = `user:${userId}`;
      const ownerHash = hashCacheValue(ownerCacheId);

      const cacheKey =
        `meettools:v1:activity:${ownerHash}:limit:50`;

      // Check Redis cache.
      const cachedLogs =
        await getCache<any[]>(cacheKey);

      if (cachedLogs !== null) {
        return res
          .status(STATUS_CODES.OK)
          .json({
            success: true,
            count: cachedLogs.length,
            data: cachedLogs,
          });
      }

      // Only return the logged-in
      // user's activity history.
      const logs =
        await ActivityLog.find({
          userId,
        })
          .sort({
            createdAt: -1,
            _id: -1,
          })
          .limit(50)
          .lean();

      // Store activity history in Redis.
      await setCache(
        cacheKey,
        logs,
        ACTIVITY_CACHE_TTL
      );

      return res
        .status(STATUS_CODES.OK)
        .json({
          success: true,
          count: logs.length,
          data: logs,
        });
    }
  );
