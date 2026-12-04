import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { initializeDatabase, closeDatabase, prisma } from './config/database';
import apiRoutes from './routes/api';
import mobileRoutes from './routes/mobileRoutes';
import { errorHandler } from './middleware/errorHandler';
import { apiRateLimiter } from './middleware/rateLimiter';
import { SSEService } from './services/sseService';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

// Trust first proxy (Fly.io edge proxy) so req.ip and rate-limiting work accurately
app.set('trust proxy', 1);

// Disable Express ETag generation so API responses are never served stale from 304 caches
app.set('etag', false);

// Security HTTP headers (CSP relaxed slightly for SPA / SSE compatibility)
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);

// Configurable CORS (allows credentials for HttpOnly refresh token cookies)
const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const isDevLocalOrLanOrigin = (origin: string): boolean => {
  try {
    const { hostname } = new URL(origin);
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname.startsWith('10.') ||
      hostname.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname) ||
      hostname.endsWith('.ngrok-free.app') ||
      hostname.endsWith('.ngrok-free.dev') ||
      hostname.endsWith('.ngrok.io')
    );
  } catch {
    return false;
  }
};

app.use(
  cors({
    origin: (origin, callback) => {
      const isDev = process.env.NODE_ENV !== 'production';
      // Allow same-origin requests, configured origins, or local/LAN/ngrok origins in development
      if (
        !origin ||
        allowedOrigins.length === 0 ||
        allowedOrigins.includes('*') ||
        allowedOrigins.includes(origin) ||
        (isDev && isDevLocalOrLanOrigin(origin))
      ) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Request logger for debugging & auditing
app.use((req, _res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.url}`);
  next();
});

// Prevent HTTP/proxy caching on all API routes so changes reflect immediately
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// Apply rate limiter & mount API routes (Legacy/Admin + Versioned Mobile PWA API)
app.use('/api/v1/mobile', apiRateLimiter, mobileRoutes);
app.use('/api', apiRateLimiter, apiRoutes);

// Health check endpoint with live PostgreSQL probe (used by Fly.io health checks)
app.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      database: 'postgresql',
      service: 'employee-timeclock-api',
      version: '2.0.0',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      database: 'unreachable',
      service: 'employee-timeclock-api',
      timestamp: new Date().toISOString(),
    });
  }
});

// Serve Mobile PWA static build under /mobile (Phase 3)
const mobilePwaDist = path.join(__dirname, '../../mobile-pwa/dist');
if (fs.existsSync(mobilePwaDist)) {
  console.log(`📱 Serving Mobile PWA static assets from ${mobilePwaDist}`);
  app.use('/mobile', express.static(mobilePwaDist));
  app.get('/mobile/*', (_req, res) => {
    res.sendFile(path.join(mobilePwaDist, 'index.html'));
  });
}

// Serve primary Kiosk & Admin frontend static build files in production
const frontendDist = path.join(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  console.log(`📦 Serving frontend static assets from ${frontendDist}`);
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.url.startsWith('/api') || req.url.startsWith('/health') || req.url.startsWith('/mobile')) {
      return next();
    }
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Centralized Error Handler
app.use(errorHandler);

/**
 * Bootstraps PostgreSQL connectivity, seeds defaults, and starts the HTTP server.
 */
async function bootstrap(): Promise<void> {
  try {
    await initializeDatabase();

    const server = app.listen(Number(PORT), '0.0.0.0', () => {
      console.log(`🚀 Time Clock Server v2.0 running on http://127.0.0.1:${PORT}`);
      console.log(`📊 Health check available at http://127.0.0.1:${PORT}/health`);
    });

    const handleGracefulShutdown = async (signal: string): Promise<void> => {
      console.log(`🛑 Received ${signal}. Closing SSE streams and PostgreSQL pool...`);
      SSEService.closeAllClients();
      server.close(async () => {
        await closeDatabase();
        process.exit(0);
      });

      setTimeout(async () => {
        await closeDatabase();
        process.exit(0);
      }, 5000).unref();
    };

    process.on('SIGTERM', () => void handleGracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => void handleGracefulShutdown('SIGINT'));
  } catch (err) {
    console.error('❌ Fatal error during server bootstrap:', err);
    await closeDatabase();
    process.exit(1);
  }
}

void bootstrap();
