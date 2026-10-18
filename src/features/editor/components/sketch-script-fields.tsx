import type { SketchDraft } from '@shared/sketch';
import { Controller, useFormContext } from 'react-hook-form';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

export function SketchScriptFields() {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Tabs defaultValue="editor" className="space-y-4">
      <TabsList variant="line">
        <TabsTrigger value="editor">Editor</TabsTrigger>
        <TabsTrigger value="api">Script API</TabsTrigger>
      </TabsList>

      <TabsContent value="editor">
        <Card>
          <CardHeader>
            <CardTitle>Sketch Script</CardTitle>
            <CardDescription>
              Return an object with optional `type`, `params`, and `triangles` values.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Controller
              name="script"
              control={control}
              render={({ field }) => (
                <Textarea
                  className="min-h-[26rem] font-mono text-sm leading-6"
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="api">
        <Card>
          <CardHeader>
            <CardTitle>Script Contract</CardTitle>
            <CardDescription>
              Use the helpers below to generate deterministic or exploratory variants.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">defaults</Badge>
              <Badge variant="outline">helpers.random(min, max)</Badge>
              <Badge variant="outline">helpers.pick(values)</Badge>
              <Badge variant="outline">helpers.radians(deg)</Badge>
              <Badge variant="outline">helpers.range(count, mapper)</Badge>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/40 p-4 text-sm leading-6 text-muted-foreground">
              <p>Return `params` to merge with the selected sketch type defaults.</p>
              <p>Return `type` to switch the base sketch type from within the script.</p>
              <p>Return `triangles` when you want to take full control over geometry placement and color.</p>
              <p>
                Each triangle is equilateral. Prefer `size` (side length); `width` and `height` are legacy and
                averaged when they differ.
              </p>
              <p>
                Layer image fields (`sourceImages`, `frameX`, `frameY`, `frameWidth`, `frameHeight`,
                `imageFit`, `imageHideInOutput`) live on each entry in `layers[]`, not inside `params`. Set
                fill or stroke basis to `pixel` to sample colors from the uploaded image.
              </p>
            </div>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
