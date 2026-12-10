import mongoose from 'mongoose';
import env from './env.js';
import {
  Email,
  EmailSummary,
  ReplyDraft,
  AutomationLog,
  ConnectedAccount,
  EmailDecision,
  AgentAction,
  AgentMemory,
} from '../models/index.js';

const MODELS = [
  Email,
  EmailSummary,
  ReplyDraft,
  AutomationLog,
  ConnectedAccount,
  EmailDecision,
  AgentAction,
  AgentMemory,
];

/**
 * Explicitly ensure all InboxPilot collections and schema indexes exist.
 * Safe to run repeatedly on an already-initialized database.
 */
export async function initializeDatabase() {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Cannot initialize database before MongoDB connection is established');
  }

  const existing = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingNames = new Set(existing.map((col) => col.name));

  for (const model of MODELS) {
    const collectionName = model.collection.collectionName;
    if (!existingNames.has(collectionName)) {
      try {
        await db.createCollection(collectionName);
        existingNames.add(collectionName);
      } catch (error) {
        // Ignore NamespaceExists (code 48) if created concurrently
        if (error?.code !== 48) {
          throw error;
        }
      }
    }
    await model.createIndexes();
  }

  const initializedCollections = MODELS.map((m) => m.collection.collectionName);
  console.log(`Database "${db.databaseName}" initialized with collections: ${initializedCollections.join(', ')}`);
  return {
    databaseName: db.databaseName,
    collections: initializedCollections,
  };
}

/**
 * Connect to MongoDB using the configured MONGODB_URI and initialize collections.
 */
export async function connectDB() {
  if (!env.mongodbUri?.trim()) {
    throw new Error('MONGODB_URI is not configured in backend/.env');
  }

  const conn = await mongoose.connect(env.mongodbUri);
  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  await initializeDatabase();
  return conn;
}

/**
 * Return whether Mongoose currently has an active connection.
 */
export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}
