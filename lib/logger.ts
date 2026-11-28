/**
 * Single logging entry point for the application.
 *
 * Every app log statement goes through here so that production builds can
 * silence all of them from one place: `import.meta.env.DEV` is `false` in
 * `npm run build`, so the returned functions become no-ops in the shipped
 * bundle instead of being stripped file by file.
 *
 * Deliberately NOT routed through here:
 *   - the iframe payload in `components/CreationStudio/sandbox/IframeSandbox.tsx`
 *   - the injected `consoleScript` in
 *     `components/CreationStudio/ControlCenter/InteractiveSandbox.tsx`
 *   - `components/LoadingTimeoutProvider.tsx`, which patches `console` itself
 * Those three run in the visitor's frame or intercept the global object, so
 * they must keep talking to the real `console`.
 */

type Level = "log" | "debug" | "info" | "warn" | "error";

const isDev = Boolean(import.meta.env?.DEV);

function forward(method: Level): (...args: unknown[]) => void {
  return (...args: unknown[]): void => {
    if (!isDev) return;
    (console[method] as (...a: unknown[]) => void)(...args);
  };
}

export const logger = {
  log: forward("log"),
  debug: forward("debug"),
  info: forward("info"),
  warn: forward("warn"),
  error: forward("error"),
};
