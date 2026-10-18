import type { SketchDraft } from '@shared/sketch';
import { buildSketchDraft } from '@shared/sketch';
import type { Decorator } from '@storybook/react';
import type { ReactNode } from 'react';
import { FormProvider, useForm } from 'react-hook-form';

function EditorFormProvider({ children }: { children: ReactNode }) {
  const form = useForm<SketchDraft>({
    defaultValues: buildSketchDraft(undefined, { sketchCount: 3 })
  });

  return <FormProvider {...form}>{children}</FormProvider>;
}

/** Wraps editor chrome with react-hook-form for metadata popover stories. */
export const editorFormDecorator: Decorator = (Story) => (
  <div className="dark w-[420px] rounded-xl bg-background p-3 text-foreground shadow-lg">
    <EditorFormProvider>
      <Story />
    </EditorFormProvider>
  </div>
);
