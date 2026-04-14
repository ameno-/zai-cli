# Handoff: Robot Mode CLI Overhaul — Implementation Status

**Branch:** `feat-robot-mode-cli-overhaul`
**Full plan:** `specs/plan-robot-mode-cli-overhaul.md`
**Completed:** 2026-04-11

---

## What's Done — ALL PHASES COMPLETE

### Build Status
- `npm run build` → 0 TypeScript errors
- `npm test` → 39/39 tests pass

### Files Created (New)
- `packages/zai-cli/src/lib/models.ts` — model constants, validators, `VISION_MODELS`, `TEXT_MODELS`, `IMAGE_MODELS`, `DEFAULT_*` exports, `validateModel(id, category?)`
- `packages/zai-cli/src/lib/user-config.ts` — reads/writes `~/.config/zai/config.json`, `setUserDefault`, `readUserConfig`, `CONFIG_PATH`
- `packages/zai-cli/src/commands/config-cmd.ts` — `show`, `get`, `set` subcommands; exports `handleConfig` and `CONFIG_HELP`
- `packages/zai-cli/src/commands/auth.ts` — `status` (pure env inspection) and `check` (calls `/tokenizer`); exports `handleAuth` and `AUTH_HELP`
- `packages/zai-cli/src/commands/ocr.ts` — layout_parsing OCR with `--mode`, `--pages`, `--visualize`; exports `handleOcr` and `OCR_HELP`
- `packages/zai-cli/src/commands/text.ts` — LLM chat with `--stream`, `--system`, `--file`, `--temperature`, `--max-tokens`; exports `handleText` and `TEXT_HELP`
- `packages/zai-cli/src/commands/image.ts` — image generation with `--size`, `--quality`, `--no-watermark`, `--save`; exports `handleImage` and `IMAGE_HELP`
- `packages/zai-cli/src/commands/tokenize.ts` — token counting with `--file`; exports `handleTokenize` and `TOKENIZE_HELP`
- `packages/zai-cli/src/commands/skill.ts` — `list`, `show`, `run` subcommands with 15 embedded skill definitions (11 native + 4 pipeline); exports `handleSkill` and `SKILL_HELP`

### Files Modified
- `packages/zai-cli/src/lib/errors.ts` — `exitCode` on all error classes, `NotFoundError`, `formatErrorOutput` includes `exitCode`
- `packages/zai-cli/src/lib/output.ts` — `initAutoOutputMode()`, `isRobotMode()`, `outputZaiError()`, `exitCodeOverride` param
- `packages/zai-cli/src/lib/config.ts` — added `textModel`, `imageModel` to `ZaiConfig`; imports `user-config.ts` and model defaults; `loadConfig({ requireApiKey? })` option
- `packages/zai-cli/src/lib/api-client.ts` — added `visionComplete(messages, modelOverride?)`, `textChat(params)` with streaming, `tokenize()`, `layoutParse()`, `generateImage()`, private `streamRequest()`
- `packages/zai-cli/src/lib/image.ts` — added PDF support: `PDF_EXTENSIONS`, `MAX_PDF_SIZE`, `validateOcrSource()`, `encodeFileToBase64()`
- `packages/zai-cli/src/lib/mcp-client.ts` — `model?: string` in constructor options, threaded to `buildMcpCallTemplate`
- `packages/zai-cli/src/lib/mcp-config.ts` — `model` in `McpTemplateOptions`, writes `Z_AI_VISION_MODEL` when set
- `packages/zai-cli/src/lib/index.ts` — exports `models.js` and `user-config.js`
- `packages/zai-cli/src/commands/vision.ts` — all 8 functions + `withClient` have `model?: string`; added `promptGen()` and `ground()` (direct API); updated `VISION_HELP`
- `packages/zai-cli/src/index.ts` — `--json`/`-j` and `--model`/`-m` global flags; `initAutoOutputMode()`; compact JSON help; exit code 2 for INVALID_ARGS; all new command routing
- `packages/zai-cli/tests/cli.test.js` — updated exit code expectations (1→2) and non-TTY help assertions
- `packages/zai-cli/package.json` — version bumped to `1.2.0`

---

## Verification Checklist

```bash
# Build
cd packages/zai-cli && node_modules/.bin/tsc     # 0 errors

# Tests
node --test tests/*.test.js                        # 39/39 pass

# Robot mode
echo '{}' | node bin/zai-cli.js --help            # compact JSON
node bin/zai-cli.js --json --help                  # compact JSON  
node bin/zai-cli.js unknown 2>/dev/null; echo $?  # 2
node bin/zai-cli.js vision analyze 2>/dev/null; echo $?  # 2

# New commands
node bin/zai-cli.js auth status
node bin/zai-cli.js config show
node bin/zai-cli.js config set vision_model glm-5v-turbo
node bin/zai-cli.js config get vision_model
node bin/zai-cli.js config set vision_model invalid-model 2>/dev/null; echo $?  # 2
node bin/zai-cli.js ocr --help
node bin/zai-cli.js text --help
node bin/zai-cli.js image --help
node bin/zai-cli.js tokenize --help
node bin/zai-cli.js skill list
node bin/zai-cli.js skill show prd-to-app
node bin/zai-cli.js skill run ocr-general ./test.png
```

---

## Remaining Work (None — Implementation Complete)

All phases from the plan are implemented. The codebase compiles and all tests pass.

Live API tests (`auth check`, `text`, `image`, `ocr`, `tokenize`) require a valid `Z_AI_API_KEY` and can be run manually.
