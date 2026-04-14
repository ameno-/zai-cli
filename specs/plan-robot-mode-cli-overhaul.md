# Plan: Robot Mode CLI Overhaul

## Overview
task: Overhaul zai-cli with robot mode (agent-optimized output), new commands (ocr, text, image, tokenize, auth, config), GLM 5 model support, config file for model defaults, and a skill system bridging GLM-skills into CLI-native workflows.
type: feature
complexity: complex

## Objective
When complete, zai-cli will be a best-in-class agent-facing CLI for the entire Z.AI API surface. An AI agent can auto-detect JSON output, select models per-call, use dedicated OCR/text/image endpoints, introspect auth and config state, and load skill definitions that teach it to compose CLI primitives into complex pipelines.

## Research Notes

### Codebase patterns
- All commands live in `src/commands/<name>.ts` and export an async handler + `HELP` constant
- Commands use `silenceConsole()` / `restoreConsole()` to suppress UTCP SDK noise
- MCP tools go through `ZaiMcpClient` → `UtcpClient` → MCP servers
- Direct API calls go through `ZaiApiClient` with `request<T>()` helper + retry
- Output: `outputSuccess(data)` for success, `outputError(msg, code, help)` for errors
- `outputSuccess` in `data` mode prints raw strings or compact JSON; in `json`/`pretty` mode wraps in `{success, data, timestamp}`
- All commands call `process.exit(1)` on error — no exit code differentiation
- `parseArgs` in index.ts handles `--flag value` and `--no-flag` patterns
- `extractGlobalOptions` pulls `--output-format` / `-O` before routing
- Tests: Node.js built-in test runner (`node --test`), spawn CLI process, parse stdout/stderr

### MCP vision server internals (from @z_ai/mcp-server source)
- `environment.js` reads `Z_AI_VISION_MODEL` env var, defaults to `glm-4.6v`
- `chat-service.js` passes `model: visionConfig.model` into `/chat/completions`
- All 8 vision tools share the same model — differentiation is in prompts only
- Model is fully swappable: any VLM model ID works (glm-5v-turbo, glm-4.6v, etc.)
- `ZAI_API_KEY` fallback already exists in the MCP server

### Z.AI API surface (from docs research)
- `/chat/completions` — all LLM and VLM models, model field selectable
- `/layout_parsing` — glm-ocr only, dedicated OCR endpoint
- `/images/generations` — glm-image / cogview-4
- `/tokenizer` — token counting, accepts model field
- `/web_search` — fixed search-prime engine
- `/reader` — web content parser, no model
- MCP servers (zread, web_reader, web_search) — HTTP MCP wrappers around the above

### Model catalog
**Vision (VLM) — for vision commands, model selectable:**
- `glm-5v-turbo` (200K context, latest)
- `glm-4.6v` (128K, current default)
- `glm-4.6v-flashx` (128K, lightweight)
- `glm-4.5v` (64K)
- `glm-4.6v-flash` (128K, free tier)

**Text (LLM) — for text command, model selectable:**
- `glm-5.1` (200K, flagship)
- `glm-5` (200K, agentic)
- `glm-5-turbo` (200K, balanced)
- `glm-4.7` (200K, SOTA general)
- `glm-4.6` (200K)

**Image — for image command:**
- `glm-image` (default, HD)
- `cogview-4`

**Fixed-model endpoints:**
- `glm-ocr` — layout_parsing only
- `search-prime` — web_search only

## Relevant Files

### Existing files to modify
- `src/lib/output.ts` — TTY detection, --json alias, exit code integration
- `src/lib/errors.ts` — exitCode property on each error class
- `src/lib/config.ts` — user config file loading, model override merging, model constants
- `src/lib/api-client.ts` — new API methods: layoutParsing, imageGeneration, tokenize, textChat
- `src/lib/mcp-config.ts` — pass --model override as Z_AI_VISION_MODEL env to MCP server
- `src/lib/mcp-client.ts` — add prompt-gen and grounding tool methods (if MCP server has them) or mark as direct-API
- `src/lib/image.ts` — add PDF file support for OCR (validation, base64 encoding)
- `src/lib/index.ts` — export new modules
- `src/index.ts` — new global flags, new command routing, compact help, TTY detection, exit codes
- `src/commands/vision.ts` — prompt-gen and ground subcommands, --model flag passthrough
- `tests/cli.test.js` — tests for new commands, robot mode, exit codes
- `tests/output.test.js` — TTY detection tests
- `tests/errors.test.js` — exitCode tests
- `skills/zai-cli/SKILL.md` — update with new commands
- `skills/zai-cli/references/advanced.md` — update with new features

