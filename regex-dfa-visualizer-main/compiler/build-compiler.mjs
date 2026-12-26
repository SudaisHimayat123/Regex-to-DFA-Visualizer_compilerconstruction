import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const GENERATED_DIR = path.join(__dirname, 'generated');
const BUILD_DIR = path.join(__dirname, 'build');
const SRC_DIR = path.join(__dirname, 'src');

const JFLEX_JAR =
  process.env.JFLEX_JAR ||
  [
    'C:\\jflex-1.9.1\\lib\\jflex-full-1.9.1.jar',
    'C:\\flctools\\jflex-1.8.2\\lib\\jflex-full-1.8.2.jar',
  ].find((p) => fs.existsSync(p));

const CUP_CLASSPATH =
  process.env.CUP_CLASSPATH ||
  [
    'C:\\flctools\\java_cup_v11_draw_tree',
    ...(process.env.CLASSPATH ? process.env.CLASSPATH.split(path.delimiter) : []),
  ].find((p) => p && fs.existsSync(path.join(p, 'java_cup', 'Main.class')));

if (!JFLEX_JAR) {
  console.error('ERROR: Could not locate JFlex JAR. Set JFLEX_JAR environment variable.');
  process.exit(1);
}
if (!CUP_CLASSPATH) {
  console.error('ERROR: Could not locate Java CUP classes. Set CUP_CLASSPATH environment variable.');
  process.exit(1);
}

fs.mkdirSync(GENERATED_DIR, { recursive: true });
fs.mkdirSync(BUILD_DIR, { recursive: true });

console.log(`Using JFlex JAR: ${JFLEX_JAR}`);
console.log(`Using Java CUP:  ${CUP_CLASSPATH}`);

// 1. Run Java CUP on parser.cup -> generates RegexParser.java & sym.java
console.log('\n[1/3] Running Java CUP on parser.cup ...');
execFileSync(
  'java',
  [
    '-cp',
    CUP_CLASSPATH,
    'java_cup.Main',
    '-destdir',
    GENERATED_DIR,
    '-parser',
    'RegexParser',
    '-symbols',
    'sym',
    path.join(ROOT, 'parser.cup'),
  ],
  { stdio: 'inherit', cwd: ROOT }
);

// 2. Run JFlex on scanner.jflex -> generates RegexScanner.java
console.log('\n[2/3] Running JFlex on scanner.jflex ...');
execFileSync(
  'java',
  [
    '-jar',
    JFLEX_JAR,
    '--nobak',
    '-d',
    GENERATED_DIR,
    path.join(ROOT, 'scanner.jflex'),
  ],
  { stdio: 'inherit', cwd: ROOT }
);

// 3. Compile all Java sources (handwritten + generated) with javac
console.log('\n[3/3] Compiling Java sources with javac ...');
const srcFiles = fs
  .readdirSync(SRC_DIR)
  .filter((f) => f.endsWith('.java'))
  .map((f) => path.join(SRC_DIR, f));
const genFiles = fs
  .readdirSync(GENERATED_DIR)
  .filter((f) => f.endsWith('.java'))
  .map((f) => path.join(GENERATED_DIR, f));

execFileSync(
  'javac',
  [
    '-encoding',
    'UTF-8',
    '-cp',
    CUP_CLASSPATH,
    '-d',
    BUILD_DIR,
    ...srcFiles,
    ...genFiles,
  ],
  { stdio: 'inherit', cwd: ROOT }
);

console.log('\n✓ JFlex Scanner + Java CUP Parser generated and compiled successfully!');
console.log(`  Generated Java: ${GENERATED_DIR}`);
console.log(`  Compiled classes: ${BUILD_DIR}`);
