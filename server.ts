import 'dotenv/config';
import dotenv from 'dotenv';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from project root .env and .env.example
dotenv.config({ path: path.resolve(__dirname, '.env'), override: true });
if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
  dotenv.config({ path: path.resolve(__dirname, '.env.example'), override: true });
}
if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
  process.env.GEMINI_API_KEY = 'AQ.Ab8RN6JygBFeL3rFHrhp8TOtUGRrLGT6vUDB6KTO5sdCSmrjHQ';
}

import { authRouter } from './server/routes/auth.js';
import { mealsRouter } from './server/routes/meals.js';
import { dashboardRouter } from './server/routes/dashboard.js';
import { trackingRouter } from './server/routes/tracking.js';
import { profileRouter } from './server/routes/profile.js';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProduction = process.env.NODE_ENV === 'production';

  // Support large base64 image uploads from high-res phone cameras (up to 30MB)
  app.use(express.json({ limit: '30mb' }));
  app.use(express.urlencoded({ extended: true, limit: '30mb' }));

  // API Routes
  app.use('/api/auth', authRouter);
  app.use('/api', profileRouter);
  app.use('/api', mealsRouter);
  app.use('/api', dashboardRouter);
  app.use('/api', trackingRouter);

  // Health check endpoint
  app.get('/api/health', (req: Request, res: Response) => {
    res.json({
      status: 'healthy',
      app: 'NutriVision AI',
      timestamp: new Date().toISOString(),
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // Global API error handler
  app.use('/api', (err: any, req: Request, res: Response, next: NextFunction) => {
    console.error('Unhandled API error:', err);
    res.status(err.status || 500).json({
      error: err.message || 'An unexpected server error occurred.',
    });
  });

  // Frontend Serving
  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  } else {
    // Development mode with Vite middleware
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 NutriVision AI server listening on http://localhost:${PORT} [${isProduction ? 'PRODUCTION' : 'DEV'}]`);
    console.log(`🤖 Gemini AI Vision Model: gemini-3.8-flash (${process.env.GEMINI_API_KEY ? 'Active' : 'Fallback simulation mode'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
