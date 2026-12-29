/** Small browser helpers shared by the share dialog and the report. */

export async function loadImage(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** The picture plus where to get your own; some share targets refuse the pair, and then the picture goes alone. */
export function shareFile(file, text) {
  const full = { files: [file], text, url: `${location.origin}/` };
  return navigator.share(navigator.canShare?.(full) ? full : { files: [file] });
}

export function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
