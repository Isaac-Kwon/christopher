// crates/christopher-web을 WebAssembly로 빌드해 src/generated/에 둔다.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(web, '..');
const target = 'wasm32-unknown-unknown';

execFileSync('cargo', ['build', '--release', '--locked', '--target', target, '-p', 'christopher-web'], {
  cwd: root,
  stdio: 'inherit',
});
// target 폴더는 PC마다 다를 수 있으므로(.cargo/config.toml) cargo에게 묻는다.
const metadata = JSON.parse(
  execFileSync('cargo', ['metadata', '--no-deps', '--format-version', '1'], { cwd: root, encoding: 'utf8' }),
);
const out = join(web, 'src', 'generated');
mkdirSync(out, { recursive: true });
copyFileSync(join(metadata.target_directory, target, 'release', 'christopher_web.wasm'), join(out, 'christopher.wasm'));
