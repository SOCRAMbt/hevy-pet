/** Share images, drawn locally on a 1080 wide canvas (1350 or 1920 tall). Nothing is uploaded. */

import { exerciseLines, formatWhen, moreLine, postStats } from './feed.js';
import { withUnits } from './logic.js';

const W = 1080;
/** Printed on every exported image: a picture that travels has to say where it came from. */
export const SITE = 'hevy-pet.onrender.com';
const PAGE = '#f7f9fb';
const CARD = '#ffffff';
const CHIP = '#f2f4f7';
const LINE = '#e6e9ed';
const TEXT = '#191a1b';
const MUTED = '#686e74';
const PRIMARY = '#008cff';
const PRIMARY_FILL = '#0071ce';
const STRIKE = '#e5383b';
export const FONT = '"Figtree", -apple-system, BlinkMacSystemFont, Roboto, "Segoe UI", sans-serif';
const font = (size, weight = 400) => `${weight} ${size}px ${FONT}`;
const LEFT = 88;
const INNER = W - LEFT * 2;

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

/** Cuts the kept lines and ends the last one with an ellipsis when some were left out. */
function clamp(ctx, lines, max, width) {
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  let last = kept.at(-1);
  while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
  kept[kept.length - 1] = `${last}…`;
  return kept;
}

/** Largest font size at which the text fits the box; at the floor size, extra lines are cut. */
function fit(ctx, text, { width, height, max, min, weight = 700, leading = 1.18 }) {
  const whole = /^[\d.,]+ (kg|lb)$/.test(text);
  for (let size = max; ; size -= 2) {
    ctx.font = font(size, weight);
    const lines = wrap(ctx, text, width);
    const step = size * leading;
    if (lines.length * step <= height && (!whole || lines.length === 1 || size <= 40)) return { size, step, lines };
    if (size <= min) return { size, step, lines: clamp(ctx, lines, Math.max(1, Math.floor(height / step)), width) };
  }
}

/** Single line of text, cut to the width. */
function line(ctx, text, x, y, width, size, weight = 400, color = TEXT) {
  ctx.font = font(size, weight);
  ctx.fillStyle = color;
  ctx.fillText(clamp(ctx, wrap(ctx, text, width), 1, width)[0] ?? '', x, y);
}

function box(ctx, x, y, w, h, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

function circle(ctx, image, x, y, size) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  if (image) ctx.drawImage(image, x, y, size, size);
  ctx.restore();
}

/** Page, card, the crossed-out name header and the footer with our own mark. */
function frame(ctx, H, card, when) {
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = PAGE;
  ctx.fillRect(0, 0, W, H);
  box(ctx, 40, 40, W - 80, H - 200, 28, CARD);

  circle(ctx, card.avatar, LEFT, 80, 112);
  const x = LEFT + 140;
  const room = W - LEFT - x - (card.demo ? 250 : 0);
  const gorilla = card.gorilla ?? 'GORILLA';
  ctx.font = font(42, 700);
  const nameRoom = Math.max(100, room - ctx.measureText(gorilla).width - 18);
  ctx.font = font(38);
  const name = clamp(ctx, wrap(ctx, card.you ?? 'you', nameRoom), 1, nameRoom)[0] ?? '';
  const nameWidth = ctx.measureText(name).width;
  ctx.fillStyle = MUTED;
  ctx.fillText(name, x, 95);
  ctx.fillStyle = STRIKE;
  ctx.fillRect(x - 4, 116, nameWidth + 8, 4);
  ctx.font = font(42, 700);
  ctx.fillStyle = TEXT;
  ctx.fillText(gorilla, x + nameWidth + 18, 92);
  line(ctx, when, x, 148, W - LEFT - x, 30, 400, MUTED);

  if (card.demo) {
    ctx.font = font(26, 700);
    const width = ctx.measureText(card.demoStamp).width + 40;
    box(ctx, W - LEFT - width, 86, width, 52, 26, CHIP);
    ctx.fillStyle = MUTED;
    ctx.fillText(card.demoStamp, W - LEFT - width + 20, 99);
  }

  // Footer: wordmark, tagline, disclaimer.
  const base = H - 126;
  line(ctx, 'HEVY', LEFT - 40, base, 200, 44, 800);
  const tagX = LEFT - 40 + ctx.measureText('HEVY').width + 14;
  ctx.font = font(44, 800);
  const pet = ctx.measureText('PET').width;
  box(ctx, tagX, base - 6, pet + 24, 56, 12, PRIMARY_FILL);
  ctx.fillStyle = '#fff';
  ctx.fillText('PET', tagX + 12, base);
  const after = tagX + pet + 48;
  line(ctx, card.tagline, after, base - 8, W - 48 - after, 26, 600, MUTED);
  line(ctx, SITE, after, base + 26, W - 48 - after, 32, 800, PRIMARY_FILL);
  const small = fit(ctx, card.disclaimer, { width: W - 96, height: 52, max: 22, min: 16, weight: 400, leading: 1.15 });
  ctx.font = font(small.size);
  ctx.fillStyle = MUTED;
  small.lines.forEach((text, i) => ctx.fillText(text, LEFT - 40, H - 62 + i * small.step));
}

