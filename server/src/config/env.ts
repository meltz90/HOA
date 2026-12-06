import 'dotenv/config';

function read(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: read('JWT_SECRET', 'dev-insecure-secret-change-me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '8h',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  webUrl: process.env.WEB_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  databaseUrl: read('DATABASE_URL', 'postgresql://hoa:hoa@localhost:5432/hoa?schema=public'),
};
