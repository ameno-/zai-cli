/**
 * Config command — view and set per-user model defaults
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import { readUserConfig, setUserDefault, CONFIG_PATH, USER_CONFIG_KEYS, type UserConfigKey } from '../lib/user-config.js';
import { loadConfig } from '../lib/config.js';
import { outputSuccess, outputError } from '../lib/output.js';
import { ValidationError } from '../lib/errors.js';
import { VISION_MODELS, TEXT_MODELS, IMAGE_MODELS } from '../lib/models.js';

type ParseArgsFn = (args: string[]) => { flags: Record<string, string | boolean>; positional: string[] };

function configShow(): void {
  const config = loadConfig({ requireApiKey: false });
  const userConfig = readUserConfig();
  const apiKeySource = process.env.Z_AI_API_KEY ? 'Z_AI_API_KEY'
    : process.env.ZAI_API_KEY ? 'ZAI_API_KEY'
    : null;

  outputSuccess({
    api_key_set: !!config.apiKey,
    api_key_source: apiKeySource,
    mode: config.mode,
    base_url: config.baseUrl,
    coding_base_url: config.codingBaseUrl,
    defaults: {
      vision_model: config.visionModel,
      text_model: config.textModel,
      image_model: config.imageModel,
    },
    config_path: CONFIG_PATH.replace(os.homedir(), '~'),
    config_exists: fs.existsSync(CONFIG_PATH),
    user_defaults: userConfig.defaults || {},
  });
}

function configGet(key: string): void {
  if (!(USER_CONFIG_KEYS as readonly string[]).includes(key)) {
    outputError(
      `Invalid config key: "${key}"`,
      'INVALID_ARGS',
      `Valid keys: ${USER_CONFIG_KEYS.join(', ')}`,
      2
    );
    return;
  }
  const config = loadConfig({ requireApiKey: false });
  const valueMap: Record<UserConfigKey, string> = {
    vision_model: config.visionModel,
    text_model: config.textModel,
    image_model: config.imageModel,
  };
  outputSuccess({ key, value: valueMap[key as UserConfigKey] });
}

function configSet(key: string, value: string): void {
  if (!(USER_CONFIG_KEYS as readonly string[]).includes(key)) {
    outputError(
      `Invalid config key: "${key}"`,
      'INVALID_ARGS',
      `Valid keys: ${USER_CONFIG_KEYS.join(', ')}`,
      2
    );
    return;
  }
  try {
    setUserDefault(key as UserConfigKey, value);
    outputSuccess({ key, value, message: `Saved to ${CONFIG_PATH}` });
  } catch (err) {
    if (err instanceof ValidationError) {
      outputError(err.message, err.code, err.help, err.exitCode);
    }
    throw err;
  }
}

export async function handleConfig(args: string[], parseArgs: ParseArgsFn): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || positional.length === 0) {
    console.log(CONFIG_HELP);
    return;
  }

  const subcommand = positional[0];

  switch (subcommand) {
    case 'show':
      configShow();
      break;

    case 'get': {
      const key = positional[1];
      if (!key) {
        outputError('Missing key', 'INVALID_ARGS', 'Usage: zai-tools config get <key>', 2);
        return;
      }
      configGet(key);
      break;
    }

    case 'set': {
      const key = positional[1];
      const value = positional[2];
      if (!key || !value) {
        outputError('Missing key or value', 'INVALID_ARGS', 'Usage: zai-tools config set <key> <value>', 2);
        return;
      }
      configSet(key, value);
      break;
    }

    default:
      outputError(
        `Unknown config subcommand: "${subcommand}"`,
        'INVALID_ARGS',
        'Run "zai-tools config --help" for available subcommands',
        2
      );
  }
}

export const CONFIG_HELP = `
Config Commands - View and set configuration defaults

Usage: zai-tools config <subcommand>

Subcommands:
  show              Show full resolved config (env + user file + defaults)
  get <key>         Get a single resolved config value
  set <key> <value> Set a user config default (saved to ~/.config/zai/config.json)

Config Keys:
  vision_model      Vision model for analyze, ui-to-code, etc.
  text_model        LLM model for text chat
  image_model       Image generation model

Available Models:
  vision:  ${VISION_MODELS.join(', ')}
  text:    ${TEXT_MODELS.join(', ')}
  image:   ${IMAGE_MODELS.join(', ')}

Examples:
  zai-tools config show
  zai-tools config get vision_model
  zai-tools config set vision_model glm-5v-turbo
  zai-tools config set text_model glm-5.1
`.trim();
