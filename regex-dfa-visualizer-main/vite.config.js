import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { runJFlexCupAsync } from './compiler/jflexCupRunner.js';

function attachJFlexCupEndpoint(middlewares) {
  middlewares.use('/api/compile-frontend', (req, res, next) => {
    if (req.method !== 'POST') {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Method Not Allowed. Use POST.' }));
      return;
    }

    let rawBody = '';
    req.on('data', (chunk) => {
      rawBody += chunk.toString('utf8');
    });

    req.on('end', async () => {
      try {
        const parsed = rawBody ? JSON.parse(rawBody) : {};
        const regex = typeof parsed.regex === 'string' ? parsed.regex : '';
        const result = await runJFlexCupAsync(regex);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify(result));
      } catch (err) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            valid: false,
            error: `JFlex/Java CUP bridge error: ${err.message}`,
            errorStage: 'BRIDGE',
          })
        );
      }
    });
  });
}

function jflexCupBridgePlugin() {
  return {
    name: 'jflex-cup-compiler-bridge',
    configureServer(server) {
      attachJFlexCupEndpoint(server.middlewares);
    },
    configurePreviewServer(server) {
      attachJFlexCupEndpoint(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), jflexCupBridgePlugin()],
});
