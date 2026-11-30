import React from 'react';
import { BookOpen } from 'lucide-react';
import { BookCategory } from '../types/library';

const CATEGORY_PALETTE: Record<
  BookCategory,
  { bg: string; spine: string; text: string; border: string }
> = {
  Science: {
    bg: 'bg-[#EEF6F6]',
    spine: 'bg-[#0D7377]',
    text: 'text-[#0A4F52]',
    border: 'border-[#C5E0E0]',
  },
  History: {
    bg: 'bg-[#F6F1E7]',
    spine: 'bg-[#8B5E34]',
    text: 'text-[#5C3D20]',
    border: 'border-[#E2D6C1]',
  },
  'Social Science': {
    bg: 'bg-[#EEF2F7]',
    spine: 'bg-[#1B365D]',
    text: 'text-[#0F2342]',
    border: 'border-[#CBD5E1]',
  },
  'General Knowledge & Quiz': {
    bg: 'bg-[#F4F3EE]',
    spine: 'bg-[#3F6212]',
    text: 'text-[#2D470D]',
    border: 'border-[#D9DEC9]',
  },
  'Stories & Literature': {
    bg: 'bg-[#F5EFEF]',
    spine: 'bg-[#7C2D12]',
    text: 'text-[#5B210D]',
    border: 'border-[#E5D3D3]',
  },
  'Kannada Books': {
    bg: 'bg-[#F7F2E8]',
    spine: 'bg-[#B45309]',
    text: 'text-[#78350F]',
    border: 'border-[#E6D5B8]',
  },
  'Reference Books': {
    bg: 'bg-[#EDF2F4]',
    spine: 'bg-[#0F2342]',
    text: 'text-[#0F2342]',
    border: 'border-[#CFD8DC]',
  },
  Others: {
    bg: 'bg-[#F3F2EE]',
    spine: 'bg-[#475569]',
    text: 'text-[#334155]',
    border: 'border-[#DCD9D0]',
  },
};

interface Props {
  title: string;
  category: BookCategory;
  ddc?: string;
  size?: 'sm' | 'lg';
}

/**
 * Clean typographic book-spine placeholder (never uses fake cover photos).
 */
export const BookCoverPlaceholder: React.FC<Props> = ({
  title,
  category,
  ddc,
  size = 'sm',
}) => {
  const palette = CATEGORY_PALETTE[category] || CATEGORY_PALETTE.Others;

  if (size === 'sm') {
    return (
      <div
        className={`relative flex h-14 w-11 shrink-0 overflow-hidden rounded-md border ${palette.bg} ${palette.border}`}
        aria-hidden="true"
      >
        <div className={`w-1.5 shrink-0 ${palette.spine}`} />
        <div className="flex flex-1 flex-col items-center justify-center px-1">
          <BookOpen className={`h-4 w-4 ${palette.text} opacity-80`} />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative flex aspect-[3/4] w-full max-w-[220px] overflow-hidden rounded-lg border ${palette.bg} ${palette.border} shadow-sm`}
    >
      <div className={`w-3.5 shrink-0 ${palette.spine}`} />
      <div className="flex flex-1 flex-col justify-between p-5">
        <div className="flex items-center justify-between text-[11px] font-medium tracking-wide text-slate-600">
          <span className="truncate">{category}</span>
          {ddc && <span className="font-mono tabular-nums">{ddc}</span>}
        </div>
        <div className="my-auto py-4">
          <p
            className={`font-serif text-lg font-semibold leading-snug ${palette.text} line-clamp-5`}
          >
            {title}
          </p>
        </div>
        <div className="flex items-center justify-between border-t border-black/10 pt-2.5 text-[11px] text-slate-500">
          <span>St. Dominic&apos;s Library</span>
          <BookOpen className="h-3.5 w-3.5 opacity-70" />
        </div>
      </div>
    </div>
  );
};
