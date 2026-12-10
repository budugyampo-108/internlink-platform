
/**
 * Minimal QR Code generator (byte mode, ECC level M, versions 1-6).
 * Returns a boolean matrix [row][col] where true = dark module.
 * No external dependencies. Used for certificate verification QR codes.
 */
type Matrix = boolean[][];

const ECC_LEVEL_M = 0; // level M

// Galois field GF(256) for Reed-Solomon
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 256) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();
function gfMul(a: number, b: number) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
function polyMul(p: number[], q: number[]) {
  const out = new Array(p.length + q.length - 1).fill(0);
  for (let i = 0; i < p.length; i++) for (let j = 0; j < q.length; j++) out[i + j] ^= gfMul(p[i], q[j]);
  return out;
}
function rsGenerator(nsym: number) {
  let g = [1];
  for (let i = 0; i < nsym; i++) g = polyMul(g, [1, EXP[i]]);
  return g;
}
function rsEncode(data: number[], nsym: number) {
  const gen = rsGenerator(nsym);
  const out = new Array(data.length + nsym).fill(0);
  for (let i = 0; i < data.length; i++) out[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const coef = out[i];
    if (coef !== 0) for (let j = 1; j < gen.length; j++) out[i + j] ^= gfMul(gen[j], coef);
  }
  return out.slice(data.length);
}

// Version/ECC table for M: [totalCodewords, eccPerBlock, numBlocksG1, dataPerG1, numBlocksG2, dataPerG2]
const V: Record<number, [number, number, number, number, number, number]> = {
  1: [26, 10, 1, 16, 0, 0],
  2: [44, 16, 1, 28, 0, 0],
  3: [70, 26, 1, 44, 0, 0],
  4: [100, 18, 2, 32, 0, 0],
  5: [134, 24, 2, 43, 0, 0],
  6: [172, 18, 4, 27, 0, 0],
  7: [196, 20, 4, 31, 0, 0],
  8: [242, 24, 2, 41, 2, 42],
  9: [292, 30, 3, 36, 2, 37],
  10:[346, 18, 4, 43, 1, 44],
};

const ALIGN: Record<number, number[]> = {
  1:[],2:[6,18],3:[6,22],4:[6,26],5:[6,30],6:[6,34],7:[6,22,38],8:[6,24,42],9:[6,26,46],10:[6,28,50]
};

function capacityBytes(version: number) {
  const [, , n1, d1, n2, d2] = V[version];
  return n1 * d1 + n2 * d2;
}

function pickVersion(dataLen: number) {
  for (let v = 1; v <= 10; v++) {
    // byte mode overhead: 4(mode)+16/8(count for v>=10?16bits v1-9=8bits)+data
    const countBits = v < 10 ? 8 : 16;
    const totalBits = 4 + countBits + dataLen * 8;
    const capBits = capacityBytes(v) * 8;
    if (totalBits <= capBits) return v;
  }
  throw new Error('QR data too long');
}

function encodeData(text: string, version: number) {
  const bytes = Array.from(new TextEncoder().encode(text));
  const cap = capacityBytes(version);
  const countBits = version < 10 ? 8 : 16;
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  pushBits(0b0100, 4); // byte mode
  pushBits(bytes.length, countBits);
  for (const b of bytes) pushBits(b, 8);
  // terminator
  const maxBits = cap * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const pad = [0xec, 0x11];
  let pi = 0;
  while (bits.length < maxBits) { pushBits(pad[pi++ % 2], 8); }
  const out: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j]; out.push(v);
  }
  return out.slice(0, cap);
}

function interleave(version: number, data: number[]) {
  const [, ecPerBlock, n1, d1, n2, d2] = V[version];
  const blocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let off = 0;
  const makeBlock = (count: number, size: number) => {
    for (let i = 0; i < count; i++) { const d = data.slice(off, off + size); off += size; blocks.push(d); ecBlocks.push(rsEncode(d, ecPerBlock)); }
  };
  makeBlock(n1, d1); makeBlock(n2, d2);
  const res: number[] = [];
  const maxData = Math.max(...blocks.map(b => b.length));
  for (let i = 0; i < maxData; i++) for (const b of blocks) if (i < b.length) res.push(b[i]);
  for (let i = 0; i < ecPerBlock; i++) for (const b of ecBlocks) if (i < b.length) res.push(b[i]);
  return res;
}

