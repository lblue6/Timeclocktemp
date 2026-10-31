import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { initializeDatabase, closeDatabase } from './config/database';
import apiRoutes from './routes/api';
import { errorHandler } from './middleware/errorHandler';
import { SSEService } from './services/sseService';

dotenv.config();

const app = express();
// In local dev defaults to 5001; in cloud / Docker uses process.env.PORT (e.g. 8080)
const PORT = process.env.PORT || 5001;

// Disable Express ETag generation so API responses are never served stale from 304 caches
app.set('etag', false);

// Global Middlewares
app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logger for debugging & auditing
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.url}`);
  next();
});

// Initialize SQLite Database schema & seeds
initializeDatabase();

// Prevent HTTP/proxy caching on all API routes so changes reflect immediately
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// Mount API routes
app.use('/api', apiRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'employee-timeclock-api', timestamp: new Date().toISOString() });
});

// Serve frontend static build files in production
const frontendDist = path.join(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  console.log(`📦 Serving frontend static assets from ${frontendDist}`);
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.url.startsWith('/api') || req.url.startsWith('/health')) {
      return next();
    }
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Centralized Error Handler
app.use(errorHandler);

// Start server on 0.0.0.0 so local network and containers can bind cleanly
const server = app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`🚀 Time Clock Server running on http://127.0.0.1:${PORT}`);
  console.log(`📊 Health check available at http://127.0.0.1:${PORT}/health`);
});

/**
 * Handles graceful shutdown signals (SIGTERM/SIGINT) when Fly.io auto-stops
 * the machine or during container redeployments, ensuring all SQLite WAL
 * transactions are checkpointed to the persistent volume before exit.
 */
function handleGracefulShutdown(signal: string): void {
  console.log(`🛑 Received ${signal}. Flushing database and shutting down gracefully...`);
  SSEService.closeAllClients();
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });

  // Fallback timeout in case active sockets hang
  setTimeout(() => {
    closeDatabase();
    process.exit(0);
  }, 5000).unref();
}

process.on('SIGTERM', () => handleGracefulShutdown('SIGTERM'));
process.on('SIGINT', () => handleGracefulShutdown('SIGINT'));
