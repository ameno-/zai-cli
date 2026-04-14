import * as vision from './commands/vision.js';
import { search, SEARCH_HELP } from './commands/search.js';
import { read, READ_HELP } from './commands/read.js';
import { repoSearch, repoTree, repoRead, REPO_HELP } from './commands/repo.js';
import { listTools, showTool, callTool, TOOLS_HELP, CALL_HELP } from './commands/tools.js';
import { doctor, DOCTOR_HELP } from './commands/doctor.js';
import { runCodeFile, evalCode, printInterfaces, printPromptTemplate, CODE_HELP } from './commands/code.js';
import { outputError, setOutputMode, initAutoOutputMode, isRobotMode, getOutputMode } from './lib/output.js';
import { formatErrorOutput, ZaiError } from './lib/errors.js';
import { VISION_MODELS, TEXT_MODELS, IMAGE_MODELS } from './lib/models.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { version: VERSION } = require('../package.json') as { version: string };

let globalModel: string | undefined;

export function getGlobalModel(): string | undefined {
  return globalModel;
}

const MAIN_HELP = `
zai-tools v${VERSION} - CLI for Z.AI MCP services

Usage: zai-tools <command> [args] [options]

Commands:
  vision     Image and video analysis (MCP)
  search     Real-time web search
  read       Fetch and parse web pages
  repo       GitHub repository exploration
  tools      List available MCP tools
  tool       Show a tool schema
  call       Call a tool directly
  doctor     Environment + connectivity checks
  code       Execute TypeScript tool chains (Code Mode)
  auth       API key status and validation
  config     View and set configuration defaults
  ocr        OCR via layout parsing (glm-ocr)
  text       LLM text chat completions
  image      AI image generation
  tokenize   Token counting
  skill      Browse and run skill definitions

Global Options:
  --output-format <data|json|pretty>  Output mode (default: data)
  --json, -j                          Shorthand for --output-format json
  --model, -m <model>                 Override model for this call

Help:
  zai-tools --help
  zai-tools <command> --help
`.trim();

function compactJsonHelp(): string {
  return JSON.stringify({
    name: 'zai-tools',
    v: VERSION,
    commands: [
      'vision', 'search', 'read', 'repo', 'tools', 'tool', 'call',
      'doctor', 'code', 'auth', 'config', 'ocr', 'text', 'image',
      'tokenize', 'skill',
    ],
    models: {
      vision: [...VISION_MODELS],
      text: [...TEXT_MODELS],
      image: [...IMAGE_MODELS],
    },
    env: ['Z_AI_API_KEY', 'ZAI_API_KEY', 'Z_AI_MODE'],
    flags: ['--json', '--model', '--output-format'],
  });
}

function parseArgs(args: string[]): { flags: Record<string, string | boolean>; positional: string[] } {
  const flags: Record<string, string | boolean> = {};
  const positional: string[] = [];

  let i = 0;
  while (i < args.length) {
    const arg = args[i];

    if (arg.startsWith('--')) {
      const key = arg.slice(2);

      if (key.startsWith('no-')) {
        flags[key.slice(3)] = false;
        flags[key] = true;
        i++;
        continue;
      }

      const nextArg = args[i + 1];
      if (nextArg && !nextArg.startsWith('-')) {
        flags[key] = nextArg;
        i += 2;
      } else {
        flags[key] = true;
        i++;
      }
    } else if (arg.startsWith('-') && arg.length === 2) {
      const key = arg.slice(1);
      const nextArg = args[i + 1];
      if (nextArg && !nextArg.startsWith('-')) {
        flags[key] = nextArg;
        i += 2;
      } else {
        flags[key] = true;
        i++;
      }
    } else {
      positional.push(arg);
      i++;
    }
  }

  return { flags, positional };
}

