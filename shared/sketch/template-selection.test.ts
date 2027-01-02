import { describe, expect, it } from 'vitest';
import { getTemplateExampleById, TRIANGLE_TEMPLATE_EXAMPLES } from '../templates/index.js';
import {
  DEFAULT_TEMPLATE_EXAMPLE_ID,
  isTemplateExampleId,
  resolveTemplateDocumentForSketch,
  resolveTemplateExampleId
} from './template-selection.js';

describe('template-selection', () => {
  describe('isTemplateExampleId', () => {
    it('should return true for every valid template example ID', () => {
      for (const example of TRIANGLE_TEMPLATE_EXAMPLES) {
        expect(isTemplateExampleId(example.id)).toBe(true);
      }
    });

    it('should return false for invalid IDs (case-sensitive)', () => {
      expect(isTemplateExampleId('Hexagon')).toBe(false);
    });

    it('should return false for invalid IDs', () => {
      expect(isTemplateExampleId('nope')).toBe(false);
      expect(isTemplateExampleId('')).toBe(false);
    });
  });

  describe('resolveTemplateExampleId', () => {
    it('should return the valid ID when provided', () => {
      expect(resolveTemplateExampleId('hexagon')).toBe('hexagon');
    });

    it('should return the default ID for invalid IDs and undefined', () => {
      expect(resolveTemplateExampleId(undefined)).toBe(DEFAULT_TEMPLATE_EXAMPLE_ID);
      expect(resolveTemplateExampleId('nope')).toBe(DEFAULT_TEMPLATE_EXAMPLE_ID);
      expect(resolveTemplateExampleId('')).toBe(DEFAULT_TEMPLATE_EXAMPLE_ID);
      expect(resolveTemplateExampleId('Hexagon')).toBe(DEFAULT_TEMPLATE_EXAMPLE_ID);
    });
  });

  describe('resolveTemplateDocumentForSketch', () => {
    it('should scale the first layer to the specified triangle size', () => {
      const result = resolveTemplateDocumentForSketch('hexagon', 120);
      expect(result.layers[0].size).toBeCloseTo(120);

      const result2 = resolveTemplateDocumentForSketch('equilateral', 37);
      expect(result2.layers[0].size).toBeCloseTo(37);
    });

    it('should fallback to the default template when an invalid ID is provided', () => {
      const result1 = resolveTemplateDocumentForSketch('nope', 50);
      const result2 = resolveTemplateDocumentForSketch('equilateral', 50);

      expect(result1).toEqual(result2);
    });

    it('should handle the triangle-on-square template correctly', () => {
      const result = resolveTemplateDocumentForSketch('triangle-on-square', 80);

      // Should have 2 layers
      expect(result.layers.length).toBe(2);

      // First layer should be larger than second layer
      expect(result.layers[1].size).toBeLessThan(result.layers[0].size);

      // The first layer should be scaled to 80
      expect(result.layers[0].size).toBeCloseTo(80);
    });

    it("draws the sketch's own shape instead of the named starter", () => {
      const own = structuredClone(getTemplateExampleById('five-point-star')!.document);
      const result = resolveTemplateDocumentForSketch('hexagon', 50, own);

      expect(result.layers[0].steps).toEqual(own.layers[0].steps);
      expect(result.layers[0].size).toBeCloseTo(50);
    });

    it('scales every size variant, so editing one later does not jump to the old size', () => {
      const own = structuredClone(getTemplateExampleById('hexagon')!.document);
      const original = own.layers[0].size;
      own.layers[0].fieldRows = {
        size: [
          { id: 'a', value: original, visible: true },
          { id: 'b', value: original * 2, visible: false }
        ]
      };

      const [layer] = resolveTemplateDocumentForSketch('hexagon', 50, own).layers;
      expect(layer.fieldRows?.size?.map((entry) => Math.round(entry.value))).toEqual([50, 100]);
      expect(own.layers[0].fieldRows.size?.[0].value).toBe(original);
    });

    it('should return fresh objects when called multiple times with same arguments', () => {
      const result1 = resolveTemplateDocumentForSketch('hexagon', 100);
      const result2 = resolveTemplateDocumentForSketch('hexagon', 100);

      // Should be equal
      expect(result1).toEqual(result2);

      // But not the same object reference
      expect(result1).not.toBe(result2);

      // Mutating first should not affect second
      result1.layers[0].size = 999;
      expect(result2.layers[0].size).toBeCloseTo(100);
    });
  });
});
