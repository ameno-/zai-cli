/**
 * Skill command — browse and run bundled skill definitions
 */

import { spawnSync } from 'node:child_process';
import { outputSuccess, outputError, getOutputMode } from '../lib/output.js';
import { formatErrorOutput } from '../lib/errors.js';

type ParseArgsFn = (args: string[]) => { flags: Record<string, string | boolean>; positional: string[] };

interface SkillStep {
  description: string;
  command: string;
  notes?: string;
}

interface SkillDefinition {
  name: string;
  type: 'native' | 'pipeline';
  description: string;
  category: 'ocr' | 'vision' | 'text' | 'image' | 'pipeline';
  command?: string;
  args?: string[];
  steps?: SkillStep[];
  triggers?: string[];
  models?: string[];
  input_types?: string[];
}

const SKILLS: SkillDefinition[] = [
  // ── OCR native skills ──
  {
    name: 'ocr-general',
    type: 'native',
    description: 'Extract all text from an image or PDF using layout parsing.',
    category: 'ocr',
    command: 'ocr',
    args: [],
    triggers: ['extract text', 'ocr', 'read document', 'parse pdf'],
    models: ['glm-ocr'],
    input_types: ['.jpg', '.jpeg', '.png', '.pdf'],
  },
  {
    name: 'ocr-table',
    type: 'native',
    description: 'Extract tables from an image or PDF, returned as structured markdown.',
    category: 'ocr',
    command: 'ocr',
    args: ['--mode', 'table'],
    triggers: ['extract table', 'parse table', 'table ocr'],
    models: ['glm-ocr'],
    input_types: ['.jpg', '.jpeg', '.png', '.pdf'],
  },
  {
    name: 'ocr-formula',
    type: 'native',
    description: 'Extract mathematical formulas and equations as LaTeX from an image or PDF.',
    category: 'ocr',
    command: 'ocr',
    args: ['--mode', 'formula'],
    triggers: ['extract formula', 'latex ocr', 'math ocr', 'equation extraction'],
    models: ['glm-ocr'],
    input_types: ['.jpg', '.jpeg', '.png', '.pdf'],
  },
  {
    name: 'ocr-handwriting',
    type: 'native',
    description: 'Transcribe handwritten text from an image or scanned document.',
    category: 'ocr',
    command: 'ocr',
    args: ['--mode', 'handwriting'],
    triggers: ['handwriting recognition', 'transcribe handwriting', 'handwritten ocr'],
    models: ['glm-ocr'],
    input_types: ['.jpg', '.jpeg', '.png', '.pdf'],
  },

  // ── Vision native skills ──
  {
    name: 'vision-analyze',
    type: 'native',
    description: 'General image analysis — describe, interpret, or answer questions about an image.',
    category: 'vision',
    command: 'vision analyze',
    args: [],
    triggers: ['analyze image', 'describe image', 'what is in this image'],
    models: ['glm-4.6v', 'glm-5v-turbo', 'glm-4.6v-flashx'],
    input_types: ['.jpg', '.jpeg', '.png'],
  },
  {
    name: 'vision-prompt-gen',
    type: 'native',
    description: 'Generate an image/video generation prompt from an existing image.',
    category: 'vision',
    command: 'vision prompt-gen',
    args: [],
    triggers: ['generate prompt', 'image to prompt', 'describe for generation'],
    models: ['glm-4.6v', 'glm-5v-turbo'],
    input_types: ['.jpg', '.jpeg', '.png'],
  },
  {
    name: 'vision-ground',
    type: 'native',
    description: 'Locate UI elements in an image with bounding box coordinates (0–1000 scale).',
    category: 'vision',
    command: 'vision ground',
    args: [],
    triggers: ['locate element', 'find button', 'ground element', 'bounding box'],
    models: ['glm-4.6v', 'glm-5v-turbo'],
    input_types: ['.jpg', '.jpeg', '.png'],
  },

  // ── Image native skills ──
  {
    name: 'image-gen',
    type: 'native',
    description: 'Generate a high-quality image from a text prompt.',
    category: 'image',
    command: 'image',
    args: [],
    triggers: ['generate image', 'create image', 'text to image', 'image generation'],
    models: ['glm-image', 'cogview-4'],
    input_types: [],
  },

  // ── Text native skills ──
  {
    name: 'text-chat',
    type: 'native',
    description: 'General LLM text chat — send a prompt and get a response.',
    category: 'text',
    command: 'text',
    args: [],
    triggers: ['chat', 'ask', 'query llm', 'text completion'],
    models: ['glm-5.1', 'glm-5', 'glm-5-turbo', 'glm-4.7'],
    input_types: [],
  },
  {
    name: 'doc-writing',
    type: 'native',
    description: 'Technical documentation writing assistant with expert tone.',
    category: 'text',
    command: 'text',
    args: [
      '--system',
      'You are an expert technical writer. Write clear, concise, well-structured documentation. Use markdown formatting, include examples, and follow best practices for developer docs.',
    ],
    triggers: ['write docs', 'documentation', 'technical writing', 'readme'],
    models: ['glm-5.1', 'glm-5'],
    input_types: [],
  },
  {
    name: 'resume-screen',
    type: 'native',
    description: 'Screen resumes against a job description and score candidates.',
    category: 'text',
    command: 'text',
    args: [
      '--system',
      'You are a senior recruiting expert. Evaluate resumes against job requirements. Score the candidate 0-100, list strengths and gaps, and recommend whether to proceed to interview.',
    ],
    triggers: ['screen resume', 'evaluate candidate', 'hiring', 'job application review'],
    models: ['glm-5.1', 'glm-5'],
    input_types: [],
  },

  // ── Pipeline skills ──
  {
    name: 'prd-to-app',
    type: 'pipeline',
    description: 'Transform a product requirements document or wireframe into a full application scaffold.',
    category: 'pipeline',
    steps: [
      {
        description: 'Analyze wireframe or mockup image(s)',
        command: 'zai-tools vision analyze <wireframe.png> "Describe the UI layout, components, and user flows."',
        notes: 'Use one command per wireframe. Capture component names and navigation.',
      },
      {
        description: 'OCR the PRD document if it is a PDF or image',
        command: 'zai-tools ocr <prd.pdf> --mode general',
        notes: 'Skip if PRD is plain text.',
      },
      {
        description: 'Generate component architecture',
        command: 'zai-tools text "Based on the wireframe analysis and PRD, design a component architecture for a React/TypeScript app. List all components, props, and state."',
        notes: 'Pipe in wireframe analysis and PRD text as context.',
      },
      {
        description: 'Design the API layer',
        command: 'zai-tools text "Design REST API endpoints for this application. Include routes, request/response shapes, and auth requirements."',
      },
      {
        description: 'Generate data models',
        command: 'zai-tools text "Create TypeScript interfaces and database schema (Prisma or SQL) for the data models."',
      },
      {
        description: 'Generate frontend code',
        command: 'zai-tools text "Implement the React components with TypeScript. Include state management, API calls, and styling." --model glm-5',
        notes: 'Consider generating one component at a time for complex UIs.',
      },
      {
        description: 'Generate backend code',
        command: 'zai-tools text "Implement the API routes with Node.js/Express or equivalent. Include validation and error handling." --model glm-5',
      },
      {
        description: 'Generate deployment config',
        command: 'zai-tools text "Create a Dockerfile, docker-compose.yml, and CI/CD pipeline config (GitHub Actions) for this application."',
      },
    ],
    triggers: ['prd to app', 'wireframe to code', 'requirements to application', 'build from spec'],
  },
  {
    name: 'pdf-to-ppt',
    type: 'pipeline',
    description: 'Convert a PDF document into an HTML presentation (slide deck).',
    category: 'pipeline',
    steps: [
      {
        description: 'Extract all text from the PDF',
        command: 'zai-tools ocr <document.pdf> --mode general',
        notes: 'For large PDFs, process in page ranges: --pages 1-10, --pages 11-20, etc.',
      },
      {
        description: 'Analyze key charts or diagrams in the PDF',
        command: 'zai-tools vision analyze <chart.png> "Summarize the key insight from this chart for a slide."',
        notes: 'Run for each significant visual in the document.',
      },
      {
        description: 'Structure content into a slide outline',
        command: 'zai-tools text "Based on this document, create a presentation outline with 8-12 slides. For each slide: title, 3-5 bullet points, speaker notes."',
        notes: 'Include the OCR output and chart summaries as context.',
      },
      {
        description: 'Generate the HTML slide deck',
        command: 'zai-tools text "Create a complete single-file HTML presentation using Reveal.js. Include all slides with content, speaker notes, and professional styling." --model glm-5',
      },
    ],
    triggers: ['pdf to slides', 'pdf to presentation', 'document to ppt', 'create slides'],
  },
  {
    name: 'pdf-to-web',
    type: 'pipeline',
    description: 'Convert a PDF document into a single-page website.',
    category: 'pipeline',
    steps: [
      {
        description: 'Extract all text and structure from the PDF',
        command: 'zai-tools ocr <document.pdf> --mode general',
        notes: 'Captures headings, paragraphs, tables, and lists.',
      },
      {
        description: 'Analyze key images or charts in the document',
        command: 'zai-tools vision analyze <figure.png> "Describe this figure for a web page caption."',
        notes: 'Run for each figure worth displaying on the web page.',
      },
      {
        description: 'Generate the single-page website',
        command: 'zai-tools text "Convert this document into a complete single-page HTML website. Include: navigation, sections for each major topic, responsive design with Tailwind CSS, and all content from the document." --model glm-5',
        notes: 'Include the full OCR output and image descriptions as context.',
      },
    ],
    triggers: ['pdf to web', 'document to website', 'pdf to html', 'publish document'],
  },
  {
    name: 'web-replication',
    type: 'pipeline',
    description: 'Replicate a web page or UI from screenshots.',
    category: 'pipeline',
    steps: [
      {
        description: 'Analyze the target UI screenshot(s)',
        command: 'zai-tools vision ui-to-code <screenshot.png> "Identify all UI components, layout structure, colors, typography, and spacing." --output spec',
        notes: 'Capture desktop and mobile screenshots separately if needed.',
      },
      {
        description: 'Identify the tech stack from visual cues',
        command: 'zai-tools vision analyze <screenshot.png> "What frontend framework and component library does this UI most likely use? Identify from visual patterns."',
      },
      {
        description: 'Generate the HTML/CSS structure',
        command: 'zai-tools text "Create the semantic HTML and CSS (Tailwind or vanilla) that replicates this UI layout exactly. Match colors, spacing, and typography." --model glm-5',
        notes: 'Include the spec and stack analysis as context.',
      },
      {
        description: 'Add interactivity and JavaScript',
        command: 'zai-tools text "Add JavaScript for all interactive elements in the UI: dropdowns, modals, animations, form validation, and API calls." --model glm-5',
      },
    ],
    triggers: ['replicate website', 'clone ui', 'screenshot to code', 'copy design'],
  },
];

