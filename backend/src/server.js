import app from './app.js';
import { connectDB } from './config/db.js';
import env from './config/env.js';

async function startServer() {
  try {
    await connectDB();
    app.listen(env.port, () => {
      console.log(`InboxPilot backend listening on http://localhost:${env.port} (${env.nodeEnv})`);
    });
  } catch (error) {
    console.error('Failed to start InboxPilot backend:', error.message);
    process.exit(1);
  }
}

startServer();
