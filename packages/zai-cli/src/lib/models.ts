export const VISION_MODELS = [
  'glm-5v-turbo',
  'glm-4.6v',
  'glm-4.6v-flashx',
  'glm-4.5v',
  'glm-4.6v-flash',
] as const;

export const TEXT_MODELS = [
  'glm-5.1',
  'glm-5',
  'glm-5-turbo',
  'glm-4.7',
  'glm-4.6',
  'glm-4.5',
  'glm-4-32b-0414-128k',
  'glm-4.7-flash',
  'glm-4.5-flash',
] as const;

export const IMAGE_MODELS = [
  'glm-image',
  'cogview-4',
] as const;

export const ALL_MODELS = [
  ...VISION_MODELS,
  ...TEXT_MODELS,
  ...IMAGE_MODELS,
] as const;

export const DEFAULT_VISION_MODEL = 'glm-4.6v';
export const DEFAULT_TEXT_MODEL = 'glm-5.1';
export const DEFAULT_IMAGE_MODEL = 'glm-image';

export type ModelCategory = 'vision' | 'text' | 'image';

export function isVisionModel(id: string): boolean {
  return (VISION_MODELS as readonly string[]).includes(id);
}

export function isTextModel(id: string): boolean {
  return (TEXT_MODELS as readonly string[]).includes(id);
}

export function isImageModel(id: string): boolean {
  return (IMAGE_MODELS as readonly string[]).includes(id);
}

export function validateModel(id: string, category?: ModelCategory): boolean {
  if (!category) {
    return (ALL_MODELS as readonly string[]).includes(id);
  }
  switch (category) {
    case 'vision': return isVisionModel(id);
    case 'text': return isTextModel(id);
    case 'image': return isImageModel(id);
  }
}
