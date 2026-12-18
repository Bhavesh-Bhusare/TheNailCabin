import { NextResponse } from "next/server";
import { fail } from "@nail-cabin/shared";

/**
 * Proxy from the public site to the backend API.
 *
 * Only the endpoints the public booking flow needs are forwarded; every other
 * path or method gets a 404, so admin and internal endpoints are never
 * reachable through this site.
 */
const ALLOWED_ROUTES = new Set([
  "POST /api/v1/bookings/get-available-slots",
  "POST /api/v1/bookings/create-booking",
]);

const MAX_BODY_BYTES = 100 * 1024;

function jsonError(status, message) {
  return NextResponse.json(fail(status, message), { status });
}

/** First address in X-Forwarded-For (set by Vercel's edge), else X-Real-IP. */
function visitorIp(req) {
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || null;
}

async function handleRequest(req) {
  const { pathname, search } = new URL(req.url);

  if (!ALLOWED_ROUTES.has(`${req.method} ${pathname}`)) {
    return jsonError(404, "Not found");
  }

  const contentType = req.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return jsonError(415, "Content-Type must be application/json");
  }

  const body = await req.text();
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
    return jsonError(413, "Request body too large");
  }

  const headers = { "Content-Type": "application/json" };
  const ip = visitorIp(req);
  const secret = process.env.PROXY_SHARED_SECRET;
  if (ip && secret) {
    // The backend trusts x-client-ip only when the shared secret matches.
    headers["x-client-ip"] = ip;
    headers["x-proxy-secret"] = secret;
  }

  try {
    const response = await fetch(
      `${process.env.EXTERNAL_API_URL ?? "http://localhost:3500"}${pathname}${search}`,
      { method: req.method, headers, body, cache: "no-store" },
    );

    return new NextResponse(await response.text(), {
      status: response.status,
      headers: {
        "Content-Type":
          response.headers.get("content-type") || "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Booking API proxy error:", error);
    return jsonError(502, "Booking service is unavailable. Please try again.");
  }
}

export const GET = handleRequest;
export const POST = handleRequest;
export const PUT = handleRequest;
export const PATCH = handleRequest;
export const DELETE = handleRequest;
