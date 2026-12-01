// Búsqueda con cmdk (shadcn Command) dentro del Dialog de Radix.
import { Command as CommandPrimitive } from 'cmdk';
import { SearchIcon } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog';

export function CommandDialog({ open, onOpenChange, children, ...props }: { open: boolean; onOpenChange: (open: boolean) => void; children: React.ReactNode } & React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[10vh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl [&>[data-close]]:hidden">
        <DialogTitle className="sr-only">Buscar en el panel</DialogTitle>
        <DialogDescription className="sr-only">Busca noticias, páginas, archivos y solicitudes, o ve a una sección.</DialogDescription>
        <CommandPrimitive className="flex h-full w-full flex-col overflow-hidden bg-popover text-popover-foreground" {...props}>{children}</CommandPrimitive>
      </DialogContent>
    </Dialog>
  );
}
export const CommandInput = ({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Input>) => (
  <div className="flex items-center gap-2 border-b px-3">
    <SearchIcon className="size-4 shrink-0 opacity-60" aria-hidden="true" />
    <CommandPrimitive.Input className={cn('flex h-12 w-full bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground', className)} {...props} />
  </div>
);
export const CommandList = ({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) => <CommandPrimitive.List className={cn('max-h-[min(440px,60vh)] overflow-y-auto overflow-x-hidden p-1', className)} {...props} />;
export const CommandEmpty = (props: React.ComponentProps<typeof CommandPrimitive.Empty>) => <CommandPrimitive.Empty className="py-6 text-center text-sm text-muted-foreground" {...props} />;
export const CommandGroup = ({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Group>) => (
  <CommandPrimitive.Group className={cn('overflow-hidden p-1 text-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground', className)} {...props} />
);
export const CommandItem = ({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Item>) => (
  <CommandPrimitive.Item className={cn('relative flex cursor-default items-center gap-2 rounded-md px-2 py-2 text-sm outline-none select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:opacity-70', className)} {...props} />
);
