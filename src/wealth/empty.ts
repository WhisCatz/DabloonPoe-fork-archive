// Public reference images at the pinned upstream revision; MIT notices accompany this data.
// Match the whole grey placeholder, including the counter area. Darkness alone is insufficient.
import references from "./empty-templates.json";
import type { ImageData } from "./glyphs";
const templates = references.map(t => ({ ...t, pixels: Uint8Array.from(atob(t.data), c => c.charCodeAt(0)) }));
export function recognizedEmpty(image: ImageData, slot: string, x: number, y: number): boolean {
  // The image can be only the left part of the game window.
  const height = (image.game ?? image).height, scale = height / 1440;
  for (const ref of templates) {
    if (ref.slot !== slot || ref.height !== height) continue;
    for (let oy=-16; oy<=16; oy++) for (let ox=-16; ox<=16; ox++) {
      let index=0, difference=0, failed=false;
      for (let yy=8; yy<84 && !failed; yy+=4) for (let xx=8; xx<84; xx+=4) {
        const px=x+ox+Math.round(xx*scale), py=y+oy+Math.round(yy*scale);
        if (px<0 || py<0 || px>=image.width || py>=image.height) { failed=true; break; }
        const i=(py*image.width+px)*4;
        for (let c=0;c<3;c++) {
          const delta=Math.abs(image.data[i+c]! - ref.pixels[index++]!);
          difference+=delta;
          if (delta>12 || difference>3*index) { failed=true; break; }
        }
        if (failed) break;
      }
      if (!failed && index===ref.pixels.length) return true;
    }
  }
  return false;
}
