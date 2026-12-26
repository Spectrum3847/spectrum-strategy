# Bumper check models

The models run in the browser through onnxruntime-web (the `onnxruntime-web`
npm package). The app loads them when the first pit photo is checked, and the
service worker then keeps them in the `ss-big-v1` cache, which survives app
updates. Never change a file in place. A new model gets a new file name,
because the cache keeps the old one.

| File | What | Source | License | sha256 |
|---|---|---|---|---|
| `ppocr-det-v4.onnx` | PP-OCRv4 text detector (DBNet), finds text in the photo | PaddleOCR `ch_PP-OCRv4_det_infer`, ONNX conversion by RapidOCR (`SWHL/RapidOCR` on Hugging Face, `PP-OCRv4/`) | Apache-2.0 | `d2a7720d45a54257208b1e13e36a8479894cb74155a5efe29462512d42f49da9` |
| `ppocr-rec-v4.onnx` | PP-OCRv4 text recogniser (CTC), scored against the event's team numbers | PaddleOCR `ch_PP-OCRv4_rec_infer`, same source | Apache-2.0 | `48fc40f24f6d2a207a2b1091d3437eb3cc3eb6b676dc3ef9c37384005483683b` |
| `ppocr-rec-v4-digits.json` | Which of the recogniser's 6,625 output columns are the CTC blank and the digits 0-9 | Made from the model's own `character` metadata | same as the model | |

The license text is in `LICENSE.txt`.