/** The mascot, as large as the free box allows. */
function star(ctx, image, top, height) {
  if (!image || height < 120) return;
  box(ctx, LEFT, top, INNER, height, 20, CHIP);
  const ratio = image.naturalWidth / image.naturalHeight || 1;
  const h = Math.min(height - 20, (INNER - 40) / ratio);
  ctx.drawImage(image, (W - h * ratio) / 2, top + height - h, h * ratio, h);
}

/**
 * The pinned roast.
 * @param {HTMLCanvasElement} canvas
 * @param {{ text:string, image:HTMLImageElement, avatar?:HTMLImageElement,
 *   you?:string, gorilla?:string, demo:boolean, demoStamp:string, tagline:string, windowNote:string, disclaimer:string }} card
 */
export function drawPoster(canvas, card) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  const H = canvas.height || 1350;
  frame(ctx, H, card, card.windowNote);

  const headline = fit(ctx, card.text, { width: INNER, height: H > 1350 ? 560 : 370, max: 80, min: 34 });
  ctx.font = font(headline.size, 700);
  ctx.fillStyle = TEXT;
  headline.lines.forEach((text, i) => ctx.fillText(text, LEFT, 230 + i * headline.step));
  let y = 230 + headline.lines.length * headline.step + 24;

  star(ctx, card.image, y, H - 200 - y);
}

/**
 * One stolen workout.
 * @param {HTMLCanvasElement} canvas
 * @param {{ post:any, lang:string, strings:any, image?:HTMLImageElement, avatar?:HTMLImageElement,
 *   you:string, gorilla:string, demo:boolean, demoStamp:string, tagline:string, disclaimer:string, unit?:string,
 *   arts?:(HTMLImageElement|null)[] }} card
 */
