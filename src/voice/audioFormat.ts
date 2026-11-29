export function audioFileExtension(mime: string): 'webm' | 'ogg' | 'mp4' | 'wav' | 'mp3' | 'flac' | null {
  const type = mime.toLowerCase().split(';')[0].trim();
  if (type === 'audio/webm' || type === 'video/webm') return 'webm';
  if (type === 'audio/ogg' || type === 'application/ogg') return 'ogg';
  if (type === 'audio/mp4' || type === 'video/mp4' || type === 'audio/x-m4a' || type === 'audio/m4a') return 'mp4';
  if (type === 'audio/wav' || type === 'audio/x-wav' || type === 'audio/wave') return 'wav';
  if (type === 'audio/mpeg' || type === 'audio/mp3') return 'mp3';
  if (type === 'audio/flac' || type === 'audio/x-flac') return 'flac';
  return null;
}
// Container signature is only a sanity check, not a codec/duration validator.
export function audioHeaderMatches(ext: string, b: Uint8Array): boolean {
  const ascii = (at: number, value: string) => [...value].every((c, i) => b[at+i] === c.charCodeAt(0));
  switch (ext) {
    case 'webm': return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    case 'ogg': return ascii(0, 'OggS');
    case 'mp4': return ascii(4, 'ftyp');
    case 'wav': return ascii(0, 'RIFF') && ascii(8, 'WAVE');
    case 'flac': return ascii(0, 'fLaC');
    case 'mp3': return ascii(0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
    default: return false;
  }
}
