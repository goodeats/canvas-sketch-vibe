import { convertingPhotoMessage, PHOTO_FILE_ACCEPT } from '@shared/photo';
import { Plus, Trash2 } from 'lucide-react';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { type ImageFit, removeImage, setImage, setImageFit } from '../lab-draft';
import { readLabPng } from '../lab-png';
import { BackgroundCutout } from './background-cutout';
import { Field, SelectField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';

export function LayerImageFields({
  prefix,
  layer,
  index,
  issues,
  edit,
  registerImagePicker
}: LayerGroupProps & { index: number }) {
  const image = layer.designs.image;
  const imageUri = typeof image?.source?.uri === 'string' ? image.source.uri : null;
  const [imageError, setImageError] = useState<string | null>(null);
  const [converting, setConverting] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    registerImagePicker?.(() => imageInput.current?.click());
    return () => registerImagePicker?.(null);
  }, [registerImagePicker]);

  function pickImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImageError(null);
    setConverting(true);
    void readLabPng(file)
      .then((uri) => {
        edit((next) => setImage(next, uri, image?.fit ?? 'cover'));
      })
      .catch((error: Error) => setImageError(error.message))
      .finally(() => setConverting(false));
  }

  return (
    <>
      <Field label="Image" path={`${prefix}.designs.image`} issues={issues} includeChildren>
        {(id) => (
          <div className="flex min-w-0 flex-col gap-2">
            <input
              id={id}
              ref={imageInput}
              type="file"
              accept={PHOTO_FILE_ACCEPT}
              className="sr-only"
              onChange={pickImage}
            />
            <div className="flex min-w-0 gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 flex-1"
                disabled={converting}
                onClick={() => imageInput.current?.click()}
              >
                <Plus />
                {imageUri ? 'Replace photo' : 'Attach photo'}
              </Button>
              {imageUri ? (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={converting}
                  onClick={() => {
                    setImageError(null);
                    edit(removeImage);
                  }}
                >
                  <Trash2 />
                  Remove
                </Button>
              ) : null}
            </div>
            {imageUri ? (
              <img
                src={imageUri}
                alt={`Layer ${index + 1} attachment thumbnail`}
                className="size-16 rounded-lg border border-input bg-muted object-contain"
                style={{
                  backgroundImage: 'repeating-conic-gradient(var(--border) 0 25%, transparent 0 50%)',
                  backgroundSize: '12px 12px'
                }}
              />
            ) : null}
            {imageUri?.startsWith('data:image/png;base64,') && !converting ? (
              <BackgroundCutout
                key={imageUri}
                uri={imageUri}
                apply={(uri) => edit((next) => setImage(next, uri, image?.fit ?? 'cover'))}
              />
            ) : null}
          </div>
        )}
      </Field>
      {converting ? (
        <p role="status" className="text-muted-foreground text-sm">
          {convertingPhotoMessage()}
        </p>
      ) : null}
      {imageError ? (
        <p role="alert" className="text-destructive text-sm">
          {imageError}
        </p>
      ) : null}
      {image ? (
        <SelectField
          label="Image fit"
          path={`${prefix}.designs.image.fit`}
          value={image.fit ?? 'cover'}
          issues={issues}
          options={[
            { value: 'cover', label: 'cover' },
            { value: 'contain', label: 'contain' },
            { value: 'fill', label: 'fill' }
          ]}
          onChange={(value) => edit((next) => setImageFit(next, value as ImageFit))}
        />
      ) : null}
    </>
  );
}
