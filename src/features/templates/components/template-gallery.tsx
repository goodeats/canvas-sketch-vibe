import { isExampleTemplate, type TemplateRecord } from '@shared/templates';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { TemplateThumbnail } from './template-thumbnail';

function GallerySection({
  title,
  templates,
  empty
}: {
  title: string;
  templates: TemplateRecord[];
  empty?: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-medium">{title}</h2>
      {templates.length === 0 ? (
        empty
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-4 gap-y-5">
          {templates.map((template) => (
            <li key={template.id} className="min-w-0">
              <Link
                to={`/templates/${template.id}`}
                className="group grid gap-2 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <TemplateThumbnail
                  document={template.document}
                  className="aspect-square w-full rounded-lg group-hover:border-hairline-strong"
                />
                <span className="truncate text-sm font-medium">{template.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function TemplateGallery({ templates }: { templates: TemplateRecord[] }) {
  return (
    <div className="min-h-0 flex-1 space-y-8 overflow-y-auto p-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <GallerySection
        title="Mine"
        templates={templates.filter((template) => !isExampleTemplate(template))}
        empty={
          <p className="max-w-prose text-sm leading-6 text-muted-foreground">
            A template is a shape you can reuse in sketches. Create one, duplicate a starter, or save one from
            a sketch.
          </p>
        }
      />
      <GallerySection title="Starters" templates={templates.filter(isExampleTemplate)} />
    </div>
  );
}
