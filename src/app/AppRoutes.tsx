import { Navigate, Route, Routes } from 'react-router-dom';
import { SketchWorkspacePage } from '@/pages/SketchWorkspacePage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<SketchWorkspacePage />} />
      <Route path="/new" element={<SketchWorkspacePage />} />
      <Route path="/sketches/:sketchId" element={<SketchWorkspacePage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
