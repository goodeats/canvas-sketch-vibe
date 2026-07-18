import { sketchService } from './services/sketch-service.js';

export const {
  createSketch,
  deleteSketch,
  duplicateSketch,
  getSketch,
  listSketches,
  renameSketch,
  updateSketch
} = sketchService;
