import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { initializeDatabase } from './config/database';
import apiRoutes from './routes/api';
import { errorHandler } from './middleware/errorHandler';

dotenv.config();

const app = express();
// In local dev defaults to 5001; in cloud / Docker uses process.env.PORT (e.g. 8080)
const PORT = process.env.PORT || 5001;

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
app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`🚀 Time Clock Server running on http://127.0.0.1:${PORT}`);
  console.log(`📊 Health check available at http://127.0.0.1:${PORT}/health`);
});
