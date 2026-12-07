import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { backfillHomeownerProperties } from './lib/homeownerAssignments.js';
import { startBillingScheduler } from './lib/billingScheduler.js';

backfillHomeownerProperties()
  .then((count) => {
    if (count > 0) console.log(`Backfilled ${count} homeowner property assignment(s)`);
  })
  .catch((error) => console.error('Homeowner property backfill failed:', error));

const app = createApp();

// Start the automatic billing scheduler (monthly dues generation, reminders, overdue updates)
startBillingScheduler();
console.log('[Billing Scheduler] Automatic monthly billing scheduler started');

const server = app.listen(env.port, () => {
  console.log(`HOA API listening on http://localhost:${env.port}`);
});

async function shutdown(signal: string) {
  console.log(`\n${signal} received, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
