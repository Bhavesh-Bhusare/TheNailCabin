import https from "https";
import querystring from "querystring";
import { logger } from "../lib/logger.js";

export const verifyCaptcha = (token) => {
  return new Promise((resolve) => {
    if (!token) return resolve(false);

    const postData = querystring.stringify({
      secret: process.env.RECAPTCHA_SECRET_KEY,
      response: token,
    });

    const req = https.request(
      "https://www.google.com/recaptcha/api/siteverify",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": Buffer.byteLength(postData),
        },
      },
      (res) => {
        let data = "";

        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            const parsed = JSON.parse(data);
            const passed = Boolean(parsed.success && parsed.score >= 0.5);
            if (!passed) {
              // Never log the secret or the token; Google's verdict is enough
              // to tell a key mismatch from a low score.
              logger.warn(
                {
                  score: parsed.score,
                  action: parsed.action,
                  hostname: parsed.hostname,
                  errorCodes: parsed["error-codes"],
                },
                "reCAPTCHA verification failed",
              );
            }
            resolve(passed);
          } catch {
            resolve(false);
          }
        });
      },
    );

    req.on("error", (err) => {
      logger.error({ err }, "reCAPTCHA verification request failed");
      resolve(false);
    });
    req.write(postData);
    req.end();
  });
};
