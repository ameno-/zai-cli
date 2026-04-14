/**
 * Image command — AI image generation
 */

import * as fs from 'node:fs';
import { ZaiApiClient } from '../lib/api-client.js';
import { outputSuccess, outputError, getOutputMode } from '../lib/output.js';
import { formatErrorOutput, ZaiError } from '../lib/errors.js';
import { IMAGE_MODELS, DEFAULT_IMAGE_MODEL } from '../lib/models.js';
import { loadConfig } from '../lib/config.js';

type ParseArgsFn = (args: string[]) => { flags: Record<string, string | boolean>; positional: string[] };

export async function handleImage(
  args: string[],
  parseArgs: ParseArgsFn,
  globalModel?: string
): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || positional.length === 0) {
    console.log(IMAGE_HELP);
    return;
  }

  const prompt = positional.join(' ');
  if (!prompt.trim()) {
    outputError('Missing image prompt', 'INVALID_ARGS', 'Usage: zai-tools image <prompt> [options]', 2);
    return;
  }

  // Resolve model: local --model > global --model > config default
  const config = loadConfig();
  const model = (flags.model as string) || globalModel || config.imageModel || DEFAULT_IMAGE_MODEL;

  if (!(IMAGE_MODELS as readonly string[]).includes(model)) {
    outputError(
      `Invalid image model: "${model}"`,
      'INVALID_ARGS',
      `Valid image models: ${IMAGE_MODELS.join(', ')}`,
      2
    );
    return;
  }

  const size = (flags.size as string) || '1280x1280';
  const quality = (flags.quality as 'hd' | 'standard') || 'hd';
  const noWatermark = flags['no-watermark'] === true;
  const savePath = flags.save as string | undefined;

  try {
    const apiClient = new ZaiApiClient();
    const result = await apiClient.generateImage({ model, prompt, size, quality, noWatermark });

    const imageData = result.data?.[0];
    if (!imageData) {
      outputError('No image returned from API', 'API_ERROR', undefined, 7);
      return;
    }

    const imageUrl = imageData.url;

    // Optionally download and save
    if (savePath && imageUrl) {
      const response = await fetch(imageUrl);
      if (!response.ok) {
        outputError(`Failed to download image: HTTP ${response.status}`, 'API_ERROR', undefined, 7);
        return;
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      fs.writeFileSync(savePath, buffer);
      if (getOutputMode() === 'data') {
        console.log(savePath);
      } else {
        outputSuccess({ saved: savePath, url: imageUrl, model, prompt });
      }
      return;
    }

    if (getOutputMode() === 'data') {
      console.log(imageUrl || imageData.b64_json || '');
    } else {
      outputSuccess({
        url: imageUrl,
        model,
        prompt,
        revised_prompt: imageData.revised_prompt,
        created: result.created,
      });
    }
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export const IMAGE_HELP = `
Image Command - AI image generation

Usage: zai-tools image <prompt> [options]

Arguments:
  <prompt>    Description of the image to generate

Options:
  --model <model>           Model to use (default: from config or ${DEFAULT_IMAGE_MODEL})
  --size <WxH>              Image dimensions (default: 1280x1280)
  --quality <hd|standard>  Quality level (default: hd)
  --no-watermark            Remove watermark from output
  --save <path>             Download and save image to local file

Available Models:
  ${IMAGE_MODELS.join(', ')}

Examples:
  zai-tools image "A futuristic city skyline at sunset"
  zai-tools image "Portrait of a cat" --model cogview-4 --size 1024x1024
  zai-tools image "Abstract art" --save ./output.png
`.trim();
