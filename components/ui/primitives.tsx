import * as React from 'react';
import { cn } from '@/lib/utils';

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('rounded-xl border border-[#222228] bg-[#111114]', className)} {...p} />
);
export const CardHeader = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('flex items-center justify-between gap-3 px-4 pt-4 pb-2', className)} {...p} />
);
export const CardTitle = ({ className, ...p }: React.HTMLAttributes<HTMLHeadingElement>) => (
  <h3 className={cn('text-sm font-semibold tracking-tight text-[#FAFAFA]', className)} {...p} />
);
export const CardBody = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('px-4 pb-4 pt-1', className)} {...p} />
);

const TONES = {
  gold: 'border-[#F97316]/40 bg-[#F97316]/10 text-[#FB923C]',
  accent: 'border-[#F97316]/40 bg-[#F97316]/10 text-[#FB923C]',
  arcane: 'border-[#2E2E36] bg-[#18181C] text-[#A1A1AA]',
  ember: 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#F87171]',
  sage: 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#4ADE80]',
  muted: 'border-[#222228] bg-[#18181C] text-[#A1A1AA]',
} as const;

export function Badge({ tone = 'muted', className, ...p }: React.HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof TONES }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium', TONES[tone], className)}
      {...p}
    />
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input
    ref={ref}
    className={cn('h-9 w-full rounded-lg border border-[#222228] bg-[#18181C] px-3 text-sm text-[#FAFAFA] placeholder:text-[#71717A] transition-colors focus:border-[#F97316]', className)}
    {...p}
  />
));
Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea
    ref={ref}
    className={cn('min-h-[84px] w-full rounded-lg border border-[#222228] bg-[#18181C] px-3 py-2 text-sm text-[#FAFAFA] placeholder:text-[#71717A] transition-colors focus:border-[#F97316]', className)}
    {...p}
  />
));
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => (
  <select
    ref={ref}
    className={cn('h-9 w-full rounded-lg border border-[#222228] bg-[#18181C] px-3 text-sm text-[#FAFAFA] transition-colors focus:border-[#F97316]', className)}
    {...p}
  />
));
Select.displayName = 'Select';

export const Label = ({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) => (
  <label className={cn('mb-1.5 block text-xs font-medium text-[#A1A1AA]', className)} {...p} />
);

export const Skeleton = ({ className }: { className?: string }) => (
  <div className={cn('animate-pulse rounded-lg bg-[#18181C]', className)} />
);

/** Crisp HUD progress bar. */
export function Bar({
  value,
  max = 100,
  tone = 'gold',
  className,
  label,
}: {
  value: number;
  max?: number;
  tone?: 'gold' | 'accent' | 'arcane' | 'ember' | 'sage';
  className?: string;
  label?: string;
}) {
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  const fill =
    tone === 'gold' || tone === 'accent'
      ? 'bg-[#F97316]'
      : tone === 'ember'
      ? 'bg-[#EF4444]'
      : tone === 'sage'
      ? 'bg-[#22C55E]'
      : 'bg-[#A1A1AA]';
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn('relative h-1.5 w-full overflow-hidden rounded-full bg-[#222228]', className)}
    >
      <div className={cn('h-full rounded-full transition-[width] duration-500 ease-out', fill)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[#222228] bg-[#111114]/60 px-6 py-10 text-center">
      {icon && <div className="text-[#71717A]">{icon}</div>}
      <p className="text-sm font-semibold text-[#FAFAFA]">{title}</p>
      {children && <p className="max-w-sm text-xs text-[#A1A1AA]">{children}</p>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-[#222228] pb-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-[#A1A1AA]">{subtitle}</p>}
      </div>
      {actions}
    </header>
  );
}
