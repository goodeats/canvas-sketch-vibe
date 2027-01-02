/**
 * Client/browser builds must not load Node native addons (`@resvg/resvg-js`, etc.).
 * Vite resolves those imports here so dep-scan / optimizeDeps never touch the `.node` binary.
 */
function unavailable(): never {
  throw new Error('Node native module is not available in the browser');
}

const stub: Record<string | symbol, unknown> = new Proxy(
  { __esModule: true, default: unavailable },
  {
    get(target, property) {
      if (property in target) return target[property as keyof typeof target];
      return unavailable;
    }
  }
);

export default stub.default;
export const Resvg = unavailable;
