// check-before-task.mjs
import { execSync } from 'child_process';

try {
  execSync('npm run -s check > /dev/null 2>&1', { stdio: 'inherit' });
  process.exit(0);
} catch {
  process.stderr.write('DEV-02: npm run check is red; fix it before starting the next task\n');
  process.exit(2);
}
