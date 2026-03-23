'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { useFirestore, useStorage, useUser, useMemoFirebase } from '@/firebase';
import type { FSItem, DbFileVersion } from '@/lib/types';
import { getDownloadURL, ref as storageRef } from 'firebase/storage';
import { getFileIcon, formatBytes } from '../file-browser';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, Timestamp } from 'firebase/firestore';
import { format } from 'date-fns';

interface PreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: FSItem | null;
}

const Previewer = ({ item, url }: { item: FSItem; url: string }) => {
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
      if ('mimeType' in item.db_item && item.db_item.mimeType === 'application/pdf') {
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

const PreviewContent = ({ item }: { item: FSItem }) => {
  const storage = useStorage();
  const [url, setUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item || !storage || item.type === 'folder') {
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    setError(null);
    setUrl(null);

    const fileRef = storageRef(storage, (item.db_item as any).storagePath);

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

  return <Previewer item={item} url={url} />;
};

const DetailsPane = ({ item }: { item: FSItem }) => {
  const isFolder = item.type === 'folder';
  const dbItem = item.db_item;

  const DetailRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
    <div className="flex justify-between py-2 border-b">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm text-right font-medium truncate">{value}</span>
    </div>
  );

  return (
    <div className="p-4 h-full overflow-y-auto">
      <h3 className="text-lg font-semibold mb-4">Details</h3>
      <DetailRow label="Name" value={dbItem.name} />
      <DetailRow label="Type" value={isFolder ? 'Folder' : (dbItem as any).mimeType} />
      {!isFolder && <DetailRow label="Size" value={formatBytes((dbItem as any).sizeBytes)} />}
      <DetailRow label="Owner" value={item.owner} />
      {'createdAt' in dbItem && dbItem.createdAt instanceof Timestamp && (
        <DetailRow label="Created" value={format(dbItem.createdAt.toDate(), 'PPp')} />
      )}
      {'updatedAt' in dbItem && dbItem.updatedAt instanceof Timestamp && (
        <DetailRow label="Modified" value={format(dbItem.updatedAt.toDate(), 'PPp')} />
      )}
    </div>
  );
}

const VersionHistoryPane = ({ item }: { item: FSItem }) => {
  const firestore = useFirestore();
  const { user } = useUser();
  
  const versionsQuery = useMemoFirebase(() => 
    (firestore && user && item.type !== 'folder'
      ? query(
          collection(firestore, `users/${user.uid}/files/${item.id}/history`),
          orderBy('createdAt', 'desc')
        )
      : null),
    [firestore, user, item.id, item.type]
  );
  
  const { data: versions, isLoading } = useCollection<DbFileVersion>(versionsQuery);

  return (
     <div className="p-4 h-full overflow-y-auto">
      <h3 className="text-lg font-semibold mb-4">Version History</h3>
      {isLoading && <div><Skeleton className="h-8 w-full mb-2" /><Skeleton className="h-8 w-full" /></div>}
      {!isLoading && (!versions || versions.length === 0) && (
        <p className="text-sm text-muted-foreground mt-4 text-center">No previous versions found.</p>
      )}
      <ul className="space-y-2">
        {versions?.map(version => (
          <li key={version.id} className="p-2 border rounded-md bg-muted/50">
            <p className="text-sm font-medium">Version from {version.createdAt instanceof Timestamp ? format(version.createdAt.toDate(), 'PPp') : 'Unknown'}</p>
            <p className="text-xs text-muted-foreground">{formatBytes(version.sizeBytes)}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function PreviewDialog({ open, onOpenChange, item }: PreviewDialogProps) {
  if (!item) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl w-[90vw] h-[90vh] flex flex-col p-0">
        <DialogHeader className="p-4 border-b">
          <DialogTitle className="truncate">{item.name}</DialogTitle>
        </DialogHeader>
        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 min-h-0">
          <div className="md:col-span-2 min-h-0 flex flex-col">
            <PreviewContent item={item} />
          </div>
          <div className="md:col-span-1 border-l bg-background min-h-0 overflow-hidden">
             <Tabs defaultValue="details" className="h-full flex flex-col">
              <TabsList className="mx-4 mt-4">
                <TabsTrigger value="details">Details</TabsTrigger>
                {item.type !== 'folder' && <TabsTrigger value="versions">Version History</TabsTrigger>}
              </TabsList>
              <TabsContent value="details" className="flex-1 overflow-y-auto mt-0">
                 <DetailsPane item={item} />
              </TabsContent>
              {item.type !== 'folder' && 
                <TabsContent value="versions" className="flex-1 overflow-y-auto mt-0">
                  <VersionHistoryPane item={item} />
                </TabsContent>
              }
            </Tabs>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
