'use client';

import { Copy, AlertTriangle, Terminal } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { firebaseConfig } from '@/firebase/config';
import { useUser } from '@/firebase';

interface BulkUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BulkUploadDialog({ open, onOpenChange }: BulkUploadDialogProps) {
  const { user } = useUser();
  const { toast } = useToast();
  const storageBucket = firebaseConfig.storageBucket;

  if (!user) return null;

  const destinationPath = `gs://${storageBucket}/users/${user.uid}/`;
  const command = `gsutil -m rsync -r /path/to/your/local/folder ${destinationPath}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(command);
    toast({
      title: 'Command Copied!',
      description: 'The gsutil command has been copied to your clipboard.',
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Terminal />
            Bulk Upload (Advanced)
          </DialogTitle>
          <DialogDescription>
            For very large uploads (like 2TB!), the web interface is not reliable. Use `gsutil`, a professional command-line tool, for fast and resumable uploads directly to your Cloud Storage.
          </DialogDescription>
        </DialogHeader>

        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Important Warning</AlertTitle>
          <AlertDescription>
            Files uploaded with `gsutil` will **not** automatically appear in the "My Files" browser. This tool bypasses the application's file tracking in Firestore. It's designed for bulk data injection that may require further processing.
          </AlertDescription>
        </Alert>

        <div className="space-y-4 py-4 text-sm">
            <p>
                1. First, install the Google Cloud CLI if you haven't already: {' '}
                <a href="https://cloud.google.com/sdk/docs/install" target="_blank" rel="noopener noreferrer" className="underline text-primary">
                    gcloud CLI installation guide
                </a>.
            </p>
            <p>
                2. Then, run this command in your terminal to log in to your Google account:
            </p>
            <div className="p-2 rounded-md bg-muted font-mono text-xs">
                gcloud auth login
            </div>
             <p>
                3. Finally, use the `gsutil rsync` command to upload your folder. Replace `/path/to/your/local/folder` with the actual path on your computer.
            </p>

            <div className="relative">
                <div className="p-3 pr-12 rounded-md bg-muted font-mono text-xs overflow-x-auto">
                    {command}
                </div>
                <Button variant="ghost" size="icon" className="absolute top-1/2 right-2 -translate-y-1/2 h-7 w-7" onClick={handleCopy}>
                    <Copy className="h-4 w-4" />
                    <span className="sr-only">Copy command</span>
                </Button>
            </div>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button">Done</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
