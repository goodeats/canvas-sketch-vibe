import { ExternalLinkIcon, InfoIcon } from 'lucide-react';
import type { GenerationCreditsResponse } from '@shared/generation';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from '@/components/ui/tooltip';

function formatUsd(value: number | undefined): string {
  if (value === undefined) {
    return '—';
  }

  return `$${value.toFixed(value >= 1 ? 2 : 4).replace(/\.?0+$/, '')}`;
}

function formatPeriod(start?: string, end?: string): string | null {
  if (!start || !end) {
    return null;
  }

  const formatter = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric'
  });

  return `${formatter.format(new Date(start))} – ${formatter.format(new Date(end))}`;
}

function creditsLabel(credits: GenerationCreditsResponse): string {
  if (credits.status === 'available' && credits.remainingUsd !== undefined) {
    return `${formatUsd(credits.remainingUsd)} left`;
  }

  if (credits.status === 'permission_required') {
    return 'Credits locked';
  }

  if (credits.status === 'not_configured') {
    return 'No HF token';
  }

  return 'Credits unavailable';
}

function usagePercent(credits: GenerationCreditsResponse): number | undefined {
  if (credits.percentUsed !== undefined) {
    return credits.percentUsed;
  }

  return undefined;
}

interface HuggingFaceCreditsIndicatorProps {
  credits: GenerationCreditsResponse | undefined;
  isLoading?: boolean;
}

export function HuggingFaceCreditsIndicator({
  credits,
  isLoading = false
}: HuggingFaceCreditsIndicatorProps) {
  if (isLoading) {
    return (
      <span className="text-xs text-muted-foreground" aria-live="polite">
        Loading credits…
      </span>
    );
  }

  if (!credits) {
    return null;
  }

  const label = creditsLabel(credits);
  const percent = usagePercent(credits);
  const periodLabel = formatPeriod(credits.period?.start, credits.period?.end);
  const isLow =
    credits.status === 'available' &&
    credits.percentUsed !== undefined &&
    credits.percentUsed >= 80;

  const badge = (
    <button
      type="button"
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors hover:bg-muted/70 ${
        isLow
          ? 'border-amber-600/30 text-amber-900 dark:border-amber-400/30 dark:text-amber-100'
          : 'border-border text-muted-foreground'
      }`}
      aria-label={`Hugging Face credits: ${label}`}
    >
      <span
        className={`size-1.5 rounded-full ${
          credits.status === 'available'
            ? isLow
              ? 'bg-amber-500'
              : 'bg-emerald-500'
            : 'bg-muted-foreground/60'
        }`}
      />
      {label}
    </button>
  );

  return (
    <TooltipProvider delayDuration={200}>
      <Popover>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>{badge}</PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {credits.status === 'available'
              ? `${formatUsd(credits.usedUsd)} used of ${formatUsd(credits.monthlyAllowanceUsd)} this period`
              : credits.message ?? 'Open for Hugging Face credit details'}
          </TooltipContent>
        </Tooltip>

        <PopoverContent align="end" className="w-80 space-y-3 p-3">
          <div className="space-y-1">
            <p className="text-sm font-medium">Hugging Face credits</p>
            {credits.account ? (
              <p className="text-xs text-muted-foreground">
                {credits.account.username}
                {credits.account.isPro ? ' · PRO' : ' · Free'}
              </p>
            ) : null}
          </div>

          {credits.status === 'available' ? (
            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-2xl font-semibold tracking-tight">
                  {formatUsd(credits.remainingUsd)}
                </span>
                <span className="text-xs text-muted-foreground">remaining</span>
              </div>

              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full transition-all ${
                    isLow ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, percent ?? 0)}%` }}
                />
              </div>

              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                <dt className="text-muted-foreground">Used</dt>
                <dd className="text-right font-medium">{formatUsd(credits.usedUsd)}</dd>
                <dt className="text-muted-foreground">Included</dt>
                <dd className="text-right font-medium">{formatUsd(credits.monthlyAllowanceUsd)}</dd>
                {periodLabel ? (
                  <>
                    <dt className="text-muted-foreground">Period</dt>
                    <dd className="text-right font-medium">{periodLabel}</dd>
                  </>
                ) : null}
              </dl>

              {credits.account?.isPro ? (
                <p className="flex gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
                  <InfoIcon className="mt-0.5 size-3 shrink-0" />
                  PRO can continue on pay-as-you-go after included credits are used.
                </p>
              ) : (
                <p className="flex gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
                  <InfoIcon className="mt-0.5 size-3 shrink-0" />
                  Free accounts stop at the monthly limit until credits reset.
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {credits.message}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="h-7 text-xs" asChild>
              <a href={credits.links.billing} target="_blank" rel="noreferrer">
                Billing
                <ExternalLinkIcon data-icon="inline-end" className="size-3" />
              </a>
            </Button>
            <Button variant="outline" size="sm" className="h-7 text-xs" asChild>
              <a href={credits.links.inferenceProviders} target="_blank" rel="noreferrer">
                Usage
                <ExternalLinkIcon data-icon="inline-end" className="size-3" />
              </a>
            </Button>
            {credits.status === 'permission_required' ? (
              <Button variant="outline" size="sm" className="h-7 text-xs" asChild>
                <a href={credits.links.tokenSettings} target="_blank" rel="noreferrer">
                  Fix token
                  <ExternalLinkIcon data-icon="inline-end" className="size-3" />
                </a>
              </Button>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
    </TooltipProvider>
  );
}