function extractGlobalOptions(args: string[]): {
  outputFormat?: string;
  model?: string;
  rest: string[];
  explicitFormat: boolean;
} {
  const rest: string[] = [];
  let outputFormat: string | undefined;
  let model: string | undefined;
  let explicitFormat = false;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--output-format' || arg === '-O') {
      outputFormat = args[i + 1];
      explicitFormat = true;
      i += 1;
      continue;
    }
    if (arg === '--json' || arg === '-j') {
      // --json with a value that starts with '{' or '[' is a subcommand argument
      // (e.g., 'call --json {...}'); pass it through. Otherwise it's the output format flag.
      const next = args[i + 1];
      if (next && (next.startsWith('{') || next.startsWith('['))) {
        // Pass through to subcommand
        rest.push(arg, next);
        i += 1;
        continue;
      }
      outputFormat = 'json';
      explicitFormat = true;
      continue;
    }
    if (arg === '--model' || arg === '-m') {
      model = args[i + 1];
      i += 1;
      continue;
    }
    rest.push(arg);
  }

  return { outputFormat, model, rest, explicitFormat };
}

function applyOutputMode(mode?: string): void {
  if (!mode) return;
  if (mode === 'data' || mode === 'json' || mode === 'pretty') {
    setOutputMode(mode);
    return;
  }
  outputError(`Invalid output format: ${mode}`, 'INVALID_ARGS', 'Use data, json, or pretty', 2);
}

async function handleVision(args: string[], model?: string): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || positional.length === 0) {
    console.log(vision.VISION_HELP);
    return;
  }

  const command = positional[0];
  const source = positional[1];
  const prompt = positional[2];

  switch (command) {
    case 'analyze':
      if (!source) {
        outputError('Missing image source', 'INVALID_ARGS', 'Usage: zai-tools vision analyze <image> [prompt]', 2);
      }
      await vision.analyze(source, prompt, model);
      break;

    case 'ui-to-code':
      if (!source) {
        outputError('Missing image source', 'INVALID_ARGS', 'Usage: zai-tools vision ui-to-code <image> [prompt]', 2);
      }
      const outputType = (flags.output as string) || 'code';
      await vision.uiToCode(source, prompt, outputType as 'code' | 'prompt' | 'spec' | 'description', model);
      break;

    case 'extract-text':
      if (!source) {
        outputError('Missing image source', 'INVALID_ARGS', 'Usage: zai-tools vision extract-text <image> [prompt] [--language <lang>]', 2);
      }
      await vision.extractText(source, prompt, flags.language as string, model);
      break;

    case 'diagnose-error':
      if (!source) {
        outputError('Missing image source', 'INVALID_ARGS', 'Usage: zai-tools vision diagnose-error <image> [prompt] [--context <ctx>]', 2);
      }
      await vision.diagnoseError(source, prompt, flags.context as string, model);
      break;

    case 'diagram':
      if (!source) {
        outputError('Missing image source', 'INVALID_ARGS', 'Usage: zai-tools vision diagram <image> [prompt] [--type <type>]', 2);
      }
      await vision.diagram(source, prompt, flags.type as string, model);
      break;

    case 'chart':
      if (!source) {
        outputError('Missing image source', 'INVALID_ARGS', 'Usage: zai-tools vision chart <image> [prompt] [--focus <focus>]', 2);
      }
      await vision.chart(source, prompt, flags.focus as string, model);
      break;

    case 'diff':
      const actual = positional[2];
      const diffPrompt = positional[3];
      if (!source || !actual) {
        outputError('Missing image sources', 'INVALID_ARGS', 'Usage: zai-tools vision diff <expected> <actual> [prompt]', 2);
      }
      await vision.diff(source, actual, diffPrompt, model);
      break;

    case 'video':
      if (!source) {
        outputError('Missing video source', 'INVALID_ARGS', 'Usage: zai-tools vision video <video> [prompt]', 2);
      }
      await vision.video(source, prompt, model);
      break;

    case 'prompt-gen':
      if (!source) {
        outputError('Missing image source', 'INVALID_ARGS', 'Usage: zai-tools vision prompt-gen <image> [--output image|video]', 2);
      }
      await vision.promptGen(source, (flags.output as string) || 'image', model);
      break;

    case 'ground':
      if (!source) {
        outputError('Missing image source', 'INVALID_ARGS', 'Usage: zai-tools vision ground <image> <target> [prompt]', 2);
      }
      if (!prompt) {
        outputError('Missing target to locate', 'INVALID_ARGS', 'Usage: zai-tools vision ground <image> <target> [prompt]', 2);
      }
      await vision.ground(source, prompt, positional[3], model);
      break;

    default:
      outputError(`Unknown vision command: ${command}`, 'INVALID_ARGS', 'Run "zai-tools vision --help" for available commands', 2);
  }
}

