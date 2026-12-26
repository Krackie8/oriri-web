/** An optional photo for something she has done: private, location removed, no points (DEC-003). */
import React from 'react';
import { Camera } from 'lucide-react';
import { cx } from './kit';

/** `label` stands alone; without it the line says what happens to the photo. */
export function PhotoAdd({ busy, onFile, label, of, className = 'mt-3 h-10 px-1' }: { busy?: boolean; onFile: (f: File) => void; label?: string; /** What the photo is of, for a screen reader. */ of?: string; className?: string }) {
  return (
    <label className={cx('inline-flex cursor-pointer items-center gap-1.5 rounded-full text-[14px] text-wb-plum underline-offset-4 hover:underline has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-wb-plum', className, busy && 'pointer-events-none opacity-50')}>
      <Camera aria-hidden className="h-4 w-4" strokeWidth={1.6} /> {label ?? 'Add a photo'}
      {!label && <span className="text-wb-taupe">(optional · private · location removed)</span>}
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label={of && `${label ?? 'Add a photo'} for ${of}`}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
    </label>
  );
}
