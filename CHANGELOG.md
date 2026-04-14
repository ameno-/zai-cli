# Changelog

All notable changes to this project will be documented in this file.

## [1.2.0] - 2026-04-13

### Added
- Robot mode: non-TTY output auto-switches to compact JSON for agent consumption.
- `--json` / `-j` global flag for explicit JSON output.
- `--model` / `-m` global flag for per-call model override.
- Differentiated exit codes per error type (2=validation, 3=auth, 4=file, 5=network, 6=timeout, 7=API, 8=rate-limit).
- `auth` command: `status` (env inspection) and `check` (live API key validation).
- `config` command: `show`, `get`, `set` for per-user model defaults (`~/.config/zai/config.json`).
- `ocr` command: layout parsing with `--mode` (general/table/formula/handwriting), `--pages`, `--visualize`.
- `text` command: LLM chat completions with `--stream`, `--system`, `--file`, `--temperature`, `--max-tokens`.
- `image` command: AI image generation with `--size`, `--quality`, `--no-watermark`, `--save`.
- `tokenize` command: token counting for any supported model.
- `skill` command: `list`, `show`, `run` with 15 embedded skill definitions (11 native + 4 pipeline).
- Vision extensions: `prompt-gen` and `ground` subcommands (direct API).
- GLM-5 model support: `glm-5.1`, `glm-5`, `glm-5-turbo`, `glm-5v-turbo`, `glm-4.7`, `glm-4.7-flash`.
- User config file system with model validation.
- Compact JSON help output for agent/robot mode.

### Changed
- Repository transferred to `ameno-/zai-cli`.
- All package metadata updated to new repository identity.


## [1.1.0] - 2025-12-30

### Added
- Repo search language flag (defaults to English) and repo tree path/depth expansion.
- Web reader flags for images summary, GFM control, and data URL preservation.
- MCP tool discovery cache with 24h default TTL plus configurable cache directory.
- Automatic retry/backoff for transient MCP failures (vision defaults to 2 retries).
- `--no-vision` to skip vision MCP startup for faster non-vision commands.
- Live MCP coverage tests and a tools benchmark script.
- Advanced skill reference for raw tool usage and performance tuning.

### Changed
- CLI version now reads from package.json.
- Tool schema output is redacted for secrets.

## [1.0.0] - 2025-12-29

### Added
- MCP-native ZAI CLI covering vision, search, reader, repo, and tool discovery.
- ZAI CLI skill for the marketplace with detailed references.
- Open-source project scaffolding and release process.

### Changed
- Default output format to data-only for LLM and token efficiency.
