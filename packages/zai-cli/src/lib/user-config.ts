/**
 * User configuration file: ~/.config/zai/config.json
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { ValidationError } from './errors.js';
import { validateModel, VISION_MODELS, TEXT_MODELS, IMAGE_MODELS } from './models.js';

export const CONFIG_DIR = path.join(os.homedir(), '.config', 'zai');
export const CONFIG_PATH = path.join(CONFIG_DIR, 'config.json');

export const USER_CONFIG_KEYS = ['vision_model', 'text_model', 'image_model'] as const;
export type UserConfigKey = typeof USER_CONFIG_KEYS[number];

const KEY_CATEGORY_MAP: Record<UserConfigKey, 'vision' | 'text' | 'image'> = {
  vision_model: 'vision',
  text_model: 'text',
  image_model: 'image',
};

const KEY_MODEL_LIST: Record<UserConfigKey, readonly string[]> = {
  vision_model: VISION_MODELS,
  text_model: TEXT_MODELS,
  image_model: IMAGE_MODELS,
};

export interface UserConfigDefaults {
  vision_model?: string;
  text_model?: string;
  image_model?: string;
}

export interface UserConfig {
  defaults?: UserConfigDefaults;
}

export function readUserConfig(): UserConfig {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
    return JSON.parse(raw) as UserConfig;
  } catch {
    return {};
  }
}

export function writeUserConfig(config: UserConfig): void {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + '\n');
}

export function getUserDefault(key: UserConfigKey): string | undefined {
  const config = readUserConfig();
  return config.defaults?.[key];
}

export function setUserDefault(key: UserConfigKey, value: string): void {
  const category = KEY_CATEGORY_MAP[key];
  if (!validateModel(value, category)) {
    const validList = KEY_MODEL_LIST[key];
    throw new ValidationError(
      `Invalid ${category} model: "${value}". Valid options: ${validList.join(', ')}`
    );
  }
  const config = readUserConfig();
  if (!config.defaults) config.defaults = {};
  config.defaults[key] = value;
  writeUserConfig(config);
}
