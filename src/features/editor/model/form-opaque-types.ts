import type { TemplateDocument } from '@shared/templates';

// The sketch form sets a template snapshot whole. Without this, react-hook-form builds a field path
// for every draw step on every layer and design row, and the path union grows too large to compile.
declare module 'react-hook-form' {
  interface OpaqueTypes {
    templateDocument: TemplateDocument;
  }
}
