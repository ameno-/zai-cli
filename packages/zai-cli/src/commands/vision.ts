/**
 * Vision commands using Z.AI Vision MCP server
 */

import { ZaiMcpClient } from '../lib/mcp-client.js';
import { ZaiApiClient } from '../lib/api-client.js';
import { resolveImageSource, resolveVideoSource, processImageSource } from '../lib/image.js';
import { outputSuccess } from '../lib/output.js';
import { formatErrorOutput, ZaiError } from '../lib/errors.js';
import { silenceConsole, restoreConsole } from '../lib/silence.js';

type OutputType = 'code' | 'prompt' | 'spec' | 'description';

const DEFAULT_PROMPTS = {
  analyze: 'Describe this image in detail.',
  uiToCode: 'Convert this UI to production-ready code.',
  extractText: 'Extract all text from this image.',
  diagnoseError: 'Diagnose this error and suggest fixes.',
  diagram: 'Explain this technical diagram.',
  chart: 'Analyze this data visualization.',
  diff: 'Compare these two UI screenshots and identify differences.',
  video: 'Analyze this video content.',
};

async function withClient<T>(fn: (client: ZaiMcpClient) => Promise<T>, model?: string): Promise<T> {
  silenceConsole();
  const client = new ZaiMcpClient({ model });
  try {
    const result = await fn(client);
    return result;
  } catch (error) {
    restoreConsole();
    throw error;
  } finally {
    await client.close().catch(() => {});
    restoreConsole();
  }
}

