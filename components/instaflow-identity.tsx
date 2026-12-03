"use client";

import { useEffect } from "react";
import type { InstaFlowChatAPI, InstaFlowIdentityPayload } from "@/types/instaflow";

const POLL_INTERVAL_MS = 250;
const POLL_TIMEOUT_MS = 10_000;

function waitForInstaFlowChat(signal?: { cancelled: boolean }): Promise<InstaFlowChatAPI | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.InstaFlowChat) return Promise.resolve(window.InstaFlowChat);

  return new Promise((resolve) => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      if (signal?.cancelled) {
        window.clearInterval(timer);
        resolve(null);
        return;
      }
      if (window.InstaFlowChat) {
        window.clearInterval(timer);
        resolve(window.InstaFlowChat);
        return;
      }
      if (Date.now() - startedAt >= POLL_TIMEOUT_MS) {
        window.clearInterval(timer);
        resolve(null);
      }
    }, POLL_INTERVAL_MS);
  });
}

/**
 * Fetches the signed-in user's InstaFlow identity from the server and
 * identifies them with `window.InstaFlowChat.identify`.
 */
export async function identifyInstaFlowUser(signal?: { cancelled: boolean }): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const res = await fetch("/api/instaflow/identity", {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!res.ok || signal?.cancelled) return;

    const data = (await res.json()) as Partial<InstaFlowIdentityPayload>;
    if (!data?.name || !data?.email || !data?.hash) return;

    const chat = await waitForInstaFlowChat(signal);
    if (!chat || signal?.cancelled) return;

    chat.identify({
      name: data.name,
      email: data.email,
      hash: data.hash,
    });
  } catch {
    // Ignore network or unauthenticated errors so widget continues working anonymously
  }
}

/**
 * Resets the InstaFlow chat session on logout.
 */
export function resetInstaFlowUser(): void {
  if (typeof window === "undefined") return;
  try {
    window.InstaFlowChat?.reset?.();
  } catch {
    // Ignore if widget is not loaded
  }
}

export default function InstaFlowIdentity() {
  useEffect(() => {
    const signal = { cancelled: false };
    void identifyInstaFlowUser(signal);
    return () => {
      signal.cancelled = true;
    };
  }, []);

  return null;
}
