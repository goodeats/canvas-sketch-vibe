import {
  ENGINE_RELEASE_CATALOG,
  ENGINE_RELEASES,
  engineReleaseAnchor
} from '@canvas-sketch-vibe/triangle-core/engine-info';
import type { LabIssue } from '@shared/rolls/lab';
import { useMemo } from 'react';
import { Link } from 'react-router';
import type { RecipeDraft } from '../lab-draft';
import { labEngineConflicts } from '../lab-engine-compatibility';
import { SelectField } from './field-helpers';

const formatDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

export function LabEnginePicker({
  engineVersion,
  recipe,
  issues,
  onEngine
}: {
  engineVersion: string;
  recipe: RecipeDraft;
  issues: LabIssue[];
  onEngine: (version: string) => void;
}) {
  const conflicts = useMemo(() => labEngineConflicts(recipe), [recipe]);
  const selected = ENGINE_RELEASES.find((release) => release.version === engineVersion);
  const options = ENGINE_RELEASES.map(({ version, title, date }) => {
    const latest = version === ENGINE_RELEASE_CATALOG.latest ? ' (latest)' : '';
    const conflict = conflicts.has(version) ? ' · Incompatible' : '';
    return {
      value: version,
      label: `${version} · ${title} · ${formatDate.format(new Date(date))}${latest}${conflict}`
    };
  });
  const unlisted = selected ? [] : [{ value: engineVersion, label: `${engineVersion} · Unavailable` }];
  const conflict = conflicts.get(engineVersion);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <SelectField
        label="Engine"
        path="engineVersion"
        description="Sets the rendering version for this preview and saved roll."
        value={engineVersion}
        issues={issues}
        options={[...unlisted, ...options]}
        onChange={onEngine}
      />
      {selected ? (
        <div className="flex flex-col gap-1 text-sm" aria-live="polite">
          <p className="text-muted-foreground">{selected.summary}</p>
          <Link
            className="w-fit text-foreground underline underline-offset-4"
            to={`/docs/releases#${engineReleaseAnchor(selected.version)}`}
          >
            Read release notes for {selected.version}
          </Link>
        </div>
      ) : null}
      {conflict ? (
        <p role="status" className="text-destructive text-sm">
          {conflict}
        </p>
      ) : null}
    </div>
  );
}