function createMatrix(version: number): { m: (boolean | null)[][]; reserved: boolean[][]; size: number } {
  const size = version * 4 + 17;
  const m: (boolean | null)[][] = Array.from({ length: size }, () => Array(size).fill(null));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const set = (r: number, c: number, v: boolean, res = true) => { if (r>=0&&r<size&&c>=0&&c<size){ m[r][c]=v; if(res) reserved[r][c]=true; } };

  const placeFinder = (r: number, c: number) => {
    for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
      const rr=r+dr, cc=c+dc; if(rr<0||rr>=size||cc<0||cc>=size) continue;
      const inOuter = dr===-1||dr===7||dc===-1||dc===7;
      const inInner = dr>=2&&dr<=4&&dc>=2&&dc<=4;
      const inRing = dr===0||dr===6||dc===0||dc===6;
      set(rr,cc, !inOuter && (inRing || inInner));
    }
  };
  placeFinder(0,0); placeFinder(0,size-7); placeFinder(size-7,0);

  // separators + timing
  for (let i = 0; i < 8; i++) { set(7,i,false); set(i,7,false); set(7,size-1-i,false); set(i,size-8,false); set(size-8,i,false); set(size-1-i,7,false); }
  for (let i = 8; i < size-8; i++) { const v = i%2===0; if(m[6][i]===null) set(6,i,v); if(m[i][6]===null) set(i,6,v); }
  // dark module
  set(size-8,8,true);

  // alignment
  const pos = ALIGN[version];
  for (let i=0;i<pos.length;i++) for (let j=0;j<pos.length;j++) {
    const r=pos[i], c=pos[j];
    if (reserved[r][c]) continue;
    let overlap=false;
    if ((r<=8 && c<=8) || (r<=8 && c>=size-8) || (r>=size-8 && c<=8)) overlap=true;
    if (overlap) continue;
    for(let dr=-2;dr<=2;dr++) for(let dc=-2;dc<=2;dc++) set(r+dr,c+dc, Math.max(Math.abs(dr),Math.abs(dc))!==1);
  }

  // reserve format info
  for(let i=0;i<9;i++){ if(i!==6){ if(m[8][i]===null) set(8,i,false); if(m[i][8]===null) set(i,8,false); } }
  for(let i=0;i<8;i++){ if(m[8][size-1-i]===null) set(8,size-1-i,false); if(m[size-1-i][8]===null) set(size-1-i,8,false); }
  // version info for v>=7 (not needed <=6 but safe)
  if (version>=7){
    for(let i=0;i<6;i++) for(let j=0;j<3;j++){ set(size-11+j,i,false); set(i,size-11+j,false); }
  }
  return {m,reserved,size};
}

function placeData(m:(boolean|null)[][], reserved:boolean[][], size:number, data:number[]){
  let bitIdx=0;
  const total=data.length*8;
  let dirUp=true;
  for(let col=size-1; col>0; col-=2){
    if(col===6) col--;
    const rows = dirUp ? [...Array(size).keys()].reverse() : [...Array(size).keys()];
    for(const row of rows){
      for(const dc of [0,-1]){
        const c=col+dc;
        if(c<0||c>=size||reserved[row][c]) continue;
        let bit=false;
        if(bitIdx<total){ bit = ((data[Math.floor(bitIdx/8)] >> (7-(bitIdx%8))) & 1) === 1; bitIdx++; }
        m[row][c]=bit;
      }
    }
    dirUp=!dirUp;
  }
}

function maskFn(mask:number,r:number,c:number){
  switch(mask){
    case 0: return (r+c)%2===0;
    case 1: return r%2===0;
    case 2: return c%3===0;
    case 3: return (r+c)%3===0;
    case 4: return (Math.floor(r/2)+Math.floor(c/3))%2===0;
    case 5: return ((r*c)%2)+((r*c)%3)===0;
    case 6: return (((r*c)%2)+((r*c)%3))%2===0;
    case 7: return (((r+c)%2)+((r*c)%3))%2===0;
    default: return false;
  }
}