async function handleSearch(args: string[]): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || positional.length === 0) {
    console.log(SEARCH_HELP);
    return;
  }

  const query = positional.join(' ');

  await search(query, {
    count: flags.count ? parseInt(flags.count as string, 10) : undefined,
    domain: flags.domain as string,
    recency: flags.recency as 'oneDay' | 'oneWeek' | 'oneMonth' | 'oneYear' | 'noLimit',
    contentSize: flags['content-size'] as 'medium' | 'high',
    location: flags.location as 'cn' | 'us',
  });
}

async function handleRead(args: string[]): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || positional.length === 0) {
    console.log(READ_HELP);
    return;
  }

  const url = positional[0];

  await read(url, {
    format: flags.format as 'markdown' | 'text',
    noImages: flags['no-images'] === true,
    noCache: flags['no-cache'] === true,
    withLinks: flags['with-links'] === true,
    timeout: flags.timeout ? parseInt(flags.timeout as string, 10) : undefined,
    noGfm: flags['no-gfm'] === true,
    keepImgDataUrl: flags['keep-img-data-url'] === true,
    withImagesSummary: flags['with-images-summary'] === true,
  });
}

async function handleRepo(args: string[]): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || positional.length === 0) {
    console.log(REPO_HELP);
    return;
  }

  const command = positional[0];
  const repo = positional[1];

  switch (command) {
    case 'search':
      const query = positional.slice(2).join(' ');
      if (!repo || !query) {
        outputError('Missing repo or query', 'INVALID_ARGS', 'Usage: zai-tools repo search <owner/repo> <query>', 2);
      }
      await repoSearch(repo, query, {
        language: flags.language as 'en' | 'zh',
      });
      break;

    case 'tree':
      if (!repo) {
        outputError('Missing repo', 'INVALID_ARGS', 'Usage: zai-tools repo tree <owner/repo>', 2);
      }
      await repoTree(repo, {
        path: flags.path as string,
        depth: flags.depth ? parseInt(flags.depth as string, 10) : undefined,
      });
      break;

    case 'read':
      const path = positional[2];
      if (!repo || !path) {
        outputError('Missing repo or path', 'INVALID_ARGS', 'Usage: zai-tools repo read <owner/repo> <path>', 2);
      }
      await repoRead(repo, path);
      break;

    default:
      outputError(`Unknown repo command: ${command}`, 'INVALID_ARGS', 'Run "zai-tools repo --help" for available commands', 2);
  }
}

async function handleTools(args: string[]): Promise<void> {
  const { flags } = parseArgs(args);

  if (flags.help || flags.h) {
    console.log(TOOLS_HELP);
    return;
  }

  await listTools({
    filter: flags.filter as string,
    full: flags.full === true,
    typescript: flags.typescript === true || flags.ts === true,
    enableVision: flags.vision !== false,
  });
}

async function handleTool(args: string[]): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || positional.length === 0) {
    console.log(TOOLS_HELP);
    return;
  }

  await showTool(positional[0], { enableVision: flags.vision !== false });
}

async function handleCall(args: string[]): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || positional.length === 0) {
    console.log(CALL_HELP);
    return;
  }

  await callTool(positional[0], {
    json: flags.json as string,
    file: flags.file as string,
    stdin: flags.stdin === true,
    dryRun: flags['dry-run'] === true,
    enableVision: flags.vision !== false,
  });
}

async function handleDoctor(args: string[]): Promise<void> {
  const { flags } = parseArgs(args);

  if (flags.help || flags.h) {
    console.log(DOCTOR_HELP);
    return;
  }

  await doctor({
    noTools: flags['no-tools'] === true,
    enableVision: flags.vision !== false,
  });
}

