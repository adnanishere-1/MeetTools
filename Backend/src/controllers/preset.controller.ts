
import mongoose from "mongoose";

import type {
  Request,
  Response,
} from "express";

import { Preset } from "../models/Preset.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { STATUS_CODES } from "../utils/statusCodes.js";

import {
  getCache,
  setCache,
  deleteCache,
} from "../service/cache.service.js";

// =====================================
// Cache Configuration
// =====================================

const PRESETS_CACHE_TTL = 120;

// =====================================
// Helpers
// =====================================

type AuthenticatedRequest = Request & {
  user?: {
    id: string;
  };
};

const getAuthenticatedUserId = (
  req: AuthenticatedRequest
): string => {
  const userId = req.user?.id;

  if (
    !userId ||
    !mongoose.isValidObjectId(userId)
  ) {
    throw new ApiError(
      STATUS_CODES.UNAUTHORIZED,
      "Not authorized, user ID missing"
    );
  }

  return userId;
};

const getPresetsCacheKey = (userId: string): string => {
  return `meettools:v1:presets:user:${userId}`;
};

const invalidatePresetsCache = async (
  userId: string
): Promise<void> => {
  try {
    await deleteCache(getPresetsCacheKey(userId));
  } catch (error) {
    console.error(
      "[PresetController] Presets cache invalidation failed:",
      error
    );
  }
};

const isDuplicateKeyError = (
  error: unknown
): boolean => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
};

// =====================================
// Create Preset
// POST /api/v1/presets
// =====================================

export const createPreset = asyncHandler(
  async (
    req: AuthenticatedRequest,
    res: Response
  ) => {
    const userId = getAuthenticatedUserId(req);

    const {
      name,
      description,
      options,
      isDefault,
    } = req.body;

    const shouldBeDefault =
      isDefault === true;

    try {
      let preset;

      if (shouldBeDefault) {
        // A transaction prevents losing the old
        // default if the new preset cannot be saved.
        const session =
          await mongoose.startSession();

        try {
          await session.withTransaction(
            async () => {
              await Preset.updateMany(
                {
                  userId,
                  isDefault: true,
                },
                {
                  $set: {
                    isDefault: false,
                  },
                },
                { session }
              );

              const created =
                await Preset.create(
                  [
                    {
                      userId,
                      name,
                      description,
                      options,
                      isDefault: true,
                    },
                  ],
                  { session }
                );

              preset = created[0];
            }
          );
        } finally {
          await session.endSession();
        }
      } else {
        preset = await Preset.create({
          userId,
          name,
          description,
          options,
          isDefault: false,
        });
      }

      // Invalidate this user's presets cache after successful creation.
      await invalidatePresetsCache(userId);

      return res
        .status(STATUS_CODES.CREATED)
        .json({
          success: true,
          message:
            "Preset created successfully",
          preset,
        });
    } catch (error: unknown) {
      if (isDuplicateKeyError(error)) {
        throw new ApiError(
          STATUS_CODES.CONFLICT,
          "A preset with this name or default setting already exists"
        );
      }

      throw error;
    }
  }
);

// =====================================
// Get User Presets
// GET /api/v1/presets
// =====================================

export const getUserPresets = asyncHandler(
  async (
    req: AuthenticatedRequest,
    res: Response
  ) => {
    const userId = getAuthenticatedUserId(req);

    const cacheKey = getPresetsCacheKey(userId);

    // Redis cache lookup
    const cachedResult = await getCache<{
      success: boolean;
      count: number;
      presets: unknown[];
    }>(cacheKey);

    if (cachedResult) {
      return res
        .status(STATUS_CODES.OK)
        .json(cachedResult);
    }

    const presets = await Preset.find({
      userId,
    })
      .sort({
        createdAt: -1,
      })
      .lean();

    const responseData = {
      success: true,
      count: presets.length,
      presets,
    };

    // Redis cache write - 120 seconds
    await setCache(
      cacheKey,
      responseData,
      PRESETS_CACHE_TTL
    );

    return res
      .status(STATUS_CODES.OK)
      .json(responseData);
  }
);

// =====================================
// Delete Preset
// DELETE /api/v1/presets/:presetId
// =====================================

export const deletePreset = asyncHandler(
  async (
    req: AuthenticatedRequest,
    res: Response
  ) => {
    const userId = getAuthenticatedUserId(req);

    const presetId = req.params.presetId;

    if (
      !presetId ||
      !mongoose.isValidObjectId(presetId)
    ) {
      throw new ApiError(
        STATUS_CODES.BAD_REQUEST,
        "Invalid preset ID"
      );
    }

    const preset =
      await Preset.findOneAndDelete({
        _id: presetId,
        userId,
      });

    if (!preset) {
      throw new ApiError(
        STATUS_CODES.NOT_FOUND,
        "Preset not found"
      );
    }

    // Invalidate this user's presets cache after successful deletion.
    await invalidatePresetsCache(userId);

    return res
      .status(STATUS_CODES.OK)
      .json({
        success: true,
        message:
          "Preset deleted successfully",
      });
  }
);
