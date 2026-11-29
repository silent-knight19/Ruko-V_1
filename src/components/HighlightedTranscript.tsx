import type { DetectedFlag, Language } from '../types';

interface HighlightedTranscriptProps {
  transcript: string;
  flags: DetectedFlag[];
  lang: Language;
}

export function HighlightedTranscript({
  transcript,
  flags,
  lang,
}: HighlightedTranscriptProps) {
  if (!transcript) return null;

  // Merge overlapping spans so slicing is safe
  const sorted = [...flags].sort((a, b) => a.startIndex - b.startIndex);
  const nonOverlapping: DetectedFlag[] = [];
  let lastEnd = 0;
  for (const f of sorted) {
    if (f.startIndex >= lastEnd) {
      nonOverlapping.push(f);
      lastEnd = f.endIndex;
    }
  }

  const parts: Array<{ text: string; flag?: DetectedFlag }> = [];
  let cursor = 0;
  for (const f of nonOverlapping) {
    if (f.startIndex > cursor) {
      parts.push({ text: transcript.slice(cursor, f.startIndex) });
    }
    parts.push({ text: transcript.slice(f.startIndex, f.endIndex), flag: f });
    cursor = f.endIndex;
  }
  if (cursor < transcript.length) {
    parts.push({ text: transcript.slice(cursor) });
  }

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
      <div className="mb-2 text-sm font-bold text-stone-700">
        {lang === 'hi' ? 'Ruko को ये खतरे के शब्द मिले:' : 'Why Ruko thinks so (flagged words):'}
      </div>
      <p className="text-lg leading-relaxed text-stone-900">
        {parts.map((part, idx) =>
          part.flag ? (
            <mark
              key={idx}
              className="mx-0.5 inline-block rounded-md bg-red-100 px-1.5 py-0.5 font-bold text-red-900 ring-1 ring-red-300"
              title={lang === 'hi' ? part.flag.labelHi : part.flag.labelEn}
            >
              {part.text}
            </mark>
          ) : (
            <span key={idx}>{part.text}</span>
          )
        )}
      </p>

      {nonOverlapping.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {Array.from(
            new Map(
              nonOverlapping.map((f) => [
                f.category,
                lang === 'hi' ? f.labelHi : f.labelEn,
              ])
            ).entries()
          ).map(([cat, label]) => (
            <span
              key={cat}
              className="rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-800 ring-1 ring-red-200"
            >
              ⚑ {label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
