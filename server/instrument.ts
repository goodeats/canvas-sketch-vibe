import { config as loadEnv } from 'dotenv';
import { initSentry } from './sentry.js';

loadEnv();
initSentry();
