import { cn } from '../../lib/utils';

export const Card = ({ className, ...props }: React.ComponentProps<'div'>) => <div className={cn('rounded-xl border bg-card text-card-foreground shadow-xs', className)} {...props} />;
export const CardHeader = ({ className, ...props }: React.ComponentProps<'div'>) => <div className={cn('flex flex-col gap-1 p-5 pb-3', className)} {...props} />;
export const CardTitle = ({ className, ...props }: React.ComponentProps<'h3'>) => <h3 className={cn('font-semibold leading-tight', className)} {...props} />;
export const CardDescription = ({ className, ...props }: React.ComponentProps<'p'>) => <p className={cn('text-sm text-muted-foreground', className)} {...props} />;
export const CardContent = ({ className, ...props }: React.ComponentProps<'div'>) => <div className={cn('p-5 pt-0', className)} {...props} />;
export const CardFooter = ({ className, ...props }: React.ComponentProps<'div'>) => <div className={cn('flex items-center gap-2 border-t p-4', className)} {...props} />;