function findSkill(name: string): SkillDefinition | undefined {
  return SKILLS.find((s) => s.name === name);
}

function listSkills(filter?: string): void {
  let skills = SKILLS;
  if (filter) {
    const lower = filter.toLowerCase();
    skills = SKILLS.filter(
      (s) =>
        s.name.includes(lower) ||
        s.category.includes(lower) ||
        s.description.toLowerCase().includes(lower) ||
        s.triggers?.some((t) => t.includes(lower))
    );
  }

  const summary = skills.map(({ name, type, description, category }) => ({
    name,
    type,
    category,
    description,
  }));

  if (getOutputMode() === 'data') {
    for (const s of summary) {
      console.log(`${s.name.padEnd(22)} [${s.category}] ${s.description}`);
    }
  } else {
    outputSuccess(summary);
  }
}

function showSkill(name: string): void {
  const skill = findSkill(name);
  if (!skill) {
    outputError(`Unknown skill: "${name}"`, 'NOT_FOUND', 'Run "zai-tools skill list" to see available skills', 4);
    return;
  }
  if (getOutputMode() === 'data') {
    console.log(JSON.stringify(skill, null, 2));
  } else {
    outputSuccess(skill);
  }
}

function runSkill(name: string, userArgs: string[]): void {
  const skill = findSkill(name);
  if (!skill) {
    outputError(`Unknown skill: "${name}"`, 'NOT_FOUND', 'Run "zai-tools skill list" to see available skills', 4);
    return;
  }

  if (skill.type === 'pipeline') {
    // Pipeline skills: print steps for the agent to orchestrate
    console.log(`# ${skill.name} — ${skill.description}\n`);
    if (skill.steps) {
      for (let i = 0; i < skill.steps.length; i++) {
        const step = skill.steps[i];
        console.log(`## Step ${i + 1}: ${step.description}`);
        console.log(`  ${step.command}`);
        if (step.notes) console.log(`  Note: ${step.notes}`);
        console.log('');
      }
    }
    return;
  }

  // Native skill: build the CLI command and run it
  const commandParts = (skill.command || '').split(' ');
  const fullArgs = [...commandParts, ...(skill.args || []), ...userArgs];

  const cliEntry = process.argv[1];
  const result = spawnSync(process.execPath, [cliEntry, ...fullArgs], {
    stdio: 'inherit',
    env: process.env,
  });

  process.exit(result.status ?? 0);
}

