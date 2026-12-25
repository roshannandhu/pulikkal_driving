import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(pkgRoot, '..', '..');
const srcDir = path.join(pkgRoot, 'src');
const distDir = path.join(pkgRoot, 'dist');
const sharedSrcDir = path.join(repoRoot, 'packages', 'shared', 'src');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(path.join(distDir, 'shared'), { recursive: true });

function rewriteImports(jsSource) {
  let out = jsSource;
  out = out.replace(
    /from\s+(['"])@pulikkal\/shared\/([^'"]+?)\1/g,
    'from "./shared/$2.js"',
  );
  out = out.replace(
    /from\s+(['"])@pulikkal\/shared\1/g,
    'from "./shared/index.js"',
  );
  out = out.replace(
    /from\s+(['"])(\.\.?\/[^'"]+?)(?<!\.js)\1/g,
    'from "$2.js"',
  );
  return out;
}

function compileTsFile(inputPath, outputPath) {
  const source = fs.readFileSync(inputPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    fileName: inputPath,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      esModuleInterop: true,
      skipLibCheck: true,
    },
  });
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, rewriteImports(transpiled.outputText), 'utf8');
}

function walkAndCompile(dir, outBase) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkAndCompile(full, path.join(outBase, entry.name));
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
      compileTsFile(full, path.join(outBase, entry.name.replace(/\.ts$/, '.js')));
    }
  }
}

walkAndCompile(sharedSrcDir, path.join(distDir, 'shared'));
walkAndCompile(srcDir, distDir);

console.log(`Built @pulikkal/wa-gateway into ${path.relative(repoRoot, distDir)}`);
