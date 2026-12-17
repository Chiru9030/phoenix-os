'use client';
import * as React from 'react';
import { Menu } from 'lucide-react';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { SideNav } from './NavLinks';

export function MobileMenu() {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        aria-label="Open menu"
        className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#18181C] hover:text-[#FAFAFA] md:hidden"
      >
        <Menu className="h-5 w-5" />
      </DialogTrigger>
      <DialogContent
        title="Navigation"
        className="left-0 top-0 h-dvh max-h-none w-[min(80vw,18rem)] !translate-x-0 !translate-y-0 rounded-none rounded-r-xl border-r border-[#222228] bg-[#09090B]"
      >
        <SideNav onNavigate={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
