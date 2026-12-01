"use client";

import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription } from "./actions";

function urlBase64ToUint8Array(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type State = "loading" | "unsupported" | "denied" | "off" | "on" | "working";

/** Opt this browser in or out of push notifications. */
export function PushToggle({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<State>("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      setState((await reg.pushManager.getSubscription()) ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function enable() {
    setError(null);
    setState("working");
    try {
      if ((await Notification.requestPermission()) !== "granted") return setState("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
      await savePushSubscription(sub.toJSON());
      setState("on");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't turn on push notifications.");
      setState("off");
    }
  }

  async function disable() {
    setState("working");
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await removePushSubscription(sub.endpoint);
      await sub.unsubscribe();
    }
    setState("off");
  }

  const button = "rounded-md border border-black/15 px-3 py-1.5 text-sm dark:border-white/20 disabled:opacity-50";
  return (
    <div className="space-y-1 text-sm">
      {state === "unsupported" && <p className="opacity-70">This browser doesn&apos;t support push notifications.</p>}
      {state === "denied" && <p className="opacity-70">Notifications are blocked for this site in your browser settings.</p>}
      {(state === "off" || state === "working") && (
        <button onClick={enable} disabled={state === "working"} className={button}>Enable push on this browser</button>
      )}
      {state === "on" && (
        <div className="flex items-center gap-3">
          <span className="text-green-700 dark:text-green-400">✓ Push is on for this browser</span>
          <button onClick={disable} className={button}>Turn off</button>
        </div>
      )}
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </div>
  );
}
