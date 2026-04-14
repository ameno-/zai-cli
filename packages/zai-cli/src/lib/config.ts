/**
 * Configuration and environment loading for zai-tools
 */

import { readUserConfig } from './user-config.js';
import { DEFAULT_VISION_MODEL, DEFAULT_TEXT_MODEL, DEFAULT_IMAGE_MODEL } from './models.js';

export interface ZaiConfig {
  apiKey: string;
  mode: 'ZAI' | 'ZHIPU';
  /** General API endpoint — used by ZaiApiClient for text, image, OCR, tokenizer, vision direct */
  baseUrl: string;
  /** Coding API endpoint — used by MCP servers (vision MCP, Code Mode) */
  codingBaseUrl: string;
  timeout: number;
  visionModel: string;
  textModel: string;
  imageModel: string;
  temperature: number;
  topP: number;
  maxTokens: number;
}

/**
 * Default API endpoint for direct API calls (text, image, OCR, tokenizer, vision completions).
 * Uses the coding endpoint by default since most users are on the GLM Coding Plan.
 * Override with Z_AI_BASE_URL if you have general API credits.
 */
const BASE_URLS = {
  ZAI: 'https://api.z.ai/api/coding/paas/v4',
  ZHIPU: 'https://open.bigmodel.cn/api/paas/v4',
} as const;

/**
 * Coding API endpoints — for MCP servers and Code Mode only.
 * See: https://docs.z.ai/api-reference/introduction
 */
const CODING_BASE_URLS = {
  ZAI: 'https://api.z.ai/api/coding/paas/v4',
  ZHIPU: 'https://open.bigmodel.cn/api/paas/v4',
} as const;

// MCP server endpoints
const MCP_ENDPOINTS = {
  ZREAD: 'https://api.z.ai/api/mcp/zread/mcp',
  WEB_SEARCH: 'https://api.z.ai/api/mcp/web_search_prime/mcp',
  WEB_READER: 'https://api.z.ai/api/mcp/web_reader/mcp',
} as const;

export function loadConfig(options: { requireApiKey?: boolean } = {}): ZaiConfig {
  const { requireApiKey = true } = options;
  const apiKey = process.env.Z_AI_API_KEY || process.env.ZAI_API_KEY || '';

  if (requireApiKey && !apiKey) {
    console.error(JSON.stringify({
      success: false,
      error: 'Z_AI_API_KEY environment variable is required',
      help: [
        'To set it:',
        '  export Z_AI_API_KEY="your-api-key"',
        '',
        'Get your API key at:',
        '  https://z.ai/manage-apikey/apikey-list',
      ].join('\n'),
    }, null, 2));
    process.exit(3);
  }

  const userConfig = readUserConfig();
  const mode = (process.env.Z_AI_MODE || process.env.PLATFORM_MODE || 'ZAI').toUpperCase() as 'ZAI' | 'ZHIPU';

  // General endpoint: Z_AI_BASE_URL overrides, else mode-specific default
  const baseUrl = process.env.Z_AI_BASE_URL || BASE_URLS[mode] || BASE_URLS.ZAI;

  // Coding endpoint: Z_AI_CODING_BASE_URL overrides, else mode-specific coding default
  const codingBaseUrl = process.env.Z_AI_CODING_BASE_URL || CODING_BASE_URLS[mode] || CODING_BASE_URLS.ZAI;

  return {
    apiKey,
    mode,
    baseUrl,
    codingBaseUrl,
    timeout: parseInt(process.env.Z_AI_TIMEOUT || '300000', 10),
    visionModel: process.env.Z_AI_VISION_MODEL || userConfig.defaults?.vision_model || DEFAULT_VISION_MODEL,
    textModel: process.env.Z_AI_TEXT_MODEL || userConfig.defaults?.text_model || DEFAULT_TEXT_MODEL,
    imageModel: process.env.Z_AI_IMAGE_MODEL || userConfig.defaults?.image_model || DEFAULT_IMAGE_MODEL,
    temperature: parseFloat(process.env.Z_AI_TEMPERATURE || '0.8'),
    topP: parseFloat(process.env.Z_AI_TOP_P || '0.6'),
    maxTokens: parseInt(process.env.Z_AI_MAX_TOKENS || '32768', 10),
  };
}

export function getMcpEndpoints() {
  return MCP_ENDPOINTS;
}

export function getApiKey(): string {
  const apiKey = process.env.Z_AI_API_KEY || process.env.ZAI_API_KEY;
  if (!apiKey) {
    console.error(JSON.stringify({
      success: false,
      error: 'Z_AI_API_KEY environment variable is required',
      help: 'export Z_AI_API_KEY="your-api-key"',
    }, null, 2));
    process.exit(3);
  }
  return apiKey;
}
