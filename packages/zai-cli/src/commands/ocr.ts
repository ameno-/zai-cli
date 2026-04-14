/**
 * OCR command — layout parsing via glm-ocr
 */

import { ZaiApiClient } from '../lib/api-client.js';
import { validateOcrSource, isUrl, encodeFileToBase64 } from '../lib/image.js';
import { outputSuccess, outputError, getOutputMode } from '../lib/output.js';
import { formatErrorOutput, ZaiError } from '../lib/errors.js';

type ParseArgsFn = (args: string[]) => { flags: Record<string, string | boolean>; positional: string[] };

function parsePageRange(range: string): { startPageId?: number; endPageId?: number } {
  const match = range.match(/^(\d+)(?:-(\d+))?$/);
  if (!match) return {};
  const start = parseInt(match[1], 10);
  const end = match[2] ? parseInt(match[2], 10) : start;
  return { startPageId: start, endPageId: end };
}

export async function handleOcr(args: string[], parseArgs: ParseArgsFn): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || positional.length === 0) {
    console.log(OCR_HELP);
    return;
  }

  const source = positional[0];
  const mode = (flags.mode as string) || 'general';
  const visualize = flags.visualize === true;
  const pagesFlag = flags.pages as string | undefined;

  const { startPageId, endPageId } = pagesFlag ? parsePageRange(pagesFlag) : {};

  try {
    validateOcrSource(source);

    const fileData = isUrl(source) ? source : encodeFileToBase64(source);

    const apiClient = new ZaiApiClient();
    const result = await apiClient.layoutParse({
      file: fileData,
      needLayoutVisualization: visualize,
      startPageId,
      endPageId,
    });

    if (getOutputMode() === 'data') {
      const text = result.md_results?.join('\n\n') || '';
      console.log(text);
    } else {
      let filteredDetails = result.layout_details || [];

      if (mode === 'table') {
        filteredDetails = filteredDetails.filter((d) =>
          d.type?.toLowerCase().includes('table')
        );
      } else if (mode === 'formula') {
        filteredDetails = filteredDetails.filter((d) =>
          d.type?.toLowerCase().includes('formula') || d.type?.toLowerCase().includes('equation')
        );
      }

      outputSuccess({
        mode,
        md_results: result.md_results,
        layout_details: filteredDetails,
        usage: result.usage,
        data_info: result.data_info,
        ...(visualize && result.layout_visualization
          ? { layout_visualization: result.layout_visualization }
          : {}),
      });
    }
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(error instanceof ZaiError ? error.exitCode : 1);
  }
}

export const OCR_HELP = `
OCR Command - Extract text from images and PDFs via layout parsing

Usage: zai-tools ocr <file> [options]

Arguments:
  <file>    Image (JPG, PNG) or PDF file path, or URL

Options:
  --mode <mode>     Extraction mode: general, table, formula, handwriting (default: general)
  --pages <range>   Page range for PDFs: "1-5" or "3" (default: all pages)
  --visualize       Include layout visualization in response (json/pretty mode only)

Limits:
  Images: ≤5MB (JPG, PNG)
  PDFs:   ≤50MB

Examples:
  zai-tools ocr ./document.png
  zai-tools ocr ./report.pdf --mode table
  zai-tools ocr ./report.pdf --pages 1-5 --mode formula
  zai-tools ocr https://example.com/image.png
`.trim();
