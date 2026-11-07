import { SketchWorkspace } from '@features/sketches/components/sketch-workspace';
import { useParams } from 'react-router-dom';

export function SketchDetailRoute() {
  const { sketchId } = useParams();

  return <SketchWorkspace mode="edit" sketchId={sketchId} />;
}

export default SketchDetailRoute;
