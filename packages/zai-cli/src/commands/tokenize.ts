/**
 * Tokenize command — count tokens for a given text
 */

import * as fs from 'node:fs';
import { ZaiApiClient } from '../lib/api-client.js';
import { outputSuccess, outputError, getOutputMode } from '../lib/output.js';
import { formatErrorOutput, ZaiError } from '../lib/errors.js';
import { TEXT_MODELS, DEFAULT_TEXT_MODEL } from '../lib/models.js';
import { loadConfig } from '../lib/config.js';

type ParseArgsFn = (args: string[]) => { flags: Record<string, string | boolean>; positional: string[] };

export async function handleTokenize(
  args: string[],
  parseArgs: ParseArgsFn,
  globalModel?: string
): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || (positional.length === 0 && !flags.file)) {
    console.log(TOKENIZE_HELP);
    return;
  }

  // Resolve text from args or --file
  let text: string;
  if (flags.file) {
    try {
      text = fs.readFileSync(flags.file as string, 'utf8');
    } catch {
      outputError(`Cannot read file: ${flags.file as string}`, 'FILE_ERROR', undefined, 4);
      return;
    }
  } else {
    text = positional.join(' ');
  }

  if (!text.trim()) {
    outputError('Missing text to tokenize', 'INVALID_ARGS', 'Usage: zai-tools tokenize <text> [options]', 2);
    return;
  }

  const config = loadConfig();
  const model = (flags.model as string) || globalModel || config.textModel || DEFAULT_TEXT_MODEL;

  try {
    const apiClient = new ZaiApiClient();
    const result = await apiClient.tokenize(model, [{ role: 'user', content: text }]);

    if (getOutputMode() === 'data') {
      console.log(String(result.usage.total_tokens));
    } else {
      outputSuccess({
        model,
        total_tokens: result.usage.total_tokens,
        usage: result.usage,
      });
    }
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export const TOKENIZE_HELP = `
Tokenize Command - Count tokens for a given text

Usage: zai-tools tokenize <text> [options]

Arguments:
  <text>    Text to count tokens for

Options:
  --model <model>    Model tokenizer to use (default: from config or ${DEFAULT_TEXT_MODEL})
  --file <path>      Read text from file instead of args

Examples:
  zai-tools tokenize "Hello, how are you?"
  zai-tools tokenize --file ./document.txt --model glm-5.1
  zai-tools tokenize "Count these tokens" --json
`.trim();
