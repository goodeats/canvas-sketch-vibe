import { config as loadEnv } from 'dotenv';
import { createApp } from './app.js';

loadEnv();

const port = Number(process.env.PORT ?? 3001);
const app = createApp();

app.listen(port, () => {
  console.log(`Sketch API listening on http://localhost:${port}`);
});
