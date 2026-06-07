export const generationQueryKeys = {
  all: ['generation'] as const,
  catalog: () => [...generationQueryKeys.all, 'catalog'] as const,
  library: () => [...generationQueryKeys.all, 'library'] as const
};
