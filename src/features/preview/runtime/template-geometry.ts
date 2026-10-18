import type { TemplateDocument, TemplateLayer } from '@shared/templates';
import {
  getVisibleTemplateLayers,
  normalizeTemplateDocument,
  templateLayerDrawParams
} from '@shared/templates/layers';
import { traceTemplatePathPoints } from '@shared/templates/trace-path';
import * as THREE from 'three';

function createLayerGeometry(layer: TemplateLayer): THREE.BufferGeometry {
  const points = traceTemplatePathPoints(templateLayerDrawParams(layer));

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

export function createTemplateGeometry(document: TemplateDocument): THREE.BufferGeometry {
  const normalized = normalizeTemplateDocument(document);
  const geoms = getVisibleTemplateLayers(normalized)
    .map((layer) => createLayerGeometry(layer))
    .filter((geometry) => (geometry.getAttribute('position')?.count ?? 0) > 0);

  if (geoms.length === 0) {
    return new THREE.BufferGeometry();
  }

  if (geoms.length === 1) {
    return geoms[0]!;
  }

  let vertexOffset = 0;
  const positions: number[] = [];
  const indices: number[] = [];

  for (const geometry of geoms) {
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();

    if (!position) {
      continue;
    }

    for (let i = 0; i < position.count; i++) {
      positions.push(position.getX(i), position.getY(i), position.getZ(i));
    }

    if (index) {
      for (let i = 0; i < index.count; i++) {
        indices.push(index.getX(i) + vertexOffset);
      }
    }

    vertexOffset += position.count;
    geometry.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));

  if (indices.length > 0) {
    merged.setIndex(indices);
  }

  return merged;
}