export function drawStolenPost(canvas, card) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  const H = canvas.height || 1350;
  const { post, strings, lang } = card;
  frame(ctx, H, card, formatWhen(post.startTime, lang));

  // At 4:5 he stands beside the title and the numbers. A story has room for him underneath.
  const tall = H > 1350;
  const side = tall ? 0 : 250;
  if (!tall && card.image) {
    const ratio = card.image.naturalWidth / card.image.naturalHeight || 1;
    const h = Math.min(290, side / ratio);
    ctx.drawImage(card.image, W - LEFT - h * ratio, 180 + 290 - h, h * ratio, h);
  }

  let y = 232;
  const title = fit(ctx, post.title || strings.untitled, { width: INNER - side, height: 130, max: 56, min: 40 });
  ctx.font = font(title.size, 700);
  ctx.fillStyle = TEXT;
  title.lines.forEach((text, i) => ctx.fillText(text, LEFT, y + i * title.step));
  y += title.lines.length * title.step + 26;

  const stats = postStats(post, lang, strings, card.unit);
  stats.forEach(([label, value], i) => {
    // A fourth figure (records) needs narrower columns and a smaller size, or the values get cut.
    const four = stats.length > 3;
    const column = (INNER - (four && !tall ? 230 : side)) / Math.max(3, stats.length);
    const x = LEFT + i * column;
    line(ctx, label, x, y, column - 8, 28, 400, MUTED);
    line(ctx, value, x, y + 40, column - 8, four ? 34 : 42, 700);
  });
  y += 122;

  for (const [i, text] of exerciseLines(post, strings).entries()) {
    // His own drawings, never Hevy's pictures: a cross-origin image would block the PNG export.
    box(ctx, LEFT, y, 92, 92, 46, CHIP);
    if (card.arts?.[i]) {
      circle(ctx, card.arts[i], LEFT, y, 92);
      circle(ctx, card.avatar, LEFT + 60, y + 58, 40);
    }
    else {
      ctx.fillStyle = MUTED;
      ctx.fillRect(LEFT + 26, y + 44, 40, 5);
      ctx.fillRect(LEFT + 22, y + 32, 9, 29);
      ctx.fillRect(LEFT + 61, y + 32, 9, 29);
    }
    line(ctx, text, LEFT + 122, y + 27, INNER - 122, 36);
    y += 108;
  }
  const more = moreLine(post, strings);
  if (more) {
    line(ctx, more, LEFT, y + 4, INNER, 28, 400, MUTED);
    y += 48;
  }

  y += 12;
  ctx.fillStyle = LINE;
  ctx.fillRect(LEFT, y, INNER, 2);
  y += 28;
  const said = fit(ctx, withUnits(post.comment?.[lang], lang, card.unit), { width: INNER - 138, height: tall ? 420 : Math.max(120, H - 200 - y - 100), max: tall ? 60 : 56, min: 28, weight: 500 });
  const bubble = 74 + said.lines.length * said.step;
  circle(ctx, card.avatar, LEFT, y, 72);
  box(ctx, LEFT + 90, y, INNER - 90, bubble, 24, CHIP);
  line(ctx, card.gorilla, LEFT + 114, y + 18, INNER - 140, 30, 700, PRIMARY);
  ctx.font = font(said.size);
  ctx.fillStyle = TEXT;
  said.lines.forEach((text, i) => ctx.fillText(text, LEFT + 114, y + 60 + i * said.step));
  y += bubble + 24;

  if (tall) star(ctx, card.image, y, H - 200 - y);
}

/** Size and height of one bubble of the argument. */
function bubbleBox(ctx, text, max) {
  const said = fit(ctx, text, { width: INNER - 146, height: max * 6, max, min: 26, weight: 500 });
  return { said, tall: 76 + said.lines.length * said.step };
}

/** A chat bubble in his colours or in yours. Returns where the next one starts. */
function chat(ctx, card, y, name, text, mine, max) {
  const width = INNER - 90;
  const x = mine ? LEFT : LEFT + 90;
  const { said, tall } = bubbleBox(ctx, text, max);
  if (!mine) circle(ctx, card.avatar, LEFT, y, 72);
  box(ctx, x, y, width, tall, 26, mine ? '#e3f1ff' : CHIP);
  line(ctx, name, x + 28, y + 18, width - 56, 30, 700, mine ? PRIMARY_FILL : TEXT);
  ctx.font = font(said.size, 500);
  ctx.fillStyle = TEXT;
  said.lines.forEach((part, i) => ctx.fillText(part, x + 28, y + 60 + i * said.step));
  return y + tall + 24;
}

/**
 * The argument: the post, what he said, what you answered and his comeback. 1080 x 1350 or 1920.
 * @param {HTMLCanvasElement} canvas
 * @param {{ post:any, lang:string, unit:string, strings:any, reply:any, image?:HTMLImageElement, avatar?:HTMLImageElement,
 *   you:string, gorilla:string, demo:boolean, demoStamp:string, tagline:string, disclaimer:string }} card
 */
