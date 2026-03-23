
'use client';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

interface FileConflictDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (resolution: 'replace' | 'keep-both') => void;
  fileName: string;
}

export function FileConflictDialog({ open, onOpenChange, onConfirm, fileName }: FileConflictDialogProps) {
  if (!open) return null;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>File name conflict</AlertDialogTitle>
          <AlertDialogDescription>
            A file named "{fileName}" already exists in this folder. What would you like to do?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" onClick={() => onConfirm('keep-both')}>Keep Both</Button>
          <Button onClick={() => onConfirm('replace')}>Replace</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
