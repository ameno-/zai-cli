/**
 * Text command — LLM chat completions with optional streaming
 */

import * as fs from 'node:fs';
import { ZaiApiClient } from '../lib/api-client.js';
import { outputSuccess, outputError, getOutputMode } from '../lib/output.js';
import { formatErrorOutput, ZaiError } from '../lib/errors.js';
import { TEXT_MODELS, DEFAULT_TEXT_MODEL } from '../lib/models.js';
import { loadConfig } from '../lib/config.js';

type ParseArgsFn = (args: string[]) => { flags: Record<string, string | boolean>; positional: string[] };

export async function handleText(
  args: string[],
  parseArgs: ParseArgsFn,
  globalModel?: string
): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || (positional.length === 0 && !flags.file)) {
    console.log(TEXT_HELP);
    return;
  }

  // Resolve prompt from args or --file
  let prompt: string;
  if (flags.file) {
    try {
      prompt = fs.readFileSync(flags.file as string, 'utf8');
    } catch {
      outputError(`Cannot read file: ${flags.file as string}`, 'FILE_ERROR', undefined, 4);
      return;
    }
  } else {
    prompt = positional.join(' ');
  }

  if (!prompt.trim()) {
    outputError('Missing prompt text', 'INVALID_ARGS', 'Usage: zai-tools text <prompt> [options]', 2);
    return;
  }

  // Resolve model: local --model flag > global --model > config default
  const config = loadConfig();
  const model = (flags.model as string) || globalModel || config.textModel || DEFAULT_TEXT_MODEL;

  if (!(TEXT_MODELS as readonly string[]).includes(model)) {
    outputError(
      `Invalid text model: "${model}"`,
      'INVALID_ARGS',
      `Valid text models: ${TEXT_MODELS.join(', ')}`,
      2
    );
    return;
  }

  const stream = flags.stream === true;
  const systemPrompt = flags.system as string | undefined;
  const temperature = flags.temperature ? parseFloat(flags.temperature as string) : undefined;
  const maxTokens = flags['max-tokens'] ? parseInt(flags['max-tokens'] as string, 10) : undefined;

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  messages.push({ role: 'user', content: prompt });

  try {
    const apiClient = new ZaiApiClient();

    if (stream) {
      await apiClient.textChat({ model, messages, stream: true, temperature, maxTokens });
      return;
    }

    const result = await apiClient.textChat({ model, messages, stream: false, temperature, maxTokens });
    if (!result) return;

    if (getOutputMode() === 'data') {
      console.log(result.choices[0]?.message?.content || '');
    } else {
      outputSuccess({
        content: result.choices[0]?.message?.content || '',
        model: result.model,
        usage: result.usage,
      });
    }
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export const TEXT_HELP = `
Text Command - LLM text chat completions

Usage: zai-tools text <prompt> [options]

Arguments:
  <prompt>    Text prompt (or use --file to read from file)

Options:
  --model <model>       Model to use (default: from config or ${DEFAULT_TEXT_MODEL})
  --system <prompt>     System message
  --stream              Stream output tokens as they arrive
  --file <path>         Read prompt from file instead of args
  --temperature <n>     Temperature override (0–2)
  --max-tokens <n>      Max output tokens override

Available Models:
  ${TEXT_MODELS.join(', ')}

Examples:
  zai-tools text "What is TypeScript?"
  zai-tools text "Summarize this" --file ./doc.txt
  zai-tools text "Hello" --model glm-5.1 --stream
  zai-tools text "Write code" --system "You are a senior TypeScript engineer"
`.trim();
