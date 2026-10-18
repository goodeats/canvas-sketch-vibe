import { formatSketchImageBytes, type LayerSourceImage, layerSourceImageDisplayName } from '@shared/sketch';

function formatUploadedAt(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }

  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

export function LayerSourceImageMetadataDetails({ entry }: { entry: LayerSourceImage }) {
  const displayName = layerSourceImageDisplayName(entry);
  const uploadedAt = formatUploadedAt(entry.uploadedAt);
  const sizeLine =
    entry.compressed && entry.originalBytes && entry.sizeBytes
      ? `${formatSketchImageBytes(entry.originalBytes)} → ${formatSketchImageBytes(entry.sizeBytes)} (compressed)`
      : entry.sizeBytes
        ? formatSketchImageBytes(entry.sizeBytes)
        : undefined;

  return (
    <div className="space-y-2 text-[11px] text-muted-foreground">
      <div>
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground/80">Original file</p>
        <p className="truncate text-foreground" title={displayName}>
          {displayName}
        </p>
      </div>
      <div>
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground/80">Stored path</p>
        <p className="truncate font-mono" title={entry.path}>
          {entry.path}
        </p>
      </div>
      {sizeLine ? (
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground/80">Size</p>
          <p className="tabular-nums">{sizeLine}</p>
        </div>
      ) : null}
      {entry.mimeType ? (
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground/80">Type</p>
          <p>{entry.mimeType}</p>
        </div>
      ) : null}
      {uploadedAt ? (
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground/80">Uploaded</p>
          <p>{uploadedAt}</p>
        </div>
      ) : null}
    </div>
  );
}
