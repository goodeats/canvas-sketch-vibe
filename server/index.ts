import './instrument.js';
import { config as loadEnv } from 'dotenv';
import { createApp } from './app.js';

loadEnv();

const port = Number(process.env.PORT ?? 3001);
const app = createApp();

const server = app.listen(port, () => {
  console.log(`Sketch API listening on http://localhost:${port}`);
});

let shuttingDown = false;
const shutdown = () => {
  if (shuttingDown) return;
  shuttingDown = true;
  void app.closeMcp().finally(() => {
    app.closeStore();
    server.close(() => process.exit(0));
  });
};

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
