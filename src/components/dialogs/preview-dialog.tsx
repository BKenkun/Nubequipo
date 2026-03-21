'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { useStorage } from '@/firebase';
import type { FSItem } from '@/lib/types';
import { getDownloadURL, ref as storageRef } from 'firebase/storage';
import { getFileIcon } from '../file-browser';

interface PreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: FSItem | null;
}

const PreviewContent = ({ item }: { item: FSItem }) => {
  const storage = useStorage();
  const [url, setUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item || !storage || !('storagePath' in item.db_item)) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    setError(null);
    setUrl(null);

    const fileRef = storageRef(storage, item.db_item.storagePath);

    getDownloadURL(fileRef)
      .then((downloadUrl) => {
        if (isMounted) {
          setUrl(downloadUrl);
        }
      })
      .catch((err) => {
        console.error('Error getting download URL for preview:', err);
        if (isMounted) {
          setError('Could not load file preview.');
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [item, storage]);

  if (isLoading) {
    return <Skeleton className="h-[70vh] w-full" />;
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-[70vh] text-destructive">
        {error}
      </div>
    );
  }

  if (!url) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] text-muted-foreground">
        <div className="w-24 h-24">{getFileIcon(item.type)}</div>
        <p className="mt-4">Cannot display a preview for this file type.</p>
      </div>
    );
  }

  switch (item.type) {
    case 'image':
      return (
        <div className="relative h-[75vh] w-full">
          <Image src={url} alt={item.name} fill className="object-contain" />
        </div>
      );
    case 'video':
      return (
        <video controls autoPlay src={url} className="w-full max-h-[75vh]">
          Your browser does not support the video tag.
        </video>
      );
    case 'audio':
      return (
        <div className="flex flex-col items-center justify-center p-8 h-[75vh]">
          <div className="w-24 h-24">{getFileIcon(item.type)}</div>
          <audio controls autoPlay src={url} className="w-full mt-4">
            Your browser does not support the audio element.
          </audio>
        </div>
      );
    case 'document':
      if (item.db_item.mimeType === 'application/pdf') {
        return <iframe src={url} className="w-full h-[75vh]" title={item.name} />;
      }
    // Fall through for other document types
    default:
      return (
        <div className="flex flex-col items-center justify-center h-[70vh] text-muted-foreground">
          <div className="w-24 h-24">{getFileIcon(item.type)}</div>
          <p className="mt-4">No preview available for this file type.</p>
          <Button asChild variant="link" className="mt-2">
            <a href={url} target="_blank" rel="noopener noreferrer">
              Download file
            </a>
          </Button>
        </div>
      );
  }
};

export function PreviewDialog({ open, onOpenChange, item }: PreviewDialogProps) {
  if (!item) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[90vw] h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="truncate">{item.name}</DialogTitle>
          <DialogDescription>
            {item.size} &middot; Last modified: {item.modified}
          </DialogDescription>
        </DialogHeader>
        <div className="flex-1 min-h-0">
          <PreviewContent item={item} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
