import type { InferenceSession, Tensor } from "onnxruntime-web";
import glueUrl from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
import wasmUrl from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import { bestTeam, digitLogProbs } from "./candidates";
import {
  cropSize,
  detInput,
  fabricShare,
  recHeight,
  recInput,
  recWidth,
} from "./crops";
import { type Box, bumperBoxes, detSize, textBoxes } from "./finder";
import { applyLevels, levels } from "./levels";
import { type Reader, readBumper } from "./read";
import type { BumperResult } from "./result";

const models = `${import.meta.env.BASE_URL}models/`;

interface Engine {
  ort: typeof import("onnxruntime-web");
  det: InferenceSession;
  rec: InferenceSession;
  keep: number[];
}

let loading: Promise<Engine> | null = null;

function load(): Promise<Engine> {
  loading ??= (async () => {
    const ort = await import("onnxruntime-web/wasm");
    ort.env.wasm.wasmPaths = { mjs: glueUrl, wasm: wasmUrl };
    ort.env.wasm.numThreads = 1;
    const options = { executionProviders: ["wasm"] };
    const [det, rec, digits] = await Promise.all([
      ort.InferenceSession.create(`${models}ppocr-det-v4.onnx`, options),
      ort.InferenceSession.create(`${models}ppocr-rec-v4.onnx`, options),
      fetch(`${models}ppocr-rec-v4-digits.json`).then(
        (r) => r.json() as Promise<{ keep: number[] }>,
      ),
    ]);
    return { ort, det, rec, keep: digits.keep };
  })().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

type Picture = HTMLCanvasElement | ImageBitmap;

const pixels = (c: HTMLCanvasElement) =>
  c
    .getContext("2d", { willReadFrequently: true })
    ?.getImageData(0, 0, c.width, c.height).data ?? new Uint8ClampedArray(0);

function drawn(img: Picture, w: number, h: number) {
  const c = canvas(w, h);
  c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

const area = (b: Box) => b.w * b.h;

function reader(e: Engine): Reader<Picture> {
  async function detect(img: Picture, side: number): Promise<Box[]> {
    const { w, h } = detSize(img.width, img.height, side);
    const c = drawn(img, w, h);
    const input = new e.ort.Tensor("float32", detInput(pixels(c), w, h), [
      1,
      3,
      h,
      w,
    ]);
    const name = e.det.inputNames[0] ?? "";
    const out = await e.det.run({ [name]: input });
    const map = out[e.det.outputNames[0] ?? ""] as Tensor;
    return textBoxes(map.data as Float32Array, w, h, img.width, img.height);
  }

  return {
    async find(img) {
      const k = 512 / Math.max(img.width, img.height);
      const w = Math.round(img.width * k);
      const h = Math.round(img.height * k);
      const fabric = bumperBoxes(pixels(drawn(img, w, h)), w, h, k);
      const big = await detect(img, 1280);
      const small = await detect(img, 640);
      return [...fabric, ...big, ...small]
        .sort((a, b) => area(b) - area(a))
        .slice(0, 40);
    },

    async read(img, box, teams) {
      const size = cropSize(box);
      const crop = canvas(size.w, size.h);
      const g = crop.getContext("2d");
      g?.translate(crop.width / 2, crop.height / 2);
      g?.rotate(-box.ang);
      g?.translate(-box.cx, -box.cy);
      g?.drawImage(img, 0, 0);
      const w = recWidth(crop.width, crop.height);
      const scaled = canvas(w, recHeight);
      scaled.getContext("2d")?.drawImage(crop, 0, 0, w, recHeight);
      const input = new e.ort.Tensor(
        "float32",
        recInput(pixels(scaled), w, recHeight),
        [1, 3, recHeight, w],
      );
      const out = await e.rec.run({ [e.rec.inputNames[0] ?? ""]: input });
      const o = out[e.rec.outputNames[0] ?? ""] as Tensor;
      const [, steps, classes] = o.dims;
      return {
        ...bestTeam(
          digitLogProbs(
            o.data as Float32Array,
            steps ?? 0,
            classes ?? 0,
            e.keep,
          ),
          teams,
        ),
        fabric: () => fabricShare(pixels(crop)),
      };
    },
  };
}

export async function runBumper(
  blob: Blob,
  team: number,
  teams: readonly number[],
): Promise<BumperResult> {
  const img = await createImageBitmap(blob);
  try {
    return await readFrame(img, team, teams);
  } finally {
    img.close();
  }
}

export async function readFrame(
  img: ImageBitmap,
  team: number,
  teams: readonly number[],
): Promise<BumperResult> {
  const e = await load();
  return readBumper(reader(e), levelled(img), team, teams, Date.now());
}

const levelSample = 200_000;

function levelled(img: ImageBitmap): HTMLCanvasElement {
  const c = drawn(img, img.width, img.height);
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return c;
  const image = g.getImageData(0, 0, c.width, c.height);
  const step = Math.max(1, Math.floor((c.width * c.height) / levelSample));
  applyLevels(image.data, levels(image.data, step));
  g.putImageData(image, 0, 0);
  return c;
}
