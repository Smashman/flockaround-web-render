export const logError = (...args: Parameters<Console["error"]>) => {
  console.error("FlockAround Bird Web Render |", ...args);
};

export class RenderError extends Error {
  constructor(...params: Parameters<ErrorConstructor>) {
    super(...params);
    this.name = this.constructor.name;
  }
}

/** Runs `fn`, rethrowing any error as a RenderError with the original as its cause. */
export const withRenderError = <T>(fn: () => T, message: string): T => {
  try {
    return fn();
  } catch (e) {
    throw new RenderError(message, { cause: e });
  }
};
