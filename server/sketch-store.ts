import { sketchService } from './services/sketchService.js';

export const {
  createSketch,
  deleteSketch,
  duplicateSketch,
  getSketch,
  listSketches,
  renameSketch,
  updateSketch
} = sketchService;
