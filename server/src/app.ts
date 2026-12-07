import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/error.js';
import authRoutes from './routes/auth.routes.js';
import usersRoutes from './routes/users.routes.js';
import rolesRoutes from './routes/roles.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import dashboardConfigRoutes from './routes/dashboard-config.routes.js';
import notificationsRoutes from './routes/notifications.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import paymentsRoutes from './routes/payments.routes.js';
import homeownersRoutes from './routes/homeowners.routes.js';
import formsRoutes from './routes/forms.routes.js';
import reservationsRoutes from './routes/reservations.routes.js';
import resourcesRoutes from './routes/resources.routes.js';
import metaRoutes from './routes/meta.routes.js';
import soaRoutes from './routes/soa.routes.js';
import aiRoutes from './routes/ai.routes.js';
import publicRoutes from './routes/public.routes.js';
import uploadsRoutes from './routes/uploads.routes.js';
import billingSettingsRoutes from './routes/billingSettings.routes.js';
import billingStatementsRoutes from './routes/billingStatements.routes.js';
import billingPaymentsRoutes from './routes/billingPayments.routes.js';
import billingAutomationRoutes from './routes/billingAutomation.routes.js';
import { ensureUploadsDir, UPLOADS_DIR } from './lib/uploads.js';

export function createApp() {
  const app = express();

  app.use(cors({ origin: env.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '2mb' }));

  // Uploaded branding images are public so the sign-in screen can load them.
  ensureUploadsDir();
  app.use('/api/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'hoa-api', time: new Date().toISOString() });
  });

  app.use('/api/public', publicRoutes);
  app.use('/api/uploads', uploadsRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/roles', rolesRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/dashboard-config', dashboardConfigRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/payments', paymentsRoutes);
  app.use('/api/billing', billingSettingsRoutes);
  app.use('/api/billing', billingStatementsRoutes);
  app.use('/api/billing', billingPaymentsRoutes);
  app.use('/api/billing', billingAutomationRoutes);
  app.use('/api/reservations', reservationsRoutes);
  app.use('/api/homeowners', homeownersRoutes);
  app.use('/api/forms', formsRoutes);
  app.use('/api/soa', soaRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/meta', metaRoutes);
  app.use('/api', resourcesRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
