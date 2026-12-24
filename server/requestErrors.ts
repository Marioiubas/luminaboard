import type {
  Express,
  NextFunction,
  Request,
  RequestHandler,
  Response,
} from "express";

const METHODS = ["get", "post", "put", "patch", "delete"] as const;

/**
 * Express 4 ignores a rejected promise from an async handler, so the request would hang until the
 * browser gives up. After this, a failure in any route added to `app` reaches the error handler.
 */
export function forwardAsyncErrors(app: Express): void {
  const wrap = (handler: unknown): unknown => {
    if (Array.isArray(handler)) return handler.map(wrap);
    if (typeof handler !== "function" || handler.length > 3) return handler;
    const run = handler as RequestHandler;
    return (req: Request, res: Response, next: NextFunction) => {
      const done = run(req, res, next) as unknown;
      if (done instanceof Promise) done.catch(next);
    };
  };
  for (const method of METHODS) {
    const add = app[method].bind(app) as (...args: unknown[]) => unknown;
    // app.get('setting') with one argument reads a setting: leave it alone.
    (app as unknown as Record<string, unknown>)[method] = (
      path: unknown,
      ...handlers: unknown[]
    ) => add(path, ...handlers.map(wrap));
  }
}

/** What was sent can't be worked with, and the message says why: the sender's to fix, so a 400. */
export class CannotUse extends Error {}

/** Fields that are text at every address that has them. */
const TEXT = new Set(
  "title subject topic name description permanentCode courseId roomCode importRoomCode roomTitle studentName question prompt text sampleAnswer explanation extractedText rawText transcriptSnippet url email password geminiKey geminiModel anthropicKey anthropicModel provider language imageBase64 mode type kind id sourceKind capturedText customPrompt difficulty focusTopic problemContext".split(
    " ",
  ),
);

/** Fields that are a list of objects, and a list of anything. */
const LISTS: Record<string, (v: unknown) => boolean> = {
  history: (v) => !!v && typeof v === "object",
  focusGapIds: () => true,
};
const readable = (k: string, v: unknown): boolean => {
  if (v === null || v === undefined) return true;
  if (TEXT.has(k)) return typeof v === "string";
  if (Object.hasOwn(LISTS, k)) return Array.isArray(v) && v.every(LISTS[k]);
  return true;
};

/** A number or a list where text belongs is the sender's mistake (400), not the server's (500). */
export function refuseUnreadableFields(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const body = req.body as unknown;
  const bad =
    body &&
    typeof body === "object" &&
    Object.entries(body).some(([k, v]) => !readable(k, v));
  if (bad)
    return void res
      .status(400)
      .json({ error: "The request could not be read." });
  next();
}

/** Last in line: a short JSON answer instead of a page with the server's internals. */
export function answerRequestErrors(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) return next(err);
  const asked = Number((err as { status?: unknown } | null)?.status);
  const status = (asked >= 400 && asked < 500) || asked === 503 ? asked : 500;
  if (status >= 500) {
    console.error(
      `[server] ${req.method} ${req.path} failed:`,
      err instanceof Error ? err.stack || err.message : err,
    );
  }
  const error =
    status === 404
      ? "Not found."
      : status === 413
        ? "This is too large to send."
        : status === 500
          ? "Something went wrong on the server. Please try again."
          : status === 503
            ? "The saved data can’t be reached right now. Please try again in a moment."
            : "The request could not be read.";
  res.status(status).json({ error });
}