export async function analyze(
  imageSource: string,
  prompt: string = DEFAULT_PROMPTS.analyze,
  model?: string
): Promise<void> {
  try {
    const image = resolveImageSource(imageSource);
    const result = await withClient((client) =>
      client.visionAnalyze({ imageSource: image, prompt })
    , model);
    outputSuccess(result);
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export async function uiToCode(
  imageSource: string,
  prompt: string = DEFAULT_PROMPTS.uiToCode,
  outputType: OutputType = 'code',
  model?: string
): Promise<void> {
  try {
    const image = resolveImageSource(imageSource);
    const result = await withClient((client) =>
      client.visionUiToArtifact({ imageSource: image, outputType, prompt })
    , model);
    outputSuccess(result);
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export async function extractText(
  imageSource: string,
  prompt: string = DEFAULT_PROMPTS.extractText,
  language?: string,
  model?: string
): Promise<void> {
  try {
    const image = resolveImageSource(imageSource);
    const result = await withClient((client) =>
      client.visionExtractText({
        imageSource: image,
        prompt,
        programmingLanguage: language,
      })
    , model);
    outputSuccess(result);
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export async function diagnoseError(
  imageSource: string,
  prompt: string = DEFAULT_PROMPTS.diagnoseError,
  context?: string,
  model?: string
): Promise<void> {
  try {
    const image = resolveImageSource(imageSource);
    const result = await withClient((client) =>
      client.visionDiagnoseError({ imageSource: image, prompt, context })
    , model);
    outputSuccess(result);
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export async function diagram(
  imageSource: string,
  prompt: string = DEFAULT_PROMPTS.diagram,
  diagramType?: string,
  model?: string
): Promise<void> {
  try {
    const image = resolveImageSource(imageSource);
    const result = await withClient((client) =>
      client.visionDiagram({ imageSource: image, prompt, diagramType })
    , model);
    outputSuccess(result);
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export async function chart(
  imageSource: string,
  prompt: string = DEFAULT_PROMPTS.chart,
  focus?: string,
  model?: string
): Promise<void> {
  try {
    const image = resolveImageSource(imageSource);
    const result = await withClient((client) =>
      client.visionChart({ imageSource: image, prompt, focus })
    , model);
    outputSuccess(result);
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export async function diff(
  expectedSource: string,
  actualSource: string,
  prompt: string = DEFAULT_PROMPTS.diff,
  model?: string
): Promise<void> {
  try {
    const expectedImage = resolveImageSource(expectedSource);
    const actualImage = resolveImageSource(actualSource);
    const result = await withClient((client) =>
      client.visionDiff({
        expectedImageSource: expectedImage,
        actualImageSource: actualImage,
        prompt,
      })
    , model);
    outputSuccess(result);
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export async function video(
  videoSource: string,
  prompt: string = DEFAULT_PROMPTS.video,
  model?: string
): Promise<void> {
  try {
    const videoPath = resolveVideoSource(videoSource);
    const result = await withClient((client) =>
      client.visionVideo({ videoSource: videoPath, prompt })
    , model);
    outputSuccess(result);
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export async function promptGen(
  imageSource: string,
  outputMode: string = 'image',
  model?: string
): Promise<void> {
  try {
    const image = processImageSource(imageSource);
    const apiClient = new ZaiApiClient();
    const targetDesc = outputMode === 'video'
      ? 'a video generator'
      : 'an AI image generator';
    const systemPrompt =
      `Analyze the provided image and generate a detailed prompt suitable for recreating it with ${targetDesc}. ` +
      'Include: subject, composition, style, colors, lighting, mood.';
    const result = await apiClient.visionComplete([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: [{ type: 'image_url', image_url: { url: image } }] },
    ], model);
    const content = result.choices[0]?.message?.content || '';
    outputSuccess(content);
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export async function ground(
  imageSource: string,
  target: string,
  extraPrompt?: string,
  model?: string
): Promise<void> {
  try {
    const image = processImageSource(imageSource);
    const apiClient = new ZaiApiClient();
    const systemPrompt =
      `Locate and identify '${target}' in this image. Return coordinates as normalized values (0-1000 scale, origin top-left). ` +
      'Format: [{"x1":N,"y1":N,"x2":N,"y2":N,"label":"...","confidence":N}]';
    const userContent = extraPrompt
      ? `Find: ${target}. Additional context: ${extraPrompt}`
      : `Find: ${target}`;
    const result = await apiClient.visionComplete([
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: image } },
          { type: 'text', text: userContent },
        ],
      },
    ], model);
    const content = result.choices[0]?.message?.content || '';
    try {
      outputSuccess(JSON.parse(content) as unknown);
    } catch {
      outputSuccess(content);
    }
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

// Help text
export const VISION_HELP = `
Vision Commands - Analyze images and videos via Z.AI Vision MCP

Usage: zai-tools vision <command> <source> [prompt] [options]

Commands:
  analyze <image> [prompt]                    General image analysis
  ui-to-code <image> [prompt]                 Convert UI screenshot to code
  extract-text <image> [prompt]               OCR for code, terminals, documents
  diagnose-error <image> [prompt]             Analyze error screenshots
  diagram <image> [prompt]                    Interpret technical diagrams
  chart <image> [prompt]                      Analyze data visualizations
  diff <expected> <actual> [prompt]           Compare two UI screenshots
  video <video> [prompt]                      Analyze video content
  prompt-gen <image> [--output image|video]   Generate image/video prompt from image
  ground <image> <target> [prompt]            Locate elements with bounding box coordinates

Options:
  --language <lang>     Programming language hint (extract-text)
  --context <ctx>       Error context (diagnose-error)
  --type <type>         Diagram type hint (diagram)
  --focus <focus>       Analysis focus (chart)
  --output <type>       Output type for ui-to-code: code, prompt, spec, description
                        Output mode for prompt-gen: image, video

Constraints:
  Images: ≤5MB, JPG/PNG/JPEG
  Videos: ≤8MB, MP4/MOV/M4V (URLs supported)

Examples:
  zai-tools vision analyze ./screenshot.png "What's in this image?"
  zai-tools vision ui-to-code ./design.png --output code
  zai-tools vision extract-text ./code.png --language python
  zai-tools vision diagnose-error ./error.png --context "during npm install"
  zai-tools vision diagram ./arch.png --type architecture
  zai-tools vision diff ./expected.png ./actual.png "Check alignment"
  zai-tools vision video ./demo.mp4 "Summarize the key steps"
  zai-tools vision prompt-gen ./image.png --output image
  zai-tools vision ground ./ui.png "submit button"
`.trim();
