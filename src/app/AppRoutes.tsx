import { Navigate, Route, Routes } from 'react-router-dom';
import { SketchWorkspacePage } from '@/pages/SketchWorkspacePage';
import { PromptWorkspacePage } from '@/pages/PromptWorkspacePage';
import { TemplateWorkspacePage } from '@/pages/TemplateWorkspacePage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<SketchWorkspacePage />} />
      <Route path="/new" element={<SketchWorkspacePage />} />
      <Route path="/sketches/:sketchId" element={<SketchWorkspacePage />} />
      <Route path="/prompts" element={<PromptWorkspacePage />} />
      <Route path="/prompts/:promptId" element={<PromptWorkspacePage />} />
      <Route path="/templates" element={<TemplateWorkspacePage />} />
      <Route path="/templates/:templateId" element={<TemplateWorkspacePage />} />
      <Route path="/generate" element={<Navigate to="/prompts" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
