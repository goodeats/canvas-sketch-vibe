import { TabsList, TabsTrigger } from '@/components/ui/tabs';

export function InspectorScopeTabs() {
  return (
    <TabsList aria-label="Inspector scope" className="w-full min-h-[50px] lg:pointer-fine:min-h-9">
      <TabsTrigger className="h-full" value="piece">
        Piece
      </TabsTrigger>
      <TabsTrigger className="h-full" value="layers">
        Layers
      </TabsTrigger>
    </TabsList>
  );
}