export function drawArgument(canvas, card) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  const H = canvas.height || 1350;
  const tall = H > 1350;
  const { post, strings, lang, unit, reply } = card;
  frame(ctx, H, card, formatWhen(post.startTime, lang));
  // At 4:5 he stands beside the title, large; a story has room for him underneath.
  const side = tall ? 0 : 270;
  if (!tall && card.image) {
    const ratio = card.image.naturalWidth / card.image.naturalHeight || 1;
    const h = Math.min(300, side / ratio);
    ctx.drawImage(card.image, W - LEFT - h * ratio, 180 + 300 - h, h * ratio, h);
  }
  const title = fit(ctx, post.title || strings.untitled, { width: INNER - side, height: 200, max: tall ? 64 : 60, min: 38 });
  ctx.font = font(title.size, 700);
  ctx.fillStyle = TEXT;
  title.lines.forEach((text, i) => ctx.fillText(text, LEFT, 232 + i * title.step));
  const start = tall ? 232 + title.lines.length * title.step + 36 : 500;
  const bubbles = [
    [card.gorilla, withUnits(post.comment?.[lang], lang, unit), false],
    [strings.youName, withUnits(reply.you?.[lang], lang, unit), true],
    [card.gorilla, withUnits(reply.him?.[lang], lang, unit), false],
  ];
  // The largest words that still leave the card whole.
  const bottom = tall ? H - 640 : H - 200;
  let size = 60;
  while (size > 28 && start + bubbles.reduce((sum, [, text]) => sum + bubbleBox(ctx, text, size).tall + 24, 0) > bottom) size -= 2;
  let y = start;
  for (const [name, text, mine] of bubbles) y = chat(ctx, card, y, name, text, mine, size);
  if (tall) star(ctx, card.image, y, H - 200 - y);
}

/**
 * The custody agreement, signed. 1080 x 1350 or 1920.
 * @param {HTMLCanvasElement} canvas
 * @param {{ heading:string, clauses:string[], signed:string, stamp:string, window:string, image?:HTMLImageElement,
 *   avatar?:HTMLImageElement, you:string, gorilla:string, demo:boolean, demoStamp:string, tagline:string, disclaimer:string }} card
 */
export function drawCustody(canvas, card) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  const H = canvas.height || 1350;
  const tall = H > 1350;
  frame(ctx, H, card, card.window);
  const heading = fit(ctx, card.heading, { width: INNER, height: tall ? 260 : 190, max: tall ? 110 : 84, min: 48, weight: 900, leading: 1.05 });
  ctx.font = font(heading.size, 900);
  ctx.fillStyle = TEXT;
  heading.lines.forEach((text, i) => ctx.fillText(text, LEFT, 236 + i * heading.step));
  let y = 236 + heading.lines.length * heading.step + 20;
  ctx.fillRect(LEFT, y, INNER, 4);
  y += 36;
  for (const clause of card.clauses) {
    const body = fit(ctx, clause, { width: INNER, height: tall ? 300 : 190, max: tall ? 60 : 44, min: 28, weight: 500 });
    ctx.font = font(body.size, 500);
    ctx.fillStyle = TEXT;
    body.lines.forEach((text, i) => ctx.fillText(text, LEFT, y + i * body.step));
    y += body.lines.length * body.step + 28;
  }
  // Two signatures: yours crossed out, his written over the line.
  y += 36;
  ctx.fillStyle = LINE;
  ctx.fillRect(LEFT, y + 56, 400, 3);
  ctx.fillRect(W - LEFT - 400, y + 56, 400, 3);
  line(ctx, card.you, LEFT, y, 400, 40, 500);
  ctx.fillStyle = STRIKE;
  ctx.fillRect(LEFT - 4, y + 22, Math.min(400, ctx.measureText(card.you).width) + 8, 4);
  line(ctx, card.gorilla, W - LEFT - 400, y, 400, 46, 900, PRIMARY_FILL);
  y += 80;
  line(ctx, card.signed, LEFT, y, INNER, 30, 400, MUTED);
  y += 56;
  ctx.save();
  ctx.translate(LEFT + 20, y + 30);
  ctx.rotate(-0.09);
  ctx.font = font(52, 900);
  const stamp = ctx.measureText(card.stamp).width;
  ctx.strokeStyle = STRIKE;
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, stamp + 40, 84);
  ctx.fillStyle = STRIKE;
  ctx.fillText(card.stamp, 20, 14);
  ctx.restore();
  // He celebrates beside the stamp, as large as the rest of the card allows.
  // In a story he takes the whole space under the stamp.
  if (tall) return star(ctx, card.image, y + 130, H - 200 - y - 150);
  const room = Math.min(460, H - 200 - y);
  if (card.image && room > 120) {
    const ratio = card.image.naturalWidth / card.image.naturalHeight || 1;
    const h = Math.min(room, 420 / ratio);
    ctx.drawImage(card.image, W - LEFT - h * ratio, H - 200 - h, h * ratio, h);
  }
}

