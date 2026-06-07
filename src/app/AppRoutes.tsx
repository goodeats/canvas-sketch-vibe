import { Navigate, Route, Routes } from 'react-router-dom';
import { SketchWorkspacePage } from '@/pages/SketchWorkspacePage';
import { ImageGenerationPage } from '@/pages/ImageGenerationPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<SketchWorkspacePage />} />
      <Route path="/new" element={<SketchWorkspacePage />} />
      <Route path="/sketches/:sketchId" element={<SketchWorkspacePage />} />
      <Route path="/generate" element={<ImageGenerationPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
