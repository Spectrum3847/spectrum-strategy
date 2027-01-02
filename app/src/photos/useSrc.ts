import { useEffect, useState } from "react";
import { fetchPhoto } from "./service";

export type PhotoSource = { blob: Blob } | { key: string };

export type Src =
  | { status: "loading" }
  | { status: "ready"; url: string }
  | { status: "missing"; text: string };

const missingText: Record<string, string> = {
  offline: "Connect to see this photo",
  unconfigured: "Photo storage is not set up",
  "signed-out": "Sign in to see this photo",
  failed: "Could not load this photo",
};

export function useSrc(source: PhotoSource, attempt: number): Src {
  const blob = "blob" in source ? source.blob : null;
  const key = "key" in source ? source.key : null;
  const [src, setSrc] = useState<Src>({ status: "loading" });

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt reruns the fetch
  useEffect(() => {
    if (blob) {
      const url = URL.createObjectURL(blob);
      setSrc({ status: "ready", url });
      return () => URL.revokeObjectURL(url);
    }
    if (key === null) return;
    let live = true;
    setSrc({ status: "loading" });
    fetchPhoto(key).then((result) => {
      if (!live) return;
      setSrc(
        result.type === "ok"
          ? { status: "ready", url: result.url }
          : {
              status: "missing",
              text:
                missingText[
                  result.type === "unavailable" ? result.reason : "failed"
                ] ?? "Could not load this photo",
            },
      );
    });
    return () => {
      live = false;
    };
  }, [blob, key, attempt]);

  return src;
}
