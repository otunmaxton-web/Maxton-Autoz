
import { issueAccessToken } from "/app/website-netlify/netlify/functions/lib/auth.ts";
import { wrapHandler } from "/app/website-netlify/netlify/functions/lib/wrap.ts";

const inner = async () => {
  // Force the missing-secret path inside auth.ts.
  await issueAccessToken({ id: 1, email: "x@y.com", role: "user" });
  return { statusCode: 200, body: "{}" };
};

export const handler = wrapHandler(inner);
