import { z } from 'zod';

export const VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-msvideo',
] as const;

const MAX_SIZE = 500 * 1024 * 1024; // 500 MB

/** Step 1 of upload: register the video + get a presigned R2 URL. */
export const presignSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(200),
  description: z.string().max(2000).nullable().optional(),
  filename: z.string().min(1),
  contentType: z.enum(VIDEO_MIME_TYPES),
  fileSize: z.number().int().positive().max(MAX_SIZE, 'File exceeds 500MB limit'),
  categoryIds: z.array(z.string().min(1)).min(1, 'At least one category is required'),
});

export const updateVideoSchema = z.object({
  title: z.string().min(3).max(200).optional(),
  description: z.string().max(2000).nullable().optional(),
  categoryIds: z.array(z.string().min(1)).min(1).optional(),
});

export const publishSchema = z.object({
  publish: z.boolean(),
});

export type PresignInput = z.infer<typeof presignSchema>;
export type UpdateVideoInput = z.infer<typeof updateVideoSchema>;
