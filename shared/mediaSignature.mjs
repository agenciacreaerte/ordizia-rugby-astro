export function signatureMatches(type, prefix) {
  const ascii = new TextDecoder().decode(prefix);
  if (type === 'image/jpeg') return prefix[0]===255 && prefix[1]===216 && prefix[2]===255;
  if (type === 'image/png') return prefix.slice(0,8).join(',')==='137,80,78,71,13,10,26,10';
  if (type === 'image/gif') return /^GIF8[79]a/.test(ascii);
  if (type === 'image/webp') return ascii.startsWith('RIFF') && ascii.slice(8,12)==='WEBP';
  if (type === 'image/avif') return ascii.slice(4,8)==='ftyp' && /avif|avis/.test(ascii.slice(8));
  if (type === 'video/mp4') return ascii.slice(4,8)==='ftyp' && !/avif|avis/.test(ascii.slice(8));
  if (type === 'video/webm') return prefix.slice(0,4).join(',')==='26,69,223,163';
  return false;
}
