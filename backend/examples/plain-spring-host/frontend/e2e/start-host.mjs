// Builds the frontend and the backend of the example and starts the server that delivers both.
// Used by the browser tests (playwright.config.ts); it also works by hand:
//   node e2e/start-host.mjs          -> http://localhost:18090
import { execSync, spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const frontend = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const example = path.dirname(frontend)
const backend = path.resolve(example, '..', '..')
const port = process.env.HOST_E2E_PORT ?? '18090'
const gradlew = path.join(backend, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew')

const run = (command, cwd) => execSync(command, { cwd, stdio: 'inherit' })

// 1. the frontend as the server delivers it (production build)
run('pnpm quasar build', frontend)

// 2. the backend as a distribution: the server is then a direct child process of this script, so
//    stopping the script stops the server (a Gradle `run` would leave it to the Gradle daemon)
run(`"${gradlew}" -p examples/plain-spring-host installDist --console=plain -q`, backend)

// 3. the server: APIs, demo orders and the built frontend
const classpath = path.join(example, 'build', 'install', 'plain-spring-host', 'lib', '*')
const server = spawn(
  'java',
  ['-cp', classpath, 'com.example.app.HostServer', port, path.join(frontend, 'dist', 'spa')],
  { cwd: example, stdio: 'inherit' },
)
server.on('exit', (code) => process.exit(code ?? 0))
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill())
