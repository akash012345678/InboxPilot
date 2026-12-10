import mongoose from 'mongoose';
import env from '../config/env.js';
import { connectDB } from '../config/db.js';
import { closeRedisConnections } from '../queues/connection.js';
import { createEmailSyncWorker } from './emailSync.worker.js';
import { createEmailProcessingWorker } from './emailProcessing.worker.js';

let shuttingDown = false;

async function startWorkers() {
  await connectDB();

  const syncWorker = createEmailSyncWorker(env.workerConcurrency);
  const processingWorker = createEmailProcessingWorker(env.workerConcurrency);

  console.log(
    `InboxPilot background workers running (concurrency=${env.workerConcurrency}, redis=${env.redisHost}:${env.redisPort})`
  );

  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\nReceived ${signal}. Shutting down workers gracefully...`);

    await Promise.allSettled([syncWorker.close(), processingWorker.close()]);
    await closeRedisConnections();
    await mongoose.disconnect().catch(() => {});

    console.log('InboxPilot background workers stopped cleanly.');
    process.exit(0);
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startWorkers().catch((err) => {
  console.error('Failed to start InboxPilot background workers:', err?.message || err);
  process.exit(1);
});
