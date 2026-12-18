import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import axios, { type AxiosRequestConfig } from "axios";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";

async function handleRequest(req: NextRequest) {
  const session = await getServerSession(authOptions);

  const authToken = session?.accessToken;
  const contentType = req.headers.get("content-type") || "";

  let body: AxiosRequestConfig["data"] | undefined;
  let isMultipart = false;

  if (req.method !== "GET") {
    if (contentType.includes("application/json")) {
      body = await req.json();
    } else if (contentType.includes("multipart/form-data")) {
      body = await req.formData();
      isMultipart = true;
    }
  }

  const path = req.nextUrl.pathname + req.nextUrl.search;

  const axiosOptions: AxiosRequestConfig = {
    method: req.method,
    url: `${process.env.EXTERNAL_API_URL ?? "http://localhost:3500"}${path}`,
    headers: {
      Authorization: `Bearer ${authToken?.trim()}`,
      ...(isMultipart ? {} : { "Content-Type": contentType }),
      "Cache-Control": "no-cache, no-store, must-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
    data: body,
    validateStatus: () => true,
  };

  try {
    const response = await axios(axiosOptions);

    const responseHeaders = new Headers();

    Object.entries(response.headers).forEach(([key, value]) => {
      if (typeof value === "string") {
        responseHeaders.set(key, value);
      }
    });

    responseHeaders.delete("content-encoding");
    responseHeaders.set("content-type", "application/json");
    responseHeaders.set("cache-control", "no-cache, no-store, must-revalidate");
    responseHeaders.set("pragma", "no-cache");
    responseHeaders.set("expires", "0");

    return new NextResponse(JSON.stringify(response.data), {
      status: response.status,
      headers: responseHeaders,
    });
  } catch (error: unknown) {
    // Details stay in the server log; the browser gets a generic message.
    console.error("Proxy Error:", error);

    return NextResponse.json(
      {
        error: {
          status: 502,
          message: "The API is unavailable. Please try again.",
        },
      },
      { status: 502 }
    );
  }
}

export const GET = handleRequest;
export const POST = handleRequest;
export const PUT = handleRequest;
export const DELETE = handleRequest;
