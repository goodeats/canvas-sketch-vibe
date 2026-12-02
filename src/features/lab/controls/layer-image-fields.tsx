import { Plus, Trash2 } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { type ImageFit, pngFileError, removeImage, setImage, setImageFit } from '../lab-draft';
import { Field, SelectField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';

export function LayerImageFields({
  prefix,
  layer,
  index,
  issues,
  edit
}: LayerGroupProps & { index: number }) {
  const image = layer.designs.image;
  const imageUri = typeof image?.source?.uri === 'string' ? image.source.uri : null;
  const [imageError, setImageError] = useState<string | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);

  function pickImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const rejection = pngFileError(file);
    if (rejection) {
      setImageError(rejection);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setImageError('Could not read that PNG.');
        return;
      }
      const comma = reader.result.indexOf(',');
      if (comma < 0) {
        setImageError('Could not read that PNG.');
        return;
      }
      setImageError(null);
      const uri = `data:image/png;base64,${reader.result.slice(comma + 1)}`;
      edit((next) => setImage(next, uri, image?.fit ?? 'cover'));
    };
    reader.onerror = () => setImageError('Could not read that PNG.');
    reader.readAsDataURL(file);
  }

  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-lg border p-3" aria-label="Image">
      <h4 className="font-medium text-sm">Image</h4>
      <Field label="PNG" path={`${prefix}.designs.image`} issues={issues} includeChildren>
        {(id) => (
          <div className="flex min-w-0 flex-col gap-2">
            <input
              id={id}
              ref={imageInput}
              type="file"
              accept="image/png"
              className="sr-only"
              onChange={pickImage}
            />
            <div className="flex min-w-0 gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 flex-1"
                onClick={() => imageInput.current?.click()}
              >
                <Plus />
                {imageUri ? 'Replace PNG' : 'Attach PNG'}
              </Button>
              {imageUri ? (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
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
                className="size-16 rounded-lg border border-input object-cover"
              />
            ) : null}
          </div>
        )}
      </Field>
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
    </section>
  );
}