function applyMask(m:(boolean|null)[][], reserved:boolean[][], size:number, mask:number){
  for(let r=0;r<size;r++) for(let c=0;c<size;c++) if(!reserved[r][c] && m[r][c]!==null){ if(maskFn(mask,r,c)) m[r][c]=!m[r][c]; }
}

const FORMAT_BITS: number[] = (() => {
  // precompute for ECC M (00) and masks 0-7
  const out:number[]=[];
  for(let mask=0;mask<8;mask++){
    const data = (0b00<<3)|mask; // M=00
    let bits=data<<10;
    let b=bits;
    const gen=0b10100110111;
    let getLen=(n:number)=>{let l=0;while(n>0){l++;n>>=1;}return l;};
    while(getLen(b)>=getLen(gen)){ b ^= gen << (getLen(b)-getLen(gen)); }
    const fmt=((data<<10)|b) ^ 0b101010000010010;
    out.push(fmt);
  }
  return out;
})();

function setFormat(m:(boolean|null)[][], size:number, mask:number){
  const fmt=FORMAT_BITS[mask];
  const bit=(i:number)=>((fmt>>(14-i))&1)===1;
  // around top-left
  const coords1:[number,number][]=[[0,8],[1,8],[2,8],[3,8],[4,8],[5,8],[7,8],[8,8],[8,7],[8,5],[8,4],[8,3],[8,2],[8,1],[8,0]];
  coords1.forEach(([r,c],i)=>{m[r][c]=bit(i);});
  const coords2:[number,number][]=[];
  for(let i=0;i<8;i++) coords2.push([8,size-1-i]);
  for(let i=0;i<7;i++) coords2.push([size-7+i,8]);
  coords2.forEach(([r,c],i)=>{m[r][c]=bit(i);});
}

function penalty(m:(boolean|null)[][], size:number){
  let score=0;
  // rule 1
  for(let r=0;r<size;r++){ let run=1; for(let c=1;c<size;c++){ if(m[r][c]===m[r][c-1]){run++; if(run===5)score+=3; else if(run>5)score++;} else run=1; } }
  for(let c=0;c<size;c++){ let run=1; for(let r=1;r<size;r++){ if(m[r][c]===m[r-1][c]){run++; if(run===5)score+=3; else if(run>5)score++;} else run=1; } }
  // rule 2
  for(let r=0;r<size-1;r++) for(let c=0;c<size-1;c++){ const v=m[r][c]; if(v===m[r][c+1]&&v===m[r+1][c]&&v===m[r+1][c+1]) score+=3; }
  // rule 3
  const p1=[true,false,true,true,true,false,true,false,false,false,false];
  const p2=[false,false,false,false,true,false,true,true,true,false,true];
  for(let r=0;r<size;r++) for(let c=0;c<=size-11;c++){ let ok1=true,ok2=true; for(let k=0;k<11;k++){ if(!!m[r][c+k]!==p1[k]) ok1=false; if(!!m[r][c+k]!==p2[k]) ok2=false;} if(ok1||ok2) score+=40; }
  for(let c=0;c<size;c++) for(let r=0;r<=size-11;r++){ let ok1=true,ok2=true; for(let k=0;k<11;k++){ if(!!m[r+k][c]!==p1[k]) ok1=false; if(!!m[r+k][c]!==p2[k]) ok2=false;} if(ok1||ok2) score+=40; }
  // rule 4
  let dark=0; for(let r=0;r<size;r++) for(let c=0;c<size;c++) if(m[r][c]) dark++;
  const total=size*size; const pct=(dark*100)/total; const k=Math.floor(Math.abs(pct-50)/5); score+=k*10;
  return score;
}

export function qrMatrix(text: string): Matrix {
  const version = pickVersion(new TextEncoder().encode(text).length);
  const data = interleave(version, encodeData(text, version));
  let best: (boolean|null)[][] | null = null;
  let bestScore = Infinity;
  for (let mask=0; mask<8; mask++){
    const {m,reserved,size}=createMatrix(version);
    placeData(m,reserved,size,data);
    applyMask(m,reserved,size,mask);
    setFormat(m,size,mask);
    const s=penalty(m,size);
    if(s<bestScore){ bestScore=s; best=m.map(row=>row.slice()); }
  }
  const out = best!;
  return out.map(row=>row.map(v=>!!v));
}
