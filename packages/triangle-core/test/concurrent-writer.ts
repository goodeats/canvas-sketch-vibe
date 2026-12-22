import { parentPort, workerData } from 'node:worker_threads';
import Database from 'better-sqlite3';

const db = new Database(workerData);
db.exec('CREATE TABLE ticks (roll_count INTEGER)');
db.exec('BEGIN IMMEDIATE');
parentPort?.postMessage('locked');
setTimeout(() => {
  db.exec('COMMIT');
  setInterval(() => db.exec('INSERT INTO ticks SELECT count(*) FROM rolls'), 5);
}, 1000);