### New files to create
- `src/lib/user-config.ts` — ~/.config/zai/config.json read/write/validate
- `src/lib/models.ts` — model constants, validation, categorization
- `src/commands/auth.ts` — auth status / auth check
- `src/commands/config-cmd.ts` — config show / get / set
- `src/commands/ocr.ts` — layout_parsing OCR
- `src/commands/text.ts` — chat/completions for LLMs
- `src/commands/image.ts` — image generation
- `src/commands/tokenize.ts` — token counting
- `src/commands/skill.ts` — skill list / show / run
- `src/skills/` — skill definition JSON files (bundled in package)
- `tests/robot-mode.test.js` — robot mode integration tests
- `tests/config.test.js` — user config tests

## Approach

Nine phases, each independently testable. Phases 1-2 are foundational (everything else depends on them). Phases 3-8 are independent commands that can be built in any order. Phase 9 (skills) depends on all commands existing.

Each phase: implement → build → test → verify before moving to next.

The `--model` flag is global but context-dependent: for `vision` commands it selects a VLM, for `text` it selects an LLM, for `image` it selects an image model. The `models.ts` module handles validation per-context.

Direct API calls (ocr, text, image, tokenize) bypass the MCP client entirely and use `ZaiApiClient` with new endpoint methods. This avoids MCP overhead for endpoints that don't need tool orchestration.

## Step by Step Tasks

IMPORTANT: Execute every step in order, top to bottom.

---

### Phase 1: Robot Mode Infrastructure

#### 1.1 Create model constants module
Create `src/lib/models.ts`:
- Export `VISION_MODELS` array: `['glm-5v-turbo', 'glm-4.6v', 'glm-4.6v-flashx', 'glm-4.5v', 'glm-4.6v-flash']`
- Export `TEXT_MODELS` array: `['glm-5.1', 'glm-5', 'glm-5-turbo', 'glm-4.7', 'glm-4.6', 'glm-4.5', 'glm-4-32b-0414-128k', 'glm-4.7-flash', 'glm-4.5-flash']`
- Export `IMAGE_MODELS` array: `['glm-image', 'cogview-4']`
- Export `ALL_MODELS` as union
- Export `DEFAULT_VISION_MODEL = 'glm-4.6v'`
- Export `DEFAULT_TEXT_MODEL = 'glm-5.1'`
- Export `DEFAULT_IMAGE_MODEL = 'glm-image'`
- Export `isVisionModel(id)`, `isTextModel(id)`, `isImageModel(id)` validators
- Export `type ModelCategory = 'vision' | 'text' | 'image'`
- Export `validateModel(id, category?)` — returns true if valid for category, or valid for any if no category

#### 1.2 Add exit codes to error classes
Edit `src/lib/errors.ts`:
- Add `exitCode: number` property to `ZaiError` constructor (after `help`)
- Set exit codes per class:
  - `ZaiError` default: `1`
  - `AuthError`: `3`
  - `ValidationError`: `2`
  - `ApiError`: `7` (but `8` if statusCode is 429)
  - `NetworkError`: `5`
  - `TimeoutError`: `6`
  - `FileError`: `4`
- Add new class `NotFoundError extends ZaiError` with exit code `4`, code `'NOT_FOUND'`
- Update `formatErrorOutput` to include `exitCode` in the JSON object

