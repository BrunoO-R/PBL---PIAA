import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Layer = require('express/lib/router/layer.js') as {
  prototype: {
    handle_request: (req: unknown, res: unknown, next: (err?: unknown) => void) => void;
    handle: (...args: unknown[]) => unknown;
  };
};

const originalHandleRequest = Layer.prototype.handle_request;

Layer.prototype.handle_request = function patchedHandleRequest(req, res, next) {
  const fn = this.handle;
  if (fn.length > 3) {
    return originalHandleRequest.call(this, req, res, next);
  }
  try {
    const result = fn(req, res, next);
    if (result && typeof (result as Promise<unknown>).catch === 'function') {
      (result as Promise<unknown>).catch(next);
    }
  } catch (error) {
    next(error);
  }
};
