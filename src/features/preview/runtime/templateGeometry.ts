import * as THREE from 'three';
import type { TemplateDocument } from '@shared/templates';
import { traceTemplatePathPoints } from '@shared/templates/tracePath';

export function createTemplateGeometry(document: TemplateDocument): THREE.BufferGeometry {
  const points = traceTemplatePathPoints(document);

  if (points.length < 3) {
    return new THREE.BufferGeometry();
  }

  const shape = new THREE.Shape();
  shape.moveTo(points[0].x, points[0].y);

  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i].x, points[i].y);
  }

  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}
