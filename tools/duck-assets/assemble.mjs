import fs from 'fs';
import {createRequire} from 'module';
const req=createRequire('/home/shaun/.nvm/versions/node/v24.13.0/lib/node_modules/@gltf-transform/cli/package.json');
const draco3d=req('draco3dgltf'); const sharp=req('sharp');
const G='/home/shaun/.nvm/versions/node/v24.13.0/lib/node_modules/@gltf-transform/cli/node_modules/@gltf-transform';
const core=await import(`${G}/core/dist/index.js`);
const ext=await import(`${G}/extensions/dist/index.js`);
const fn=await import(`${G}/functions/dist/index.js`);
const {NodeIO,Document}=core;
const name=process.argv[2];
const io=new NodeIO().registerExtensions(ext.ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco3d.createDecoderModule(),'draco3d.encoder':await draco3d.createEncoderModule()});
const doc=await io.read(`raw/${name}.glb`);
const root=doc.getRoot();
const prim=root.listMeshes()[0].listPrimitives()[0];
const mat=prim.getMaterial();
// 1. new UVs (same vertex order)
const uvBuf=fs.readFileSync(`new/${name}/uv.f32`); const uv=new Float32Array(uvBuf.buffer,uvBuf.byteOffset,uvBuf.byteLength/4);
const acc=prim.getAttribute('TEXCOORD_0'); if(acc.getCount()*2!==uv.length) throw new Error('uv count mismatch');
acc.setArray(new Float32Array(uv));
// 2. new textures
const roles={base:mat.getBaseColorTexture(),orm:mat.getMetallicRoughnessTexture(),normal:mat.getNormalTexture()};
for(const [k,t] of Object.entries(roles)){ t.setImage(new Uint8Array(fs.readFileSync(`new/${name}/${k}.png`))); t.setMimeType('image/png'); }
// 3. eyelids
const lids=JSON.parse(fs.readFileSync(`new/${name}/lids.json`));
const lidMat=doc.createMaterial('DuckEyelid').setBaseColorFactor([1,1,1,1]).setRoughnessFactor(0.4).setMetallicFactor(0).setDoubleSided(false);
const buffer=root.listBuffers()[0]; const scene=root.listScenes()[0];
const f32=(a)=>new Float32Array(a.flat());
for(const side of ['L','R']){
  const d=lids[side];
  const mk=(arr,type)=>doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
  const p=doc.createPrimitive().setMode(4).setMaterial(lidMat)
    .setAttribute('POSITION',mk(f32(d.positions),'VEC3')).setAttribute('NORMAL',mk(f32(d.normals),'VEC3')).setAttribute('COLOR_0',mk(f32(d.colors),'VEC3'))
    .setIndices(mk(new Uint16Array(d.indices),'SCALAR'));
  for(const t of d.targets){ p.addTarget(doc.createPrimitiveTarget().setAttribute('POSITION',mk(f32(t),'VEC3'))); }
  const mesh=doc.createMesh('Eyelid_'+side).addPrimitive(p).setWeights(new Array(d.targets.length).fill(0)).setExtras({targetNames:d.targets.map((_,i)=>'lid'+i)});
  const node=doc.createNode('Eyelid_'+side).setMesh(mesh).setExtras({eyeCentre:d.centre,eyeNormal:d.normal,eyeUp:d.up});
  scene.addChild(node);
}
// 4. compress: Draco on the body only, WebP textures
await doc.transform(fn.textureCompress({encoder:sharp,targetFormat:'webp',quality:Number(process.env.WEBP_Q||90),resize:undefined}));
// body gets Draco; lids (morph targets) stay raw
doc.createExtension(ext.KHRDracoMeshCompression).setRequired(true).setEncoderOptions({method:ext.KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,encodeSpeed:5,decodeSpeed:5,quantizePosition:14,quantizeNormal:10,quantizeTexcoord:14,quantizeColor:8,quantizeGeneric:12});
await io.write(`new/${name}.glb`,doc);
console.log(name,'written',fs.statSync(`new/${name}.glb`).size);
