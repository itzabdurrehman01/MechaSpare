// Small fixes to unmaintained Create React App packages, applied after every
// `npm install`. Each patch is skipped if the text is already fixed or gone.
const fs = require('fs');
const path = require('path');

const patches = [
  {
    // Node 24 deprecates fs.F_OK (DEP0176); fs.constants.F_OK is the same value.
    file: 'node_modules/react-dev-utils/checkRequiredFiles.js',
    from: 'fs.accessSync(filePath, fs.F_OK);',
    to: 'fs.accessSync(filePath, fs.constants.F_OK);',
  },
  {
    // webpack-dev-server deprecates onBeforeSetupMiddleware / onAfterSetupMiddleware.
    file: 'node_modules/react-scripts/config/webpackDevServer.config.js',
    from: "    onBeforeSetupMiddleware(devServer) {\n      // Keep `evalSourceMapMiddleware`\n      // middlewares before `redirectServedPath` otherwise will not have any effect\n      // This lets us fetch source contents from webpack for the error overlay\n      devServer.app.use(evalSourceMapMiddleware(devServer));\n\n      if (fs.existsSync(paths.proxySetup)) {\n        // This registers user provided middleware for proxy reasons\n        require(paths.proxySetup)(devServer.app);\n      }\n    },\n    onAfterSetupMiddleware(devServer) {\n      // Redirect to `PUBLIC_URL` or `homepage` from `package.json` if url not match\n      devServer.app.use(redirectServedPath(paths.publicUrlOrPath));\n\n      // This service worker file is effectively a 'no-op' that will reset any\n      // previous service worker registered for the same host:port combination.\n      // We do this in development to avoid hitting the production cache if\n      // it used the same host and port.\n      // https://github.com/facebook/create-react-app/issues/2272#issuecomment-302832432\n      devServer.app.use(noopServiceWorkerMiddleware(paths.publicUrlOrPath));\n    },\n",
    to: "    // onBefore/onAfterSetupMiddleware are deprecated in webpack-dev-server;\n    // setupMiddlewares does the same: app.use runs first, pushed ones last.\n    setupMiddlewares(middlewares, devServer) {\n      devServer.app.use(evalSourceMapMiddleware(devServer));\n      if (fs.existsSync(paths.proxySetup)) {\n        require(paths.proxySetup)(devServer.app);\n      }\n      middlewares.push(\n        redirectServedPath(paths.publicUrlOrPath),\n        noopServiceWorkerMiddleware(paths.publicUrlOrPath)\n      );\n      return middlewares;\n    },\n",
  },
];

for (const { file, from, to } of patches) {
  const full = path.join(__dirname, '..', file);
  if (!fs.existsSync(full)) continue;
  const text = fs.readFileSync(full, 'utf8');
  if (text.includes(from)) {
    fs.writeFileSync(full, text.replace(from, to));
    console.log(`patched ${file}`);
  }
}
