import { parentPort, workerData } from 'node:worker_threads';
import Database from 'better-sqlite3';

const db = new Database(workerData.file);
db.exec('CREATE TABLE ticks (roll_count INTEGER)');
db.exec('BEGIN IMMEDIATE');
parentPort?.postMessage('locked');
setTimeout(() => {
  db.exec('COMMIT');
  setInterval(() => {
    db.exec('INSERT INTO ticks SELECT count(*) FROM rolls');
    Atomics.add(workerData.ticks, 0, 1);
    Atomics.notify(workerData.ticks, 0);
  }, 5);
}, 1000);
