import { useMutation, useQuery } from '@tanstack/react-query';
import type { GenerateImageRequest, GenerateImageResponse } from '@shared/generation';
import { fetchGenerationCatalog, generateImage } from '../api/generationClient';
import { generationQueryKeys } from '../api/queryKeys';

export function useGenerationCatalog() {
  return useQuery({
    queryKey: generationQueryKeys.catalog(),
    queryFn: fetchGenerationCatalog,
    staleTime: 60_000
  });
}

export function useGenerateImage() {
  return useMutation({
    mutationFn: (input: GenerateImageRequest) => generateImage(input)
  });
}

export type { GenerateImageResponse };
