import { buildSketchDraft, defaultTone, type SketchDraft } from '@shared/sketch';
import type { Meta, StoryObj } from '@storybook/react';
import { useMemo } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { LayerTonePanel } from './layer-tone-panel';

function makeDraft(tone: boolean): SketchDraft {
  const draft = buildSketchDraft('imageTriangleMosaic');
  const layer = draft.layers[0];
  if (!layer) throw new Error('Expected a layer');
  layer.sourceImages = [
    {
      id: 'story-image',
      path: 'story/poster.png',
      width: 2,
      height: 2,
      visible: true,
      opacity: 1
    }
  ];
  layer.imageFit = 'fill';
  if (tone) {
    layer.tone = defaultTone();
  }
  return draft;
}

function ToneStory({
  engineVersion,
  toneReady,
  tone
}: {
  engineVersion: string;
  toneReady: boolean;
  tone: boolean;
}) {
  const defaultValues = useMemo(() => makeDraft(tone), [tone]);
  const form = useForm<SketchDraft>({ defaultValues });

  return (
    <FormProvider {...form}>
      <div className="w-[320px]">
        <LayerTonePanel engineVersion={engineVersion} toneReady={toneReady} />
      </div>
    </FormProvider>
  );
}

const meta = {
  title: 'Editor/Layer Tone',
  component: ToneStory,
  parameters: { a11y: { test: 'error' }, layout: 'centered' }
} satisfies Meta<typeof ToneStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Engine 2.3.0 with an image layer: every tone control is live. */
export const ToneEnabled: Story = {
  args: { engineVersion: '2.3.0', toneReady: true, tone: true },
  globals: { theme: 'light' }
};

/** Older pin with an image: tone stays visible but greyed out with the upgrade note. */
export const ToneNeedsUpgrade: Story = {
  args: { engineVersion: '2.2.0', toneReady: false, tone: true },
  globals: { theme: 'light' }
};
