import IORedis from 'ioredis';
import env from '../config/env.js';

const activeClients = new Set();

/**
 * Return Redis connection options for BullMQ queues and workers.
 * Never hardcodes credentials; reads exclusively from backend/.env.
 */
export function getRedisConnectionOptions() {
  const options = {
    host: env.redisHost,
    port: env.redisPort,
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy(times) {
      return Math.min(times * 250, 5000);
    },
  };

  if (env.redisPassword?.trim()) {
    options.password = env.redisPassword.trim();
  }

  return options;
}

/**
 * Create a managed IORedis client with resilient error logging.
 */
export function createRedisConnection(label = 'default') {
  const client = new IORedis(getRedisConnectionOptions());
  activeClients.add(client);

  client.on('connect', () => {
    console.log(`Redis [${label}] connecting to ${env.redisHost}:${env.redisPort}`);
  });

  client.on('ready', () => {
    console.log(`Redis [${label}] ready`);
  });

  client.on('error', (err) => {
    console.error(`Redis [${label}] error:`, err?.message || 'Connection error');
  });

  client.on('close', () => {
    activeClients.delete(client);
  });

  return client;
}

/**
 * Check Redis connectivity with PING. Returns { connected, latencyMs, error }.
 */
export async function checkRedisHealth() {
  let client;
  const start = Date.now();
  try {
    client = new IORedis({
      ...getRedisConnectionOptions(),
      lazyConnect: true,
      retryStrategy: () => null,
      connectTimeout: 2500,
    });
    client.on('error', () => {});
    await client.connect();
    const pong = await client.ping();
    return {
      connected: pong === 'PONG',
      latencyMs: Date.now() - start,
      error: null,
    };
  } catch (err) {
    return {
      connected: false,
      latencyMs: null,
      error: err?.message || 'Redis connection failed',
    };
  } finally {
    if (client) {
      client.disconnect();
    }
  }
}

/**
 * Gracefully close all managed Redis connections.
 */
export async function closeRedisConnections() {
  const clients = Array.from(activeClients);
  activeClients.clear();
  await Promise.allSettled(clients.map((client) => client.quit().catch(() => client.disconnect())));
}
