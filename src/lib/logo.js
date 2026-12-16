// Company logo for invoices. Only a small thumbnail is kept (as a data: URL in
// businesses.logo_thumb); the original picture is never uploaded or stored.
const MAX_SIDE = 240;          // plenty for a 150pt-wide logo on a printed invoice
const MAX_CHARS = 100000;      // the database allows 120000

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Could not read that file.'));
    r.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That image could not be opened.'));
    img.src = src;
  });
}

function draw(img, side, opaque) {
  const scale = Math.min(1, side / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (opaque) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// Returns a data URL (PNG when it stays small, so see-through logos keep their
// transparency; otherwise JPEG on white).
export async function makeLogoThumb(file) {
  const ext = String(file.name || '').toLowerCase().split('.').pop();
  const type = file.type || ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' })[ext] || '';
  if (!type.startsWith('image/') || type === 'image/svg+xml') throw new Error('Please choose a PNG or JPEG picture of your logo.');
  if (file.size > 10 * 1024 * 1024) throw new Error('That picture is larger than 10 MB.');
  const img = await loadImage(await readAsDataURL(file));

  for (const side of [MAX_SIDE, 180, 120]) {
    const png = draw(img, side, false).toDataURL('image/png');
    if (png.length <= MAX_CHARS) return png;
    const jpg = draw(img, side, true).toDataURL('image/jpeg', 0.85);
    if (jpg.length <= MAX_CHARS) return jpg;
  }
  throw new Error('That logo is too detailed to shrink. Please try a simpler picture.');
}

// Product picture: a small square-ish JPEG on white (about 160px, a few KB). Only this copy is saved.
export async function makeProductThumb(file) {
  const ext = String(file.name || '').toLowerCase().split('.').pop();
  const type = file.type || ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' })[ext] || '';
  if (!type.startsWith('image/') || type === 'image/svg+xml') throw new Error('Please choose a PNG or JPEG picture.');
  if (file.size > 15 * 1024 * 1024) throw new Error('That picture is larger than 15 MB.');
  const img = await loadImage(await readAsDataURL(file));
  for (const [side, q] of [[160, 0.82], [128, 0.75], [96, 0.7]]) {
    const jpg = draw(img, side, true).toDataURL('image/jpeg', q);
    if (jpg.length <= 55000) return jpg;
  }
  throw new Error('That picture is too detailed to shrink. Please try another one.');
}
