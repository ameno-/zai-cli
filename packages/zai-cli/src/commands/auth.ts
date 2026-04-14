/**
 * Auth command — API key status and validation
 */

import { outputSuccess, outputError } from '../lib/output.js';
import { ZaiApiClient } from '../lib/api-client.js';
import { formatErrorOutput, AuthError } from '../lib/errors.js';

type ParseArgsFn = (args: string[]) => { flags: Record<string, string | boolean>; positional: string[] };

async function authStatus(): Promise<void> {
  const apiKey = process.env.Z_AI_API_KEY || process.env.ZAI_API_KEY || '';
  const keySource = process.env.Z_AI_API_KEY ? 'Z_AI_API_KEY'
    : process.env.ZAI_API_KEY ? 'ZAI_API_KEY'
    : null;
  const mode = (process.env.Z_AI_MODE || process.env.PLATFORM_MODE || 'ZAI').toUpperCase();
  const baseUrl = process.env.Z_AI_BASE_URL
    || (mode === 'ZHIPU' ? 'https://open.bigmodel.cn/api/paas/v4' : 'https://api.z.ai/api/coding/paas/v4');

  outputSuccess({
    authenticated: !!apiKey,
    key_source: keySource,
    key_prefix: apiKey ? `${apiKey.slice(0, 6)}...` : null,
    mode,
    base_url: baseUrl,
  });
}

async function authCheck(): Promise<void> {
  const apiKey = process.env.Z_AI_API_KEY || process.env.ZAI_API_KEY || '';
  if (!apiKey) {
    console.error(JSON.stringify({
      success: false,
      error: 'No API key found. Set Z_AI_API_KEY environment variable.',
      code: 'AUTH_ERROR',
      exitCode: 3,
    }));
    process.exit(3);
  }

  const keySource = process.env.Z_AI_API_KEY ? 'Z_AI_API_KEY' : 'ZAI_API_KEY';

  try {
    const apiClient = new ZaiApiClient();
    const result = await apiClient.tokenize('glm-4.6v', [{ role: 'user', content: 'hi' }]);
    outputSuccess({
      valid: true,
      key_source: keySource,
      key_prefix: `${apiKey.slice(0, 6)}...`,
      usage: result.usage,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      console.error(JSON.stringify({
        success: false,
        valid: false,
        error: err.message,
        code: err.code,
        exitCode: err.exitCode,
      }));
      process.exit(err.exitCode);
    }
    console.error(formatErrorOutput(err));
    process.exit(1);
  }
}

export async function handleAuth(args: string[], parseArgs: ParseArgsFn): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || positional.length === 0) {
    console.log(AUTH_HELP);
    return;
  }

  const subcommand = positional[0];

  switch (subcommand) {
    case 'status':
      await authStatus();
      break;
    case 'check':
      await authCheck();
      break;
    default:
      outputError(
        `Unknown auth subcommand: "${subcommand}"`,
        'INVALID_ARGS',
        'Run "zai-tools auth --help" for available subcommands',
        2
      );
  }
}

export const AUTH_HELP = `
Auth Commands - API key status and validation

Usage: zai-tools auth <subcommand>

Subcommands:
  status    Show API key status without making an API call
  check     Validate API key by calling /tokenizer endpoint

Examples:
  zai-tools auth status
  zai-tools auth check
`.trim();
