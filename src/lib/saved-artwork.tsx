import { Link } from 'react-router';
import { toast } from 'sonner';

export function toastSavedArtwork(type: string, collection: string, to: string) {
  const id = toast.success(`${type} saved`, {
    duration: 8000,
    position: 'top-center',
    action: (
      <Link
        className="ml-auto inline-flex min-h-11 items-center underline underline-offset-4"
        to={to}
        onClick={() => toast.dismiss(id)}
      >
        View in {collection}
      </Link>
    )
  });
}
