import axios from "axios";

// Next.js API rewrite forwards requests
// to the Express backend.
const API_URL = "/api/v1/jobs";

// Axios instance with HttpOnly cookie support
const jobsAPI = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 30000,
  headers: {
    Accept: "application/json",
  },
});

// =====================================
// Jobs History Cache
// =====================================

const JOBS_CACHE_TTL = 120 * 1000;

type JobsCacheEntry = {
  data: unknown;
  expiresAt: number;
};

const jobsCache = new Map<string, JobsCacheEntry>();

const getJobsCacheKey = (
  page: number,
  status?: JobStatus
) => `jobs:page:${page}:status:${status || "all"}`;

export const clearUserJobsCache = () => {
  jobsCache.clear();
};

// Optional job status filter
export type JobStatus =
  | "waiting"
  | "active"
  | "completed"
  | "failed"
  | "delayed"
  | string;

// 1. Get user jobs history from real backend
export const fetchUserJobs = async (
  page: number = 1,
  status?: JobStatus
) => {
  const cacheKey = getJobsCacheKey(page, status);
  const cachedEntry = jobsCache.get(cacheKey);

  if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
    return cachedEntry.data;
  }

  if (cachedEntry) {
    jobsCache.delete(cacheKey);
  }

  const response = await jobsAPI.get("", {
    params: {
      page,
      ...(status ? { status } : {}),
    },
  });

  jobsCache.set(cacheKey, {
    data: response.data,
    expiresAt: Date.now() + JOBS_CACHE_TTL,
  });

  return response.data;
};

// 2. Get a single job by ID
export const fetchJobById = async (
  jobId: string
) => {
  if (!jobId || !jobId.trim()) {
    throw new Error("Job ID is required.");
  }

  const response = await jobsAPI.get(
    `/${encodeURIComponent(jobId)}`
  );

  return response.data;
};

// 3. Delete a job by ID
export const deleteJob = async (
  jobId: string
) => {
  if (!jobId || !jobId.trim()) {
    throw new Error("Job ID is required.");
  }

  const response = await jobsAPI.delete(
    `/${encodeURIComponent(jobId)}`
  );

  clearUserJobsCache();

  return response.data;
};