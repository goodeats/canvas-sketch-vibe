import path from 'node:path';
import express, { type RequestHandler } from 'express';

/** Production client files. `/sw.js` must revalidate; hashed `/assets` stay immutable. */
export function clientAssets(clientDir: string): RequestHandler {
  const router = express.Router();
  router.use('/assets', express.static(path.join(clientDir, 'assets'), { immutable: true, maxAge: '1y' }));
  router.use(
    express.static(clientDir, {
      maxAge: '1h',
      index: false,
      setHeaders(response, filePath) {
        if (path.basename(filePath) === 'sw.js') {
          response.setHeader('Cache-Control', 'no-cache');
        }
      }
    })
  );
  return router;
}
