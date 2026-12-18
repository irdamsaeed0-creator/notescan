/**
 * Central app configuration.
 * Change GEMINI_MODEL here if you want to switch to another Gemini model.
 */
export const GEMINI_MODEL = "gemini-3.5-flash-lite";

/**
 * Maximum image size allowed by the API route (4 MB).
 * Browser-side compression ensures uploaded images stay under this limit.
 */
export const MAX_IMAGE_SIZE_BYTES = 4 * 1024 * 1024;
export const TARGET_COMPRESSED_BYTES = 3.8 * 1024 * 1024;

export const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
