import { z } from 'zod';
import { isLegacyTemplateDocument, normalizeTemplateDocument } from './layers.js';
import type {
  CreateTemplateInput,
  TemplateDocument,
  TemplateDrawStep,
  TemplateFile,
  TemplateLayer,
  TemplateNameInput,
  TemplateScalarFieldEntry,
  UpdateTemplateInput
} from './types.js';

const finiteNumberSchema = z.number().finite();

const templateDrawStepSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['lineTo', 'rotate', 'closePath', 'moveTo', 'lineToAbs', 'bezierTo']),
  visible: z.boolean(),
  x: finiteNumberSchema.optional(),
  y: finiteNumberSchema.optional(),
  cp1x: finiteNumberSchema.optional(),
  cp1y: finiteNumberSchema.optional(),
  cp2x: finiteNumberSchema.optional(),
  cp2y: finiteNumberSchema.optional(),
  yFactor: z.union([finiteNumberSchema, z.literal('inset')]).optional(),
  angleRad: finiteNumberSchema.optional()
}) satisfies z.ZodType<TemplateDrawStep>;

const templateFieldEntriesSchema = z
  .array(
    z.object({
      id: z.string().min(1),
      value: finiteNumberSchema,
      visible: z.boolean()
    }) satisfies z.ZodType<TemplateScalarFieldEntry>
  )
  .optional();

const templateLayerSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  visible: z.boolean(),
  kind: z.literal('triangle'),
  size: finiteNumberSchema.positive(),
  inset: finiteNumberSchema,
  sides: z.number().int().min(1),
  rotationDeg: finiteNumberSchema,
  steps: z.array(templateDrawStepSchema),
  fieldRows: z
    .object({
      size: templateFieldEntriesSchema,
      sides: templateFieldEntriesSchema,
      inset: templateFieldEntriesSchema,
      rotationDeg: templateFieldEntriesSchema
    })
    .optional()
}) satisfies z.ZodType<TemplateLayer>;

export const templateDocumentSchema = z.object({
  layers: z.array(templateLayerSchema).min(1, 'A template needs at least one layer.'),
  activeLayerId: z.string()
}) satisfies z.ZodType<TemplateDocument>;

const templateNameSchema = z
  .string({ error: 'Template name is required.' })
  .trim()
  .min(1, 'Template name is required.')
  .max(120, 'Use a template name of 120 characters or fewer.');

const templateContentSchema = z.object({
  name: templateNameSchema,
  description: z.string().trim().default(''),
  document: templateDocumentSchema
}) satisfies z.ZodType<CreateTemplateInput>;

const templateNameInputSchema = z.object({ name: templateNameSchema }) satisfies z.ZodType<TemplateNameInput>;

const templateFileSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
  description: z.string().default(''),
  document: templateDocumentSchema,
  createdAt: z.string(),
  updatedAt: z.string()
}) satisfies z.ZodType<TemplateFile>;

function parseWith<T>(schema: z.ZodType<T>, value: unknown, fallback: string): T {
  const result = schema.safeParse(value);
  if (result.success) {
    return result.data;
  }

  const issue = result.error.issues[0];
  if (!issue) {
    throw new Error(fallback);
  }
  const path = issue.path.join('.');
  // Name messages read on their own. Anything nested needs its location to be fixable.
  throw new Error(issue.path.length > 1 ? `${path}: ${issue.message}` : issue.message);
}

/** Parse untrusted template JSON. Accepts the older single-shape format and repairs a stale active layer. */
export function parseTemplateDocument(value: unknown): TemplateDocument {
  const candidate = isLegacyTemplateDocument(value) ? normalizeTemplateDocument(value) : value;
  return normalizeTemplateDocument(
    parseWith(templateDocumentSchema, candidate, 'Invalid template document.')
  );
}

export function parseCreateTemplateInput(value: unknown): CreateTemplateInput {
  const input = parseWith(templateContentSchema, value, 'Invalid template.');
  return { ...input, document: normalizeTemplateDocument(input.document) };
}

export function parseUpdateTemplateInput(value: unknown): UpdateTemplateInput {
  return parseCreateTemplateInput(value);
}

export function parseTemplateNameInput(value: unknown): TemplateNameInput {
  return parseWith(templateNameInputSchema, value, 'Template name is required.');
}

export function parseTemplateFile(value: unknown): TemplateFile {
  const file = parseWith(templateFileSchema, value, 'Invalid template file.');
  return { ...file, document: normalizeTemplateDocument(file.document) };
}
