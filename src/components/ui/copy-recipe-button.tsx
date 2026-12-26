import { Check, Copy } from 'lucide-react';
import { Button } from './button';

export function CopyRecipeButton({
  copied,
  onCopy,
  className,
  disabled
}: {
  copied: boolean;
  onCopy: () => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <Button type="button" variant="outline" className={className} disabled={disabled} onClick={onCopy}>
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      <span>{copied ? 'Copied' : 'Copy'}</span>
    </Button>
  );
}
