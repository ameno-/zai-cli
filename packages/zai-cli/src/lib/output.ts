import { ZaiError } from './errors.js';

export interface SuccessResponse<T = unknown> {
  success: true;
  data: T;
  timestamp: number;
}

export interface ErrorResponse {
  success: false;
  error: string;
  code?: string;
  exitCode?: number;
  help?: string;
}

export type Response<T = unknown> = SuccessResponse<T> | ErrorResponse;

export type OutputMode = 'data' | 'json' | 'pretty';

let outputMode: OutputMode = (process.env.ZAI_OUTPUT_MODE as OutputMode) || 'data';
let explicitOutputMode = false;

export function setOutputMode(mode: OutputMode): void {
  outputMode = mode;
  process.env.ZAI_OUTPUT_MODE = mode;
  explicitOutputMode = true;
}

export function getOutputMode(): OutputMode {
  return outputMode;
}

export function isRobotMode(): boolean {
  return outputMode === 'json' || outputMode === 'pretty';
}

export function initAutoOutputMode(): void {
  if (!explicitOutputMode && !process.stdout.isTTY) {
    outputMode = 'json';
    process.env.ZAI_OUTPUT_MODE = 'json';
  }
}

export function success<T>(data: T): SuccessResponse<T> {
  return {
    success: true,
    data,
    timestamp: Date.now(),
  };
}

export function error(message: string, code?: string, help?: string, exitCode?: number): ErrorResponse {
  return {
    success: false,
    error: message,
    ...(code && { code }),
    ...(exitCode !== undefined && { exitCode }),
    ...(help && { help }),
  };
}

export function output<T>(response: Response<T>): void {
  const pretty = outputMode === 'pretty';
  console.log(JSON.stringify(response, null, pretty ? 2 : 0));
}

export function outputSuccess<T>(data: T): void {
  if (outputMode === 'data') {
    if (typeof data === 'string') {
      console.log(data);
      return;
    }
    console.log(JSON.stringify(data, null, 0));
    return;
  }
  output(success(data));
}

export function outputError(message: string, code?: string, help?: string, exitCodeOverride?: number): void {
  const exitCode = exitCodeOverride ?? 1;
  const pretty = outputMode === 'pretty';
  console.error(JSON.stringify(error(message, code, help, exitCode), null, pretty ? 2 : 0));
  process.exit(exitCode);
}

export function outputZaiError(err: ZaiError): void {
  const pretty = outputMode === 'pretty';
  console.error(JSON.stringify(error(err.message, err.code, err.help, err.exitCode), null, pretty ? 2 : 0));
  process.exit(err.exitCode);
}
