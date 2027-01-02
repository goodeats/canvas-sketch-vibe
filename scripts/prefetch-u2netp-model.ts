/**
 * Docker/build helper: download U²-NetP into models/u2netp.onnx with checksum.
 * Local first-use download uses the same helper via ensureU2netpModel.
 */
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureU2netpModel, U2NETP_MODEL_SHA256 } from '../server/services/u2netp-model.js';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const path = join(root, 'models', 'u2netp.onnx');

const resolved = await ensureU2netpModel({ path });
console.log(`prefetch-u2netp-model: ready at ${resolved} (sha256 ${U2NETP_MODEL_SHA256})`);
