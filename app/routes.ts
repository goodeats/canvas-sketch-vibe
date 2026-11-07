import { index, layout, prefix, type RouteConfig, route } from '@react-router/dev/routes';

const pages = '../src/routes';

export default [
  layout(`${pages}/root.tsx`, [
    index(`${pages}/_index.tsx`),
    route('new', `${pages}/new.tsx`),
    route('sketches/:sketchId', `${pages}/sketches.$sketchId.tsx`),
    ...prefix('prompts', [
      index(`${pages}/prompts._index.tsx`),
      route(':promptId', `${pages}/prompts.$promptId.tsx`)
    ]),
    ...prefix('templates', [
      index(`${pages}/templates._index.tsx`),
      route(':templateId', `${pages}/templates.$templateId.tsx`)
    ]),
    route('generate', `${pages}/generate.tsx`),
    route('*', `${pages}/$.tsx`)
  ])
] satisfies RouteConfig;
