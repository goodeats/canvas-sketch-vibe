import { useParams } from 'react-router-dom';
import { SketchWorkspace } from '@features/sketches/components/sketch-workspace';

export function SketchDetailRoute() {
  const { sketchId } = useParams();

  return <SketchWorkspace mode="edit" sketchId={sketchId} />;
}
