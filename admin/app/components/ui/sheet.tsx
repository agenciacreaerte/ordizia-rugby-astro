// Panel lateral (shadcn Sheet) sobre el Dialog de Radix: cajón del menú en el móvil y fichas de detalle.
import * as SheetPrimitive from '@radix-ui/react-dialog';
import { XIcon } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useRestoreFocus } from './focus';

export const Sheet = SheetPrimitive.Root;

export function SheetContent({ className, children, side = 'right', ...props }: React.ComponentProps<typeof SheetPrimitive.Content> & { side?: 'left' | 'right' }) {
  const focus = useRestoreFocus(props);
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50" />
      <SheetPrimitive.Content
        className={cn('fixed inset-y-0 z-50 flex h-full flex-col bg-popover text-popover-foreground shadow-xl',
          side === 'right' ? 'right-0 w-full border-l sm:max-w-md' : 'left-0 w-72 max-w-[85vw] border-r', className)}
        {...props} {...focus}
      >
        {children}
        <SheetPrimitive.Close className="absolute top-4 right-4 rounded-sm opacity-70 transition-opacity hover:opacity-100 [&_svg]:size-4" aria-label="Cerrar">
          <XIcon />
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}
export const SheetHeader = ({ className, ...props }: React.ComponentProps<'div'>) => <div className={cn('flex flex-col gap-1 border-b p-5 pr-12', className)} {...props} />;
export const SheetTitle = ({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Title>) => <SheetPrimitive.Title className={cn('text-lg font-semibold break-words', className)} {...props} />;
export const SheetDescription = ({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Description>) => <SheetPrimitive.Description className={cn('text-sm text-muted-foreground', className)} {...props} />;
