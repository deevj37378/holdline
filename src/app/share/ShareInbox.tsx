"use client";

import { useEffect, useState } from "react";
import { Checker } from "../check/Checker";
import type { AskPerson } from "../check/AskBox";
import { useT } from "@/components/LangProvider";

/** Reads what Android shared from the phone's own store (put there by the service worker), then deletes it. */
export function ShareInbox({ people, paste }: { people: AskPerson[]; paste: boolean }) {
  const [got, setGot] = useState<{ text: string; files: File[] } | null>(null);
  const t = useT();

  useEffect(() => {
    let live = true;
    (async () => {
      const empty = { text: "", files: [] as File[] };
      if (!("caches" in window)) return live && setGot(empty);
      try {
        const cache = await caches.open("holdline-share");
        const text = (await (await cache.match("/__share/text"))?.text()) ?? "";
        const files: File[] = [];
        for (let i = 0; i < 3; i++) {
          const r = await cache.match(`/__share/file/${i}`);
          if (!r) break;
          const b = await r.blob();
          files.push(new File([b], decodeURIComponent(r.headers.get("x-name") ?? `shared-${i}`), { type: b.type }));
        }
        await caches.delete("holdline-share");
        if (live) setGot({ text, files });
      } catch {
        if (live) setGot(empty);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  if (!got) return <p role="status">{t("Opening what you shared…")}</p>;
  const nothing = !got.text && !got.files.length;
  return (
    <>
      <p className="mb-4 text-[1.1rem] text-ink-soft">
        {nothing
          ? paste
            ? t("HoldLine couldn't receive that share on this phone. Copy the message, then paste it below.")
            : t("Nothing was shared. Paste the message below, or add a screenshot.")
          : t("You shared this with HoldLine. Nothing has been sent anywhere yet. Press Check when you're ready.")}
      </p>
      <Checker initialText={got.text} initialFiles={got.files} people={people} />
    </>
  );
}
