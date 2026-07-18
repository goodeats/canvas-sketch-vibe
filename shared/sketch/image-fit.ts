import type { ImageFit } from './types.js';

export interface ImageDrawRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ResolveImageDrawRectInput {
  boxWidth: number;
  boxHeight: number;
  imageWidth: number;
  imageHeight: number;
  fit: ImageFit;
}

function imageFitFill(boxWidth: number, boxHeight: number): ImageDrawRect {
  return { x: 0, y: 0, width: boxWidth, height: boxHeight };
}

function imageFitContain(
  boxWidth: number,
  boxHeight: number,
  imageWidth: number,
  imageHeight: number
): ImageDrawRect {
  const imageRatio = imageWidth / imageHeight;
  const boxRatio = boxWidth / boxHeight;

  let width = boxWidth;
  let height = boxHeight;

  if (imageRatio > boxRatio) {
    height = boxWidth / imageRatio;
  } else {
    width = boxHeight * imageRatio;
  }

  return {
    x: (boxWidth - width) / 2,
    y: (boxHeight - height) / 2,
    width,
    height
  };
}

function imageFitCover(
  boxWidth: number,
  boxHeight: number,
  imageWidth: number,
  imageHeight: number
): ImageDrawRect {
  const imageRatio = imageWidth / imageHeight;
  const boxRatio = boxWidth / boxHeight;

  let width = boxWidth;
  let height = boxHeight;

  if (imageRatio < boxRatio) {
    height = boxWidth / imageRatio;
  } else {
    width = boxHeight * imageRatio;
  }

  return {
    x: (boxWidth - width) / 2,
    y: (boxHeight - height) / 2,
    width,
    height
  };
}

function imageFitNone(
  boxWidth: number,
  boxHeight: number,
  imageWidth: number,
  imageHeight: number
): ImageDrawRect {
  return {
    x: (boxWidth - imageWidth) / 2,
    y: (boxHeight - imageHeight) / 2,
    width: imageWidth,
    height: imageHeight
  };
}

function imageFitScaleDown(
  boxWidth: number,
  boxHeight: number,
  imageWidth: number,
  imageHeight: number
): ImageDrawRect {
  if (imageWidth <= boxWidth && imageHeight <= boxHeight) {
    return imageFitNone(boxWidth, boxHeight, imageWidth, imageHeight);
  }

  return imageFitContain(boxWidth, boxHeight, imageWidth, imageHeight);
}

/** Compute drawImage destination rect for a source image inside a box (CSS object-fit semantics). */
export function resolveImageDrawRect(input: ResolveImageDrawRectInput): ImageDrawRect {
  const { boxWidth, boxHeight, imageWidth, imageHeight, fit } = input;

  switch (fit) {
    case 'fill':
      return imageFitFill(boxWidth, boxHeight);
    case 'contain':
      return imageFitContain(boxWidth, boxHeight, imageWidth, imageHeight);
    case 'cover':
      return imageFitCover(boxWidth, boxHeight, imageWidth, imageHeight);
    case 'none':
      return imageFitNone(boxWidth, boxHeight, imageWidth, imageHeight);
    case 'scale-down':
      return imageFitScaleDown(boxWidth, boxHeight, imageWidth, imageHeight);
    default:
      return imageFitNone(boxWidth, boxHeight, imageWidth, imageHeight);
  }
}
