import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// n8n loads community nodes as CommonJS. The tests therefore use the same CommonJS build of n8n-workflow
// (the ESM build of the package cannot be loaded outside a bundler).
const N8N_WORKFLOW_CJS = fileURLToPath(new URL('./node_modules/n8n-workflow/dist/cjs/index.js', import.meta.url));

export default defineConfig({
	resolve: { alias: { 'n8n-workflow': N8N_WORKFLOW_CJS } },
	test: {
		include: ['test/**/*.test.ts'],
		environment: 'node',
		coverage: {
			provider: 'v8',
			include: ['nodes/**/*.ts', 'credentials/**/*.ts'],
			reporter: ['text', 'text-summary'],
			thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
		},
	},
});
