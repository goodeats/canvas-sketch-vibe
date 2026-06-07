import { describe, expect, it } from 'vitest';
import { buildPretzelTriangleDrawSteps, buildTriangleDrawSteps } from './steps.js';

describe('buildPretzelTriangleDrawSteps', () => {
  it('uses semicircle arcs on sloped sides instead of full loops', () => {
    const steps = buildPretzelTriangleDrawSteps();
    const plain = buildTriangleDrawSteps(3);

    expect(steps.length).toBeGreaterThan(plain.length);
    expect(steps.length).toBeLessThan(60);

    const rotateSteps = steps.filter((step) => step.type === 'rotate');
    const totalRotation = rotateSteps.reduce(
      (sum: number, step) => sum + Math.abs(step.angleRad ?? 0),
      0
    );

    // Two semicircles (π each) plus three triangle sides (π total) and corner turns.
    expect(totalRotation).toBeGreaterThan(Math.PI * 2);
    expect(totalRotation).toBeLessThan(Math.PI * 6);
    expect(steps.some((step) => step.type === 'closePath')).toBe(true);
    expect(steps.filter((step) => step.id.startsWith('pz-right-arc')).length).toBeGreaterThan(0);
    expect(steps.filter((step) => step.id.startsWith('pz-left-arc')).length).toBeGreaterThan(0);
  });
});
