import { readFileSync, writeFileSync, mkdirSync } from 'fs';
const name = process.argv[2];
const buf = readFileSync(`/home/shaun/duck/models/${name}-duck.glb`);
const jl = buf.readUInt32LE(12);
const g = JSON.parse(buf.slice(20, 20+jl).toString('utf8').replace(/\0+$/,''));
const binOff = 20 + jl + 8;
mkdirSync(`orig/${name}`, {recursive:true});
g.images.forEach((im,i)=>{
  const bv = g.bufferViews[im.bufferView];
  const data = buf.slice(binOff + (bv.byteOffset||0), binOff + (bv.byteOffset||0) + bv.byteLength);
  writeFileSync(`orig/${name}/img${i}.webp`, data);
});
console.log(name, g.images.map((im,i)=>g.bufferViews[im.bufferView].byteLength), 'bv', JSON.stringify(g.bufferViews));