#### 1.3 Add TTY detection and --json alias to output
Edit `src/lib/output.ts`:
- Add `let explicitOutputMode = false` flag
- Update `setOutputMode` to set `explicitOutputMode = true`
- Add `initOutputMode()` function: if `!explicitOutputMode && !process.stdout.isTTY`, call `setOutputMode('json')` but then reset `explicitOutputMode = false` (so it's auto, not explicit)
- Actually simpler: add `let autoDetected = false` and `isRobotMode()` that returns `outputMode === 'json' || outputMode === 'pretty'`
- Update `outputError` to use `error.exitCode` if the error is a ZaiError, otherwise `1`

#### 1.4 Update global option parsing and main help
Edit `src/index.ts`:
- In `extractGlobalOptions`:
  - Add `--json` / `-j` as alias → sets `outputFormat = 'json'`
  - Add `--model` / `-m` → captures model string
  - Return `{ outputFormat, model, rest, explicitFormat }`
- Add `explicitFormat` boolean tracking (true if user passed `--output-format` / `--json` / `-j`)
- After `applyOutputMode`, if `!explicitFormat`, call TTY auto-detection: `if (!process.stdout.isTTY) setOutputMode('json')`
- Store model in a module-level variable or pass through to commands
- Add compact JSON help: when `outputMode` is `json` and user hits help (no args / --help), emit:
  ```json
  {"name":"zai-cli","v":"<VERSION>","commands":["vision","search","read","repo","tools","tool","call","doctor","code","auth","config","ocr","text","image","tokenize","skill"],"models":{"vision":["glm-5v-turbo","glm-4.6v","glm-4.6v-flashx","glm-4.5v"],"text":["glm-5.1","glm-5","glm-5-turbo","glm-4.7","glm-4.6"],"image":["glm-image","cogview-4"]},"env":["Z_AI_API_KEY","ZAI_API_KEY","Z_AI_MODE"],"flags":["--json","--model","--output-format"]}
  ```
- Keep existing human help for TTY mode, but add new commands to the list
- Update all `process.exit(1)` calls in command handlers to use the error's exit code
- Add model to the `switch` routing — pass it into command handlers that need it

#### 1.5 Build and test Phase 1
- Run `npm run build` in `packages/zai-cli`
- Run `npm test`
- Manual verification:
  - `echo '{}' | node bin/zai-cli.js --help` → should output compact JSON (piped = non-TTY)
  - `node bin/zai-cli.js --help` → should output human help (TTY)
  - `node bin/zai-cli.js --json --help` → compact JSON
  - `node bin/zai-cli.js unknown 2>/dev/null; echo $?` → exit code 2 (invalid args)

---

### Phase 2: Config System

#### 2.1 Create user config module
Create `src/lib/user-config.ts`:
- `CONFIG_DIR = path.join(os.homedir(), '.config', 'zai')`
- `CONFIG_PATH = path.join(CONFIG_DIR, 'config.json')`
- Interface `UserConfig { defaults?: { vision_model?: string; text_model?: string; image_model?: string } }`
- `readUserConfig(): UserConfig` — read and parse, return `{}` if file doesn't exist or is invalid
- `writeUserConfig(config: UserConfig): void` — mkdir -p, write pretty JSON
- `getUserDefault(key: 'vision_model' | 'text_model' | 'image_model'): string | undefined` — shorthand reader
- `setUserDefault(key, value): void` — read, merge, validate, write
- Validation: use `models.ts` validators; throw `ValidationError` if model is invalid for its category

#### 2.2 Update config.ts to merge user config
Edit `src/lib/config.ts`:
- Import `readUserConfig` and model defaults from `models.ts`
- In `loadConfig()`:
  - Read user config
  - `visionModel`: `process.env.Z_AI_VISION_MODEL || userConfig.defaults?.vision_model || DEFAULT_VISION_MODEL`
  - Add `textModel` and `imageModel` fields to `ZaiConfig` interface
  - `textModel`: `process.env.Z_AI_TEXT_MODEL || userConfig.defaults?.text_model || DEFAULT_TEXT_MODEL`
  - `imageModel`: `process.env.Z_AI_IMAGE_MODEL || userConfig.defaults?.image_model || DEFAULT_IMAGE_MODEL`
- Accept optional `modelOverride?: string` parameter (from `--model` flag)
  - If provided, determine category from context (caller specifies) and override the relevant field

#### 2.3 Create config command
Create `src/commands/config-cmd.ts`:
- `configShow()` — load full resolved config (env + user config + defaults), output as JSON:
  ```json
  {
    "api_key_set": true,
    "api_key_source": "Z_AI_API_KEY",
    "mode": "ZAI",
    "base_url": "https://api.z.ai/api/coding/paas/v4",
    "defaults": {
      "vision_model": "glm-5v-turbo",
      "text_model": "glm-5.1",
      "image_model": "glm-image"
    },
    "config_path": "~/.config/zai/config.json",
    "config_exists": true
  }
  ```
- `configGet(key)` — output single resolved value
- `configSet(key, value)` — validate and write to user config file
- Valid keys for set: `vision_model`, `text_model`, `image_model`
- Export `CONFIG_HELP` constant
- Errors: `ValidationError` for invalid key or model

#### 2.4 Wire config command into index.ts
- Import and add `case 'config':` to the main switch
- Route subcommands: `show`, `get`, `set`
- Pass no model override — config command doesn't use `--model`

#### 2.5 Build and test Phase 2
- `npm run build && npm test`
- Manual: `node bin/zai-cli.js config show`
- Manual: `node bin/zai-cli.js config set vision_model glm-5v-turbo`
- Manual: `node bin/zai-cli.js config get vision_model`
- Manual: `node bin/zai-cli.js config set vision_model invalid-model` → should error with exit code 2

---

### Phase 3: Auth Command

#### 3.1 Create auth command
Create `src/commands/auth.ts`:
- `authStatus()`:
  - Check `Z_AI_API_KEY` and `ZAI_API_KEY` env vars
  - Output JSON: `{ authenticated: bool, key_source: "Z_AI_API_KEY"|"ZAI_API_KEY"|null, key_prefix: "abc1..."|null, mode: "ZAI"|"ZHIPU", base_url: string }`
  - No API call — pure env inspection
- `authCheck()`:
  - Call `/tokenizer` with minimal payload: `{ model: "glm-4.6v", messages: [{ role: "user", content: "hi" }] }`
  - If 200: `{ valid: true, key_prefix: "...", usage: { prompt_tokens: N } }`
  - If 401/403: `{ valid: false, error: "..." }` + exit code 3
- Export `AUTH_HELP`

#### 3.2 Add tokenizer method to api-client.ts
Edit `src/lib/api-client.ts`:
- Add `tokenize(model: string, messages: Message[]): Promise<TokenizeResponse>` method
- `TokenizeResponse`: `{ id, request_id, created, usage: { prompt_tokens, total_tokens, image_tokens?, video_tokens? } }`
- Endpoint: `/tokenizer`
- No retry needed for auth check

#### 3.3 Wire auth command into index.ts
- Add `case 'auth':` routing with `status` and `check` subcommands

#### 3.4 Build and test Phase 3
- `npm run build && npm test`
- Manual: `node bin/zai-cli.js auth status`
- Manual: `node bin/zai-cli.js auth check` (live test with real key)

---

### Phase 4: OCR Command

#### 4.1 Add layout parsing method to api-client.ts
Edit `src/lib/api-client.ts`:
- Add `layoutParse(params)` method
- Params: `{ file: string (URL or base64), returnCropImages?: bool, needLayoutVisualization?: bool, startPageId?: number, endPageId?: number }`
- Endpoint: `/layout_parsing`
- Request body: `{ model: 'glm-ocr', file: ..., ... }`
- Response type: `{ id, created, model, choices, usage, md_results, layout_details, layout_visualization?, data_info? }`

#### 4.2 Update image.ts for PDF support
Edit `src/lib/image.ts`:
- Add `.pdf` to supported extensions (separate from image/video)
- Add `PDF_EXTENSIONS = ['.pdf']`
- Add `MAX_PDF_SIZE = 50 * 1024 * 1024` (50MB)
- Add `validateOcrSource(source)` — accepts JPG, PNG, PDF up to limits
- Add `encodeFileToBase64(filePath)` — generic base64 encoder that detects mime type
- PDF mime type: `application/pdf`

#### 4.3 Create OCR command
Create `src/commands/ocr.ts`:
- Accepts: `zai-cli ocr <file> [options]`
- Options:
  - `--mode general|table|formula|handwriting` (default: general)
  - `--pages <range>` — parse as `startPageId` / `endPageId` (e.g., "1-5" → start=1, end=5; "3" → start=3, end=3)
  - `--visualize` — set `needLayoutVisualization: true`
- Workflow:
  1. Validate file (local path or URL)
  2. If local: base64 encode with proper mime type prefix
  3. Call `apiClient.layoutParse(...)` directly
  4. Output:
     - `data` mode: just the `md_results` text
     - `json`/`pretty` mode: full response with `md_results`, `layout_details`, `usage`, `data_info`
- Mode affects post-processing / output filtering:
  - `table`: extract and output only table elements from `layout_details`
  - `formula`: extract only formula elements, format as LaTeX
  - `handwriting`: same as general but mention in output metadata
  - `general`: output everything
- Export `OCR_HELP`

#### 4.4 Wire OCR into index.ts
- Add `case 'ocr':` routing

#### 4.5 Build and test Phase 4
- `npm run build && npm test`
- Manual: `node bin/zai-cli.js ocr --help`
- Live: `node bin/zai-cli.js ocr ./test-image.png` (with real image)
- Live: `node bin/zai-cli.js ocr ./document.pdf --pages 1-3 --mode table`

---

### Phase 5: Text Command

#### 5.1 Add text chat method to api-client.ts
Edit `src/lib/api-client.ts`:
- Add `textChat(params)` method
- Params: `{ model: string, messages: Message[], stream?: bool, temperature?: number, topP?: number, maxTokens?: number }`
- Endpoint: `/chat/completions`
- Non-streaming: return `VisionResponse` (same shape — it's the same endpoint)
- Streaming: read SSE lines, yield content deltas, print to stdout as they arrive

#### 5.2 Create text command
Create `src/commands/text.ts`:
- Accepts: `zai-cli text <prompt> [options]`
- Options:
  - `--model <model>` — override (or use global `--model` / config default)
  - `--system <prompt>` — system message
  - `--stream` — streaming output
  - `--file <path>` — read prompt from file instead of args
  - `--temperature <n>` — override
  - `--max-tokens <n>` — override
- Workflow:
  1. Resolve model: CLI `--model` > global `--model` > config default > `DEFAULT_TEXT_MODEL`
  2. Validate model is in `TEXT_MODELS`
  3. Build messages array (system + user)
  4. Call `apiClient.textChat(...)` 
  5. Output: in `data` mode, just the content string; in `json` mode, full response
- For `--stream`: write chunks to stdout as they arrive, then final newline
- Export `TEXT_HELP`

#### 5.3 Wire text into index.ts
- Add `case 'text':` routing, pass model override

#### 5.4 Build and test Phase 5
- `npm run build && npm test`
- Manual: `node bin/zai-cli.js text --help`
- Live: `node bin/zai-cli.js text "What is TypeScript?" --model glm-5.1`
- Live: `node bin/zai-cli.js text "Hello" --stream`

---

### Phase 6: Image Command

#### 6.1 Add image generation method to api-client.ts
Edit `src/lib/api-client.ts`:
- Add `generateImage(params)` method
- Params: `{ model: string, prompt: string, size?: string, quality?: 'hd'|'standard', noWatermark?: bool, userId?: string }`
- Endpoint: `/images/generations`
- Response: `{ created, data: [{ url: string, b64_json?: string }] }`

#### 6.2 Create image command
Create `src/commands/image.ts`:
- Accepts: `zai-cli image <prompt> [options]`
- Options:
  - `--model glm-image|cogview-4`
  - `--size <WxH>` (default: 1280x1280)
  - `--quality hd|standard` (default: hd)
  - `--no-watermark`
  - `--save <path>` — download URL and save to local file
- Workflow:
  1. Resolve model from config/flag
  2. Call `apiClient.generateImage(...)`
  3. Output: in `data` mode, just the URL; in `json` mode, full response
  4. If `--save`: fetch URL, write to path, output path
- Export `IMAGE_HELP`

#### 6.3 Wire image into index.ts
- Add `case 'image':` routing

#### 6.4 Build and test Phase 6
- `npm run build && npm test`
- Live: `node bin/zai-cli.js image "A futuristic city skyline" --model glm-image`

---

### Phase 7: Vision Extensions

#### 7.1 Check if MCP server exposes prompt-gen and grounding tools
- The 8 tools registered by `@z_ai/mcp-server` are: ui_to_artifact, extract_text_from_screenshot, diagnose_error_screenshot, understand_technical_diagram, analyze_data_visualization, ui_diff_check, analyze_image, analyze_video
- **Neither prompt-gen nor grounding are MCP tools** — they're skills that call `/chat/completions` with specialized prompts
- Therefore: implement as direct API calls via `ZaiApiClient`, not MCP

#### 7.2 Add vision prompt-gen and ground to vision command
Edit `src/commands/vision.ts`:
- Add `promptGen(imageSource, outputMode?)` function:
  - Resolves image, calls `apiClient.visionComplete(messages)` with prompt from glmv-prompt-gen skill
  - System prompt: "Analyze the provided image and generate a detailed prompt suitable for recreating it with an AI image generator. Include: subject, composition, style, colors, lighting, mood."
  - Output mode: `image` (default) or `video`
- Add `ground(imageSource, target, prompt?)` function:
  - Calls `apiClient.visionComplete(messages)` with grounding prompt
  - System prompt: "Locate and identify '{target}' in this image. Return coordinates as normalized values (0-1000 scale, origin top-left). Format: [{x1, y1, x2, y2, label, confidence}]"
  - Output: structured coordinate data
- Add cases in `handleVision` switch for `'prompt-gen'` and `'ground'`
- Update `VISION_HELP` with new subcommands

#### 7.3 Pass --model through to vision MCP
Edit `src/lib/mcp-config.ts`:
- In `buildMcpCallTemplate`, if a model override is provided (new parameter), set `visionEnv.Z_AI_VISION_MODEL` to the override
- This requires threading the model through: `index.ts` → `handleVision` → `withClient` → `ZaiMcpClient` constructor → `buildMcpCallTemplate`
- Add optional `model?: string` to `ZaiMcpClient` constructor options
- In `buildMcpCallTemplate`, accept model override and use it for `visionEnv.Z_AI_VISION_MODEL` if present

#### 7.4 Build and test Phase 7
- `npm run build && npm test`
- Manual: `node bin/zai-cli.js vision --help` — verify new subcommands listed
- Live: `node bin/zai-cli.js vision prompt-gen ./image.png`
- Live: `node bin/zai-cli.js vision ground ./image.png "the red button"`

---

### Phase 8: Tokenize Command

#### 8.1 Create tokenize command
Create `src/commands/tokenize.ts`:
- Uses the `tokenize` method added in Phase 3 (api-client.ts)
- Accepts: `zai-cli tokenize <text> [options]`
- Options:
  - `--model <model>` — which model's tokenizer (default: text model from config)
  - `--file <path>` — read text from file
- Workflow:
  1. Get text from args or file
  2. Call `apiClient.tokenize(model, [{ role: 'user', content: text }])`
  3. Output: in `data` mode, just `total_tokens` number; in `json` mode, full usage breakdown
- Export `TOKENIZE_HELP`

#### 8.2 Wire tokenize into index.ts
- Add `case 'tokenize':` routing

#### 8.3 Build and test Phase 8
- `npm run build && npm test`
- Live: `node bin/zai-cli.js tokenize "Hello world" --model glm-5.1`

---

### Phase 9: Skill System

#### 9.1 Create skill definition format and bundled skills
Create directory `src/skills/` with JSON skill files.

Each skill file follows this schema:
```typescript
interface SkillDefinition {
  name: string;
  type: 'native' | 'pipeline';
  description: string;
  category: string;  // 'ocr' | 'vision' | 'text' | 'image' | 'pipeline'
  // For native skills:
  command?: string;  // the zai-cli command this maps to
  args?: string[];   // default args
  // For pipeline skills:
  steps?: Array<{
    description: string;
    command: string;  // zai-cli command or instruction
    notes?: string;
  }>;
  triggers?: string[];  // keywords that activate this skill
  models?: string[];    // models this skill can use
  input_types?: string[];  // file types accepted
}
```

Create these native skill files:
- `ocr-general.json` — maps to `zai-cli ocr <file>`
- `ocr-table.json` — maps to `zai-cli ocr <file> --mode table`
- `ocr-formula.json` — maps to `zai-cli ocr <file> --mode formula`
- `ocr-handwriting.json` — maps to `zai-cli ocr <file> --mode handwriting`
- `vision-analyze.json` — maps to `zai-cli vision analyze`
- `vision-prompt-gen.json` — maps to `zai-cli vision prompt-gen`
- `vision-ground.json` — maps to `zai-cli vision ground`
- `image-gen.json` — maps to `zai-cli image`
- `text-chat.json` — maps to `zai-cli text`
- `doc-writing.json` — maps to `zai-cli text --system <doc-writing-prompt>`
- `resume-screen.json` — maps to `zai-cli text --system <resume-screening-prompt>`

Create these pipeline skill files (adapted from GLM-skills repo):
- `prd-to-app.json` — 8-step pipeline using vision analyze + ocr + text
- `pdf-to-ppt.json` — multi-step: ocr pages, vision analyze, generate HTML slides
- `pdf-to-web.json` — multi-step: ocr pages, vision analyze, generate single-page site
- `web-replication.json` — multi-step: vision analyze screenshots, replicate frontend

#### 9.2 Create skill command
Create `src/commands/skill.ts`:
- `skillList(filter?)`:
  - Read all JSON files from bundled skills directory
  - Output array: `[{ name, type, description, category }]`
  - Optional `--filter` by category or keyword
- `skillShow(name)`:
  - Find skill by name
  - Output full skill definition as JSON
  - For pipeline skills, the `steps` array is the main value — it tells the agent exactly what commands to run
- `skillRun(name, args)`:
  - For native skills: translate to the equivalent CLI command and execute it
  - For pipeline skills: output the step-by-step instructions (the agent orchestrates)
- Export `SKILL_HELP`

Note: skills are bundled in the npm package. The `src/skills/` directory gets compiled to `dist/skills/` and the command reads from there using `import.meta.url` or `__dirname` relative path.

#### 9.3 Wire skill into index.ts
- Add `case 'skill':` routing

#### 9.4 Update SKILL.md and advanced.md
Edit `skills/zai-cli/SKILL.md`:
- Add new commands to the table: auth, config, ocr, text, image, tokenize, skill
- Add `--json` flag documentation
- Add `--model` flag documentation
- Update description to mention GLM 5 models

Edit `skills/zai-cli/references/advanced.md`:
- Add config, auth, ocr, text, image, tokenize, skill sections
- Add robot mode / JSON output documentation
- Add model selection documentation

#### 9.5 Add skills directory to package.json files
Edit `packages/zai-cli/package.json`:
- Add `"dist/skills"` to the `files` array so skill JSONs are included in the npm package

#### 9.6 Build and test Phase 9
- `npm run build && npm test`
- Manual: `node bin/zai-cli.js skill list`
- Manual: `node bin/zai-cli.js skill list --json`
- Manual: `node bin/zai-cli.js skill show ocr-table`
- Manual: `node bin/zai-cli.js skill show prd-to-app`
- Manual: `node bin/zai-cli.js skill run ocr-general ./test.png`

---

### Phase 10: Final Integration and Cleanup

#### 10.1 Update lib/index.ts exports
- Add exports for: `user-config.js`, `models.js`

#### 10.2 Update package.json version
- Bump version to `1.2.0` (or `2.0.0` given scope)

#### 10.3 Full test suite run
- `npm run build && npm test`
- Run all manual verifications from each phase
- Run live tests: `ZAI_LIVE_TESTS=1 node --test tests/mcp-live.test.js`

#### 10.4 Verify robot mode end-to-end
```bash
# TTY auto-detection
echo '{}' | node bin/zai-cli.js --help  # → compact JSON
node bin/zai-cli.js --help              # → human help

# Exit codes
node bin/zai-cli.js unknown; echo $?                    # → 2
Z_AI_API_KEY= node bin/zai-cli.js auth check; echo $?   # → 3
node bin/zai-cli.js vision analyze nonexistent.png; echo $?  # → 4

# Model selection
node bin/zai-cli.js config set vision_model glm-5v-turbo
node bin/zai-cli.js config get vision_model  # → glm-5v-turbo
node bin/zai-cli.js vision analyze ./img.png --model glm-4.6v  # → overrides config

# Skill system
node bin/zai-cli.js skill list --json | jq length  # → 15+
node bin/zai-cli.js skill show prd-to-app --json | jq '.steps | length'  # → 8
```

## Testing

### Test Runner
```bash
cd packages/zai-cli && npm test
```
(Uses `node --test tests/*.test.js` — Node.js built-in test runner)

### Tests to Add

#### tests/robot-mode.test.js
- `--json` flag produces wrapped JSON output on help
- `--json` flag on error produces structured JSON with exitCode
- Piped output (non-TTY) auto-switches to JSON — test via spawn with `stdio: 'pipe'`
- Exit code 2 for unknown command
- Exit code 2 for invalid args (e.g., `vision analyze` with no file)
- `--model` flag is parsed and passed through
- Invalid `--model` value produces exit code 2

#### tests/config.test.js
- `config show` outputs valid JSON with expected keys
- `config get vision_model` returns a string
- `config set vision_model glm-5v-turbo` writes to file, `config get` returns new value
- `config set vision_model invalid` produces exit code 2
- `config set unknown_key value` produces exit code 2
- Config file precedence: set value, verify it's used; set env var, verify env wins

#### tests/errors.test.js (update existing)
- Add test: `AuthError` has `exitCode === 3`
- Add test: `ValidationError` has `exitCode === 2`
- Add test: `ApiError` has `exitCode === 7`
- Add test: `ApiError` with statusCode 429 has `exitCode === 8`
- Add test: `NetworkError` has `exitCode === 5`
- Add test: `TimeoutError` has `exitCode === 6`
- Add test: `FileError` has `exitCode === 4`
- Add test: `NotFoundError` has `exitCode === 4`
- Add test: `formatErrorOutput` includes `exitCode`

#### tests/cli.test.js (update existing)
- Add tests for new commands showing help: auth, config, ocr, text, image, tokenize, skill
- Add tests for `--json` flag on existing commands

#### tests/output.test.js (update existing)
- Add test: `initOutputMode` behavior with isTTY mocking

## Acceptance Criteria
- Running `zai-cli` with piped stdout produces compact JSON help (~50 tokens)
- Running `zai-cli --json` always produces wrapped JSON output
- Every error exits with a meaningful code (not just 1)
- `zai-cli config set vision_model glm-5v-turbo` persists to `~/.config/zai/config.json`
- `zai-cli ocr <file>` calls `/layout_parsing` directly (no MCP overhead)
- `zai-cli text "prompt" --model glm-5.1` calls `/chat/completions` with correct model
- `zai-cli image "prompt"` calls `/images/generations`
- `zai-cli vision analyze <img> --model glm-5v-turbo` passes model to MCP server
- `zai-cli skill list --json` returns all registered skills
- `zai-cli skill show prd-to-app` returns actionable step-by-step instructions
- `zai-cli auth check` validates the API key against a real endpoint
- All existing tests still pass
- `npm run build` succeeds with no TypeScript errors

## Validation
```bash
# Build
cd packages/zai-cli && npm run build

# Run all tests
npm test

# Run live integration tests (requires API key)
ZAI_LIVE_TESTS=1 node --test tests/mcp-live.test.js

# Verify robot mode
echo '{}' | node bin/zai-cli.js 2>&1 | python3 -c "import sys,json; d=json.load(sys.stdin); assert 'commands' in d"

# Verify exit codes
node bin/zai-cli.js unknown 2>/dev/null; test $? -eq 2
node bin/zai-cli.js vision analyze 2>/dev/null; test $? -eq 2

# Verify config
node bin/zai-cli.js config show --json | python3 -c "import sys,json; d=json.load(sys.stdin); assert d['success']"
```

## Notes
- Phase 7 (vision extensions): prompt-gen and ground are direct API calls, not MCP tools. The MCP server only exposes 8 tools. These new subcommands bypass MCP entirely.
- The `--model` flag for vision commands gets threaded into the MCP server via `Z_AI_VISION_MODEL` env var override in `buildMcpCallTemplate`. For direct API commands (text, image, tokenize), the model goes straight into the request body.
- Pipeline skills in Phase 9 are documentation — they don't execute automatically. The agent reads the steps and orchestrates. This is intentional: complex pipelines need agent judgment at each step.
- OCR modes (table, formula, handwriting) all use the same `glm-ocr` model and `/layout_parsing` endpoint. The differentiation is in post-processing: filtering `layout_details` by element type and formatting output accordingly.
- The `text` command's `--stream` flag requires SSE parsing. The Z.AI streaming format follows the OpenAI convention: `data: {json}\n\n` lines with `[DONE]` terminator.
- Image generation URLs from Z.AI expire after 30 days. The `--save` flag on the image command downloads immediately to prevent expiry issues.
