'use client';

import React, { useState, useMemo } from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  ChevronUp,
  ChevronDown,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Circle,
} from 'lucide-react';
import type { UploadTask } from 'firebase/storage';
import { getFileIcon, getFileTypeFromMime, formatBytes } from './file-browser';
import { cn } from '@/lib/utils';
import { Progress } from './ui/progress';

export interface UploadItem {
  id: string;
  file: File;
  status: 'pending' | 'uploading' | 'processing' | 'completed' | 'error';
  progress: number;
  task?: UploadTask;
  error?: string;
  targetFolderId: string | null;
  existingFileDocId?: string;
}

interface UploadProgressToastProps {
  uploads: UploadItem[];
  onCancel: (id: string) => void;
  onClear: () => void;
}

const StatusIcon = ({ status }: { status: UploadItem['status'] }) => {
  switch (status) {
    case 'pending':
      return <Circle className="h-5 w-5 text-muted-foreground" />;
    case 'uploading':
      return <Loader2 className="h-5 w-5 animate-spin text-primary" />;
    case 'processing':
      return <Loader2 className="h-5 w-5 animate-spin text-primary" />;
    case 'completed':
      return <CheckCircle2 className="h-5 w-5 text-green-500" />;
    case 'error':
      return <AlertCircle className="h-5 w-5 text-destructive" />;
    default:
      return null;
  }
};

export function UploadProgressToast({ uploads, onCancel, onClear }: UploadProgressToastProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const activeUploads = useMemo(() => uploads.filter(u => u.status !== 'completed' && u.status !== 'error'), [uploads]);
  const completedUploads = useMemo(() => uploads.filter(u => u.status === 'completed'), [uploads]);

  const totalProgress = useMemo(() => {
    if (activeUploads.length === 0) return 0;
    const totalSize = activeUploads.reduce((acc, u) => acc + u.file.size, 0);
    const uploadedSize = activeUploads.reduce((acc, u) => acc + (u.file.size * u.progress / 100), 0);
    if (totalSize === 0) return 0;
    return (uploadedSize / totalSize) * 100;
  }, [activeUploads]);

  if (uploads.length === 0) {
    return null;
  }
  
  const allDone = activeUploads.length === 0 && uploads.length > 0;
  const title = allDone ? `${completedUploads.length} subidas completadas` : `Subiendo ${activeUploads.length} elementos`;

  return (
    <Card className="fixed bottom-4 right-4 z-50 w-full max-w-sm shadow-2xl">
      <CardHeader className="flex flex-row items-center justify-between p-3 border-b">
        <CardTitle className="text-base font-medium">{title}</CardTitle>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => setIsCollapsed(!isCollapsed)}
          >
            {isCollapsed ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClear}>
            <X className="h-5 w-5" />
          </Button>
        </div>
      </CardHeader>

      {!isCollapsed && (
        <>
            {!allDone && (
                <div className="p-3 border-b space-y-1">
                    <p className="text-sm text-muted-foreground">Queda menos de un minuto</p>
                    <Progress value={totalProgress} className="h-1" />
                </div>
            )}
            <CardContent className="p-0">
            <ScrollArea className="h-full max-h-60">
              <div className="p-3 space-y-3">
                {uploads.map((upload) => (
                  <div key={upload.id} className="flex items-center gap-3">
                    <div className="w-6 h-6 flex-shrink-0">
                      {getFileIcon(getFileTypeFromMime(upload.file.type))}
                    </div>
                    <div className="flex-1 overflow-hidden">
                      <p className="text-sm truncate font-medium">{upload.file.name}</p>
                      <p className={cn("text-xs", upload.status === 'error' ? 'text-destructive' : 'text-muted-foreground')}>
                        {upload.status === 'error' 
                            ? upload.error 
                            : `${formatBytes(upload.file.size * (upload.progress / 100))} de ${formatBytes(upload.file.size)}`}
                      </p>
                    </div>
                    <div className='flex-shrink-0'>
                        {upload.status === 'uploading' || upload.status === 'pending' ? (
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onCancel(upload.id)}>
                                <X className="h-4 w-4" />
                            </Button>
                        ) : (
                            <StatusIcon status={upload.status} />
                        )}
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </CardContent>
        </>
      )}
    </Card>
  );
}
