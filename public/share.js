/** Share poster, drawn locally on a 1080x1350 canvas. Nothing is uploaded. */

const W = 1080;
const H = 1350;
const CREAM = '#F3EBD8';
const INK = '#211E1C';
const RUST = '#D13825';
const SLATE = '#2E4A3E';
export const DISPLAY = 'Impact, "Haettenschweiler", "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", sans-serif-condensed, sans-serif';
const BODY = '"Courier New", Courier, monospace';

/** Greedy wrap that also breaks single words wider than the line. */
function wrap(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (line && ctx.measureText(line + char).width > maxWidth) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Largest font size at which the text fits the box; at the floor size, extra lines are cut with an ellipsis. */
function fit(ctx, text, { width, height, max, min, family, leading = 1.08 }) {
  for (let size = max; ; size -= 2) {
    ctx.font = `${size}px ${family}`;
    const lines = wrap(ctx, text, width);
    const step = size * leading;
    if (lines.length * step <= height) return { size, step, lines };
    if (size <= min) {
      const kept = lines.slice(0, Math.max(1, Math.floor(height / step)));
      let last = kept.at(-1);
      while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
      kept[kept.length - 1] = `${last}…`;
      return { size, step, lines: kept };
    }
  }
}

function halftone(ctx, x, y, w, h, color, spacing, radius) {
  ctx.fillStyle = color;
  for (let row = 0; row * spacing < h; row++) {
    for (let cx = x + (row % 2) * (spacing / 2); cx < x + w; cx += spacing) {
      // Dots shrink toward the top, like a tired photocopier.
      const r = radius * (0.25 + 0.75 * ((row * spacing) / h));
      ctx.beginPath();
      ctx.arc(cx, y + row * spacing, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ text:string, metric:{label:string,value:string}|null, image:HTMLImageElement,
 *   demo:boolean, demoStamp:string, tagline:string, windowNote:string, disclaimer:string }} card
 */
export function drawPoster(canvas, card) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = SLATE;
  ctx.fillRect(40, 220, W - 80, 610);
  halftone(ctx, 40, 220, W - 80, 610, '#1b3128', 22, 9);

  // Misregistered masthead: rust plate slightly off the ink plate.
  ctx.font = `150px ${DISPLAY}`;
  ctx.fillStyle = RUST;
  ctx.fillText('HEVY PET', 49, 34, W - 80);
  ctx.fillStyle = INK;
  ctx.fillText('HEVY PET', 40, 28, W - 80);
  ctx.font = `bold 30px ${BODY}`;
  ctx.fillText(card.tagline, 44, 182, W - 88);

  const { image } = card;
  const ratio = image.naturalWidth / image.naturalHeight || 1;
  const starH = Math.min(630, 900 / ratio);
  const starW = starH * ratio;
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(W / 2, 525, 280, 0, Math.PI * 2);
  ctx.fill();
  ctx.drawImage(image, (W - starW) / 2, 850 - starH, starW, starH);

  ctx.fillStyle = INK;
  ctx.fillRect(40, 850, W - 80, 14);
  const headline = fit(ctx, card.text.toUpperCase(), {
    width: W - 88, height: card.metric ? 262 : 340, max: 100, min: 34, family: DISPLAY,
  });
  ctx.font = `${headline.size}px ${DISPLAY}`;
  headline.lines.forEach((line, i) => ctx.fillText(line, 44, 884 + i * headline.step));

  ctx.font = `bold 30px ${BODY}`;
  ctx.fillText(card.windowNote, 44, card.metric ? 1156 : 1240, W - 88);

  if (card.metric) {
    ctx.fillStyle = RUST;
    ctx.fillRect(40, 1196, W - 80, 76);
    ctx.fillStyle = CREAM;
    const metric = fit(ctx, `${card.metric.value} · ${card.metric.label}`.toUpperCase(), {
      width: W - 130, height: 60, max: 50, min: 26, family: DISPLAY,
    });
    ctx.font = `${metric.size}px ${DISPLAY}`;
    ctx.fillText(metric.lines[0], 62, 1234 - metric.size / 2);
  }

  ctx.fillStyle = INK;
  const small = fit(ctx, card.disclaimer, { width: W - 88, height: 56, max: 24, min: 18, family: BODY, leading: 1.15 });
  ctx.font = `${small.size}px ${BODY}`;
  small.lines.forEach((line, i) => ctx.fillText(line, 44, 1290 + i * small.step));

  if (card.demo) {
    ctx.save();
    ctx.translate(W - 250, 300);
    ctx.rotate(0.2);
    ctx.fillStyle = CREAM;
    ctx.fillRect(-190, -55, 380, 110);
    ctx.strokeStyle = RUST;
    ctx.lineWidth = 10;
    ctx.strokeRect(-190, -55, 380, 110);
    ctx.fillStyle = RUST;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `60px ${DISPLAY}`;
    ctx.fillText(card.demoStamp, 0, 4, 350);
    ctx.restore();
  }
}
