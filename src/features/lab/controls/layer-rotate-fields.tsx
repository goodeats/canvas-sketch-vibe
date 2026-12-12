import { messagesFor, NumberField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';

export function LayerRotateFields({ prefix, layer, issues, edit }: LayerGroupProps) {
  return (
    <>
      <NumberField
        label="Layer rotate (°)"
        path={`${prefix}.transform.rotate`}
        value={typeof layer.transform?.rotate === 'number' ? layer.transform.rotate : 0}
        issues={issues}
        onChange={(value) =>
          edit((next) => {
            if (value === 0) delete next.transform;
            else next.transform = { rotate: value };
          })
        }
      />
      {messagesFor(issues, `${prefix}.designs.rotate`).map((message) => (
        <p key={message} role="alert" className="text-destructive text-sm">
          {message}
        </p>
      ))}
    </>
  );
}
