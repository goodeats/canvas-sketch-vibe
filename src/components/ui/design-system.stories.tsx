import type { Meta, StoryObj } from '@storybook/react';
import { Dices } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ControlGroup } from '@/components/ui/control-group';
import { FieldRow } from '@/components/ui/field-row';
import { Input } from '@/components/ui/input';
import { SectionHeader } from '@/components/ui/section-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

function DensityBoard() {
  return (
    <div className="flex max-w-xl flex-col gap-6 bg-surface p-6 text-foreground">
      <SectionHeader
        eyebrow="Design system"
        title="Density"
        description="Comfortable controls for pages. Compact controls for an inspector."
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="comfortable">Save roll</Button>
        <Button size="comfortable" variant="outline">
          Re-roll
        </Button>
        <Button size="compact" variant="outline">
          Compact
        </Button>
        <Button size="icon" variant="ghost" aria-label="New seed">
          <Dices />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge>Primary</Badge>
        <Badge variant="muted">Muted</Badge>
        <Badge variant="outline" size="comfortable">
          Outline
        </Badge>
      </div>
      <FieldRow label="Name" htmlFor="density-name" description="Labels stay on the label color.">
        <Input id="density-name" density="comfortable" defaultValue="field-notes" />
      </FieldRow>
      <ControlGroup>
        <Input aria-label="Seed" defaultValue="beta-seed" className="font-mono" />
        <Button type="button" variant="outline" className="size-11" aria-label="New seed">
          <Dices />
        </Button>
      </ControlGroup>
      <Tabs defaultValue="layers">
        <TabsList density="comfortable">
          <TabsTrigger value="layers">Layers</TabsTrigger>
          <TabsTrigger value="design">Design</TabsTrigger>
        </TabsList>
        <TabsContent value="layers">Layer fields stay in the inspector.</TabsContent>
        <TabsContent value="design">Design fields stay in the inspector.</TabsContent>
      </Tabs>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Raised</CardTitle>
            <CardDescription>One hairline, no second ring.</CardDescription>
          </CardHeader>
          <CardContent>Surface sits above the page.</CardContent>
        </Card>
        <Card variant="sunken">
          <CardHeader>
            <CardTitle>Sunken</CardTitle>
            <CardDescription>Wells, rails, and empty tracks.</CardDescription>
          </CardHeader>
          <CardContent>Same border token as the raised card.</CardContent>
        </Card>
      </div>
    </div>
  );
}

const meta = {
  title: 'Design system/Density',
  component: DensityBoard,
  parameters: {
    a11y: { test: 'error' },
    layout: 'fullscreen'
  }
} satisfies Meta<typeof DensityBoard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Light: Story = {
  globals: { theme: 'light' }
};

export const Dark: Story = {
  globals: { theme: 'dark' }
};
