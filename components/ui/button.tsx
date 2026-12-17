import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-body text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-45 active:scale-[0.99]',
  {
    variants: {
      variant: {
        primary: 'bg-[#F97316] text-zinc-950 hover:bg-[#FB923C]',
        gold: 'bg-[#F97316] text-zinc-950 hover:bg-[#FB923C]',
        arcane: 'border border-[#2E2E36] bg-[#18181C] text-[#FAFAFA] hover:bg-[#1E1E24]',
        outline: 'border border-[#222228] bg-[#18181C] text-[#FAFAFA] hover:border-[#2E2E36] hover:bg-[#1E1E24]',
        ghost: 'text-[#A1A1AA] hover:bg-[#18181C] hover:text-[#FAFAFA]',
        danger: 'bg-[#EF4444] text-white hover:bg-[#F87171]',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-9 px-4',
        lg: 'h-11 px-5 text-sm',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: { variant: 'outline', size: 'md' },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, loading, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = 'Button';
export { buttonVariants };
