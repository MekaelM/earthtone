// Turns a typed question into numbers, inside the visitor's browser. Nothing typed here is sent anywhere.
import * as ort from 'onnxruntime-web/wasm';
import { tokenizer } from './words.js';

export async function loadAsker(unzip) {
  const [runtime, model, words] = await Promise.all(['vendor/ort.wasm.gz', 'vendor/ask.onnx.gz', 'vendor/ask-words.json.gz'].map(unzip));
  ort.env.wasm.wasmBinary = runtime;
  ort.env.wasm.wasmPaths = { mjs: new URL('vendor/ort-engine.js', document.baseURI).href };
  ort.env.wasm.numThreads = 1;
  const session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'] });
  const split = tokenizer(JSON.parse(new TextDecoder().decode(words)));
  const tensor = (a) => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), [1, a.length]);
  return async (text) => {
    const ids = split(text);
    const { last_hidden_state: { data } } = await session.run({ input_ids: tensor(ids), attention_mask: tensor(ids.map(() => 1)), token_type_ids: tensor(ids.map(() => 0)) });
    const size = data.length / ids.length, sum = new Float32Array(size);
    for (let i = 0; i < data.length; i++) sum[i % size] += data[i];
    const length = Math.hypot(...sum);
    return sum.map((v) => v / length);
  };
}
