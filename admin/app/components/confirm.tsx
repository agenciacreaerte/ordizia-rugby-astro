// Confirmación con AlertDialog (Tab, Esc y foco atrapado): const ok = await confirmAction({ title, ... }).
import { useState } from 'react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from './ui/alert-dialog';

type Options = { title: string; description?: React.ReactNode; action?: string; cancel?: string; destructive?: boolean };
let show: (options: Options) => Promise<boolean> = async () => false;
export const confirmAction = (options: Options) => show(options);

export function ConfirmHost() {
  const [state, setState] = useState<Options & { resolve: (ok: boolean) => void }>();
  show = options => new Promise(resolve => setState({ ...options, resolve }));
  const close = (ok: boolean) => { state?.resolve(ok); setState(undefined); };
  return (
    <AlertDialog open={Boolean(state)} onOpenChange={open => { if (!open) close(false); }}>
      {state && (
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{state.title}</AlertDialogTitle>
            {state.description ? <AlertDialogDescription>{state.description}</AlertDialogDescription> : <AlertDialogDescription className="sr-only">Confirma la acción.</AlertDialogDescription>}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{state.cancel ?? 'Cancelar'}</AlertDialogCancel>
            <AlertDialogAction destructive={state.destructive} onClick={() => close(true)}>{state.action ?? 'Aceptar'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
}
