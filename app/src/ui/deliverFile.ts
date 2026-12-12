export type Delivery = "shared" | "downloaded" | "cancelled";

type Nav = Pick<Navigator, "canShare" | "share">;

export function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.style.display = "none";
  document.body.append(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 30_000);
}

export async function deliverFile(
  blob: Blob,
  fileName: string,
  title: string,
  nav: Partial<Nav> = navigator,
  save: (b: Blob, name: string) => void = download,
): Promise<Delivery> {
  const file = new File([blob], fileName, { type: blob.type });
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], title });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        return "cancelled";
      }
    }
  }
  save(blob, fileName);
  return "downloaded";
}