async function handleCode(args: string[]): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || positional.length === 0) {
    console.log(CODE_HELP);
    return;
  }

  const command = positional[0];
  const timeout = flags.timeout ? parseInt(flags.timeout as string, 10) : undefined;
  const includeLogs = flags.logs === true;

  switch (command) {
    case 'run': {
      const filePath = positional[1];
      if (!filePath) {
        outputError('Missing code file', 'INVALID_ARGS', 'Usage: zai-tools code run <file>', 2);
      }
      await runCodeFile(filePath, { timeout, includeLogs });
      break;
    }
    case 'eval': {
      const code = positional.slice(1).join(' ');
      if (!code) {
        outputError('Missing code string', 'INVALID_ARGS', 'Usage: zai-tools code eval <code>', 2);
      }
      await evalCode(code, { timeout, includeLogs });
      break;
    }
    case 'interfaces':
      await printInterfaces();
      break;
    case 'prompt':
      printPromptTemplate();
      break;
    default:
      outputError(`Unknown code command: ${command}`, 'INVALID_ARGS', 'Run "zai-tools code --help" for available commands', 2);
  }
}

export async function main(args: string[]): Promise<void> {
  const cleanArgs = args[0]?.includes('node') || args[0]?.includes('zai-tools')
    ? args.slice(2)
    : args;

  const { outputFormat, model, rest, explicitFormat } = extractGlobalOptions(cleanArgs);
  applyOutputMode(outputFormat);

  if (!explicitFormat) {
    initAutoOutputMode();
  }

  globalModel = model;

  if (rest.length === 0 || rest[0] === '--help' || rest[0] === '-h') {
    if (isRobotMode()) {
      console.log(compactJsonHelp());
    } else {
      console.log(MAIN_HELP);
    }
    return;
  }

  if (rest[0] === '--version' || rest[0] === '-v') {
    if (isRobotMode()) {
      console.log(JSON.stringify({ version: VERSION }));
    } else {
      console.log(VERSION);
    }
    return;
  }

  const command = rest[0];
  const commandArgs = rest.slice(1);

  try {
    switch (command) {
      case 'vision':
        await handleVision(commandArgs, model);
        break;
      case 'search':
        await handleSearch(commandArgs);
        break;
      case 'read':
        await handleRead(commandArgs);
        break;
      case 'repo':
        await handleRepo(commandArgs);
        break;
      case 'tools':
        await handleTools(commandArgs);
        break;
      case 'tool':
        await handleTool(commandArgs);
        break;
      case 'call':
        await handleCall(commandArgs);
        break;
      case 'doctor':
        await handleDoctor(commandArgs);
        break;
      case 'code':
        await handleCode(commandArgs);
        break;
      case 'auth': {
        const { handleAuth } = await import('./commands/auth.js');
        await handleAuth(commandArgs, parseArgs);
        break;
      }
      case 'config': {
        const { handleConfig } = await import('./commands/config-cmd.js');
        await handleConfig(commandArgs, parseArgs);
        break;
      }
      case 'ocr': {
        const { handleOcr } = await import('./commands/ocr.js');
        await handleOcr(commandArgs, parseArgs);
        break;
      }
      case 'text': {
        const { handleText } = await import('./commands/text.js');
        await handleText(commandArgs, parseArgs, model);
        break;
      }
      case 'image': {
        const { handleImage } = await import('./commands/image.js');
        await handleImage(commandArgs, parseArgs, model);
        break;
      }
      case 'tokenize': {
        const { handleTokenize } = await import('./commands/tokenize.js');
        await handleTokenize(commandArgs, parseArgs, model);
        break;
      }
      case 'skill': {
        const { handleSkill } = await import('./commands/skill.js');
        await handleSkill(commandArgs, parseArgs);
        break;
      }
      default:
        outputError(`Unknown command: ${command}`, 'INVALID_ARGS', 'Run "zai-tools --help" for available commands', 2);
    }
  } catch (err) {
    if (err instanceof ZaiError) {
      console.error(formatErrorOutput(err));
      process.exit(err.exitCode);
    }
    throw err;
  }
}

main(process.argv)
  .then(() => process.exit(0))
  .catch((error) => {
    const exitCode = error instanceof ZaiError ? error.exitCode : 1;
    console.error(JSON.stringify({
      success: false,
      error: error.message,
      code: error instanceof ZaiError ? error.code : 'FATAL_ERROR',
      exitCode,
    }, null, 2));
    process.exit(exitCode);
  });
