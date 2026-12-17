// Tripoから取ったGLB（meshopt圧縮・量子化あり）を、ふつうのfloat32のGLBにほどく
// 使い方: node decode.mjs 入力.glb 出力.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
const [, , src, dst] = process.argv;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
await doc.transform(dequantize());
for (const n of ['EXT_meshopt_compression', 'KHR_mesh_quantization']) doc.getRoot().listExtensionsUsed().filter(e => e.extensionName === n).forEach(e => e.dispose());
await io.write(dst, doc);
console.log('decoded', dst);
