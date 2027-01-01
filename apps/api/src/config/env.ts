import 'dotenv/config';
import { z } from 'zod';

/**
 * Environment schema — validated once at boot so misconfiguration fails fast.
 *
 * Every connection string is required. There is no meaningful zero-config boot now that
 * auth, the database and uploads exist (JWT secrets and all five R2_* vars have been
 * required for a while). A missing var fails here, loudly, naming itself — rather than
 * dying deep inside Prisma, or polling a queue nobody writes to.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3001),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DIRECT_URL: z.string().min(1, 'DIRECT_URL is required (prisma migrate deploy needs it)'),

  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().default(900), // 15 min
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),

  // Object storage (S3-compatible: Cloudflare R2 in prod, MinIO in local dev)
  R2_ACCOUNT_ID: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET_NAME: z.string().min(1),
  R2_PUBLIC_URL: z.string().url(),
  // Optional endpoint override — set for MinIO; leave unset to use the R2 endpoint.
  S3_ENDPOINT: z.string().url().optional(),
  S3_FORCE_PATH_STYLE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),

  // Redis (queue)
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const corsOrigins = env.CORS_ORIGINS.split(',').map((s) => s.trim());
