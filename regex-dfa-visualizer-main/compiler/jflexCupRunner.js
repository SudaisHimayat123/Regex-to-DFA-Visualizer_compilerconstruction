import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BUILD_DIR = path.join(__dirname, 'build');

function resolveCupClasspath() {
  if (process.env.CUP_CLASSPATH && fs.existsSync(process.env.CUP_CLASSPATH)) {
    return process.env.CUP_CLASSPATH;
  }
  const candidates = [
    'C:\\flctools\\java_cup_v11_draw_tree',
    ...(process.env.CLASSPATH ? process.env.CLASSPATH.split(path.delimiter) : []),
  ];
  return candidates.find((p) => p && fs.existsSync(path.join(p, 'java_cup', 'runtime', 'Symbol.class'))) || '';
}

function getJavaClasspath() {
  const cup = resolveCupClasspath();
  return cup ? `${BUILD_DIR}${path.delimiter}${cup}` : BUILD_DIR;
}

/**
 * Synchronously executes the compiled JFlex RegexScanner + Java CUP RegexParser
 * and returns the parsed JSON result { valid, scanner, parser, ast, tokens, ... }.
 */
export function runJFlexCupSync(regexInput) {
  const cp = getJavaClasspath();
  const stdout = execFileSync(
    'java',
    ['-Dfile.encoding=UTF-8', '-cp', cp, 'RegexCompilerMain', '--stdin'],
    {
      input: String(regexInput ?? ''),
      encoding: 'utf8',
      timeout: 10000,
    }
  );
  return JSON.parse(stdout.trim());
}

/**
 * Asynchronously executes the compiled JFlex RegexScanner + Java CUP RegexParser
 * (used by the Vite HTTP bridge endpoint /api/compile-frontend).
 */
export function runJFlexCupAsync(regexInput) {
  return new Promise((resolve, reject) => {
    const cp = getJavaClasspath();
    const child = execFile(
      'java',
      ['-Dfile.encoding=UTF-8', '-cp', cp, 'RegexCompilerMain', '--stdin'],
      { encoding: 'utf8', timeout: 10000 },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(stderr || err.message || 'JFlex/CUP Java process failed'));
          return;
        }
        try {
          resolve(JSON.parse(stdout.trim()));
        } catch (parseErr) {
          reject(new Error(`Invalid JSON from RegexCompilerMain: ${parseErr.message}`));
        }
      }
    );

    if (child.stdin) {
      child.stdin.write(String(regexInput ?? ''), 'utf8');
      child.stdin.end();
    }
  });
}