export async function handleSkill(args: string[], parseArgs: ParseArgsFn): Promise<void> {
  const { flags, positional } = parseArgs(args);

  if (flags.help || flags.h || positional.length === 0) {
    console.log(SKILL_HELP);
    return;
  }

  const subcommand = positional[0];

  try {
    switch (subcommand) {
      case 'list':
        listSkills(flags.filter as string | undefined);
        break;

      case 'show': {
        const name = positional[1];
        if (!name) {
          outputError('Missing skill name', 'INVALID_ARGS', 'Usage: zai-tools skill show <name>', 2);
          return;
        }
        showSkill(name);
        break;
      }

      case 'run': {
        const name = positional[1];
        if (!name) {
          outputError('Missing skill name', 'INVALID_ARGS', 'Usage: zai-tools skill run <name> [args...]', 2);
          return;
        }
        runSkill(name, positional.slice(2));
        break;
      }

      default:
        outputError(
          `Unknown skill subcommand: "${subcommand}"`,
          'INVALID_ARGS',
          'Run "zai-tools skill --help" for available subcommands',
          2
        );
    }
  } catch (error) {
    console.error(formatErrorOutput(error));
    process.exit(1);
  }
}

export const SKILL_HELP = `
Skill Command - Browse and run bundled skill definitions

Usage: zai-tools skill <subcommand> [options]

Subcommands:
  list [--filter <keyword>]   List all skills (optionally filtered by keyword or category)
  show <name>                 Show full skill definition as JSON
  run <name> [args...]        Run a native skill with args, or print pipeline steps

Skill Categories:
  ocr        OCR extraction skills (general, table, formula, handwriting)
  vision     Image analysis skills (analyze, prompt-gen, ground)
  image      Image generation skills
  text       LLM text skills (chat, doc-writing, resume-screen)
  pipeline   Multi-step workflow skills (prd-to-app, pdf-to-ppt, pdf-to-web, web-replication)

Examples:
  zai-tools skill list
  zai-tools skill list --filter ocr
  zai-tools skill show ocr-table
  zai-tools skill show prd-to-app
  zai-tools skill run ocr-general ./document.pdf
  zai-tools skill run image-gen "A futuristic skyline"
  zai-tools skill run text-chat "Explain async/await"
`.trim();