/** Story colours: ground, text, soft text. All text on them passes AA at the sizes used. */
const GROUNDS = [['#0071ce', '#ffffff'], ['#191a1b', '#ffffff'], ['#ffd23f', '#191a1b'], ['#b3261e', '#ffffff'], ['#0b6b42', '#ffffff']];

/**
 * One card of the Gorilla Report, 1080 x 1920.
 * @param {HTMLCanvasElement} canvas
 * @param {{ big:string, label:string, line:string, index:number, title:string, window:string, image?:HTMLImageElement,
 *   avatar?:HTMLImageElement, you:string, gorilla:string, demo:boolean, demoStamp:string, tagline:string, disclaimer:string }} card
 */
export function drawReportCard(canvas, card) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  const [ground, ink] = GROUNDS[card.index % GROUNDS.length];
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, W, 1920);

  circle(ctx, card.avatar, LEFT, 90, 104);
  line(ctx, card.title, LEFT + 132, 96, INNER - 132, 44, 800, ink);
  line(ctx, card.window, LEFT + 132, 152, INNER - 132, 30, 400, ink);

  ctx.textAlign = 'center';
  const middle = W / 2;
  const block = (text, y, options) => {
    const fitted = fit(ctx, text, options);
    ctx.font = font(fitted.size, options.weight);
    fitted.lines.forEach((part, i) => ctx.fillText(part, middle, y + i * fitted.step));
    return y + fitted.lines.length * fitted.step;
  };
  ctx.fillStyle = ink;
  let y = block(card.big, 300, { width: INNER, height: 420, max: 250, min: 72, weight: 900, leading: 1.02 }) + 20;
  y = block(card.label, y, { width: INNER, height: 150, max: 58, min: 36, weight: 600 }) + 36;

  const said = fit(ctx, card.line, { width: INNER - 80, height: 260, max: 48, min: 30, weight: 600 });
  const bubble = 56 + said.lines.length * said.step;
  box(ctx, LEFT, y, INNER, bubble, 32, CARD);
  ctx.font = font(said.size, 600);
  ctx.fillStyle = TEXT;
  said.lines.forEach((part, i) => ctx.fillText(part, middle, y + 30 + i * said.step));
  y += bubble + 30;

  const room = 1700 - y;
  if (card.image && room > 160) {
    const ratio = card.image.naturalWidth / card.image.naturalHeight || 1;
    const h = Math.min(room, INNER / ratio);
    ctx.drawImage(card.image, middle - (h * ratio) / 2, 1700 - h, h * ratio, h);
  }

  // Footer: whose account it was, whose report it is now, and the honest small print.
  ctx.fillStyle = CARD;
  ctx.fillRect(0, 1700, W, 220);
  ctx.textAlign = 'left';
  ctx.font = font(34);
  const name = clamp(ctx, wrap(ctx, card.you, 380), 1, 380)[0] ?? '';
  const width = ctx.measureText(name).width;
  ctx.fillStyle = MUTED;
  ctx.fillText(name, LEFT, 1726);
  ctx.fillStyle = STRIKE;
  ctx.fillRect(LEFT - 4, 1745, width + 8, 4);
  line(ctx, card.gorilla, LEFT + width + 18, 1724, INNER - width - 18, 38, 800);
  line(ctx, `${SITE} · ${card.demo ? card.demoStamp : card.tagline}`, LEFT, 1786, INNER, 30, 700, PRIMARY_FILL);
  const small = fit(ctx, card.disclaimer, { width: INNER, height: 60, max: 24, min: 18, weight: 400, leading: 1.15 });
  ctx.font = font(small.size);
  ctx.fillStyle = MUTED;
  small.lines.forEach((part, i) => ctx.fillText(part, LEFT, 1840 + i * small.step));
}
