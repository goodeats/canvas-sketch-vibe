import { RollsShell } from '@features/rolls/components/rolls-shell';
import { Badge } from '@/components/ui/badge';

export function DashboardView({ staging }: { staging: boolean }) {
  return (
    <RollsShell
      section="studio"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Studio</h2>
          <p className="text-muted-foreground text-sm">
            This panel will hold Studio controls once the schema and selling pages land.
          </p>
        </section>
      }
    >
      <main className="flex min-w-0 flex-col gap-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Studio</h1>
          <Badge variant="secondary">Coming soon</Badge>
        </div>
        <p className="text-muted-foreground max-w-xl text-sm leading-6">
          Studio is coming soon. It is where you will manage the selling side of your art. There is nothing to
          set up yet — your rolls, stars, and exports keep working exactly as they do today.
        </p>
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="text-sm font-medium">Nothing here yet</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            This is a placeholder so Studio has a home in the app. Follow-up tickets will add the real pages.
          </p>
        </div>
      </main>
    </RollsShell>
  );
}
