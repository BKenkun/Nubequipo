'use client';

import { useState, useMemo, useRef } from 'react';
import {
  Download,
  Edit,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileImage,
  FileVideo,
  Folder as FolderIcon,
  LayoutGrid,
  List,
  MoreVertical,
  Plus,
  Search,
  Share2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  collection,
  query,
  where,
  orderBy,
  serverTimestamp,
  doc,
  Timestamp,
} from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { formatDistanceToNow } from 'date-fns';
import Image from 'next/image';

import {
  useStorage,
  useUser,
  useFirestore,
  useCollection,
  useMemoFirebase,
  addDocumentNonBlocking,
  updateDocumentNonBlocking,
  deleteDocumentNonBlocking,
} from '@/firebase';
import type { FSItem, FSItemType, DbFile, DbFolder } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { NewFolderDialog } from './dialogs/new-folder-dialog';
import { ShareDialog } from './dialogs/share-dialog';
import { RenameDialog } from './dialogs/rename-dialog';
import { DeleteDialog } from './dialogs/delete-dialog';


// --- Helper Functions ---

function formatBytes(bytes: number, decimals = 2) {
  if (!+bytes) return '0 Bytes'

  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']

  const i = Math.floor(Math.log(bytes) / Math.log(k))

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`
}

const getFileTypeFromMime = (mimeType: string): FSItemType => {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  if (mimeType === 'application/pdf' || mimeType.includes('document') || mimeType.includes('text')) return 'document';
  if (mimeType.includes('zip') || mimeType.includes('archive') || mimeType.includes('rar')) return 'archive';
  return 'other';
};

const getFileIcon = (type: FSItemType) => {
  switch (type) {
    case 'folder':
      return <FolderIcon className="w-full h-full text-blue-500" />;
    case 'image':
      return <FileImage className="w-full h-full text-green-500" />;
    case 'document':
      return <FileIcon className="w-full h-full text-purple-500" />;
    case 'video':
      return <FileVideo className="w-full h-full text-red-500" />;
    case 'audio':
      return <FileAudio className="w-full h-full text-orange-500" />;
    case 'archive':
      return <FileArchive className="w-full h-full text-yellow-500" />;
    default:
      return <FileIcon className="w-full h-full text-gray-500" />;
  }
};

// --- Main Component ---

export function FileBrowser() {
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [path, setPath] = useState<{ id: string | null; name: string }[]>([
    { id: null, name: 'My Files' },
  ]);

  const [dialogState, setDialogState] = useState({
    newFolder: false,
    share: false,
    rename: false,
    delete: false,
    activeItem: null as FSItem | null,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const storage = useStorage();
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const currentFolder = path[path.length - 1];

  // --- Data Fetching ---

  const foldersQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(
      collection(firestore, `users/${user.uid}/folders`),
      where('parentId', '==', currentFolder.id),
      orderBy('name', 'asc')
    );
  }, [firestore, user, currentFolder.id]);

  const filesQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(
      collection(firestore, `users/${user.uid}/files`),
      where('folderId', '==', currentFolder.id),
      orderBy('name', 'asc')
    );
  }, [firestore, user, currentFolder.id]);

  const { data: foldersData, isLoading: foldersLoading } = useCollection<DbFolder>(foldersQuery);
  const { data: filesData, isLoading: filesLoading } = useCollection<DbFile>(filesQuery);

  const combinedItems = useMemo<FSItem[]>(() => {
    const folders: FSItem[] = (foldersData || []).map(folder => ({
      id: folder.id,
      name: folder.name,
      type: 'folder',
      size: '-',
      modified: folder.updatedAt ? formatDistanceToNow(folder.updatedAt.toDate()) + ' ago' : '...',
      owner: 'You', // Simplified for now
      db_item: folder,
    }));

    const files: FSItem[] = (filesData || []).map(file => ({
      id: file.id,
      name: file.name,
      type: getFileTypeFromMime(file.mimeType),
      size: formatBytes(file.sizeBytes),
      modified: file.updatedAt ? formatDistanceToNow(file.updatedAt.toDate()) + ' ago' : '...',
      owner: 'You', // Simplified for now
      db_item: file,
    }));

    return [...folders, ...files];
  }, [foldersData, filesData]);

  const filteredFiles = useMemo(() =>
    combinedItems.filter(item => item.name.toLowerCase().includes(searchQuery.toLowerCase())),
    [combinedItems, searchQuery]
  );
  
  const isLoading = foldersLoading || filesLoading;

  // --- Dialog Management ---

  const openDialog = (
    dialog: 'newFolder' | 'share' | 'rename' | 'delete',
    item: FSItem | null = null
  ) => {
    setDialogState({ ...dialogState, [dialog]: true, activeItem: item });
  };

  const closeDialogs = () => {
    setDialogState({
      newFolder: false,
      share: false,
      rename: false,
      delete: false,
      activeItem: null,
    });
  };

  // --- CRUD Operations ---

  const handleCreateFolder = (name: string) => {
    if (!user || !firestore) return;
    
    const newFolder = {
      name,
      ownerId: user.uid,
      parentId: currentFolder.id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    
    const foldersColRef = collection(firestore, `users/${user.uid}/folders`);
    addDocumentNonBlocking(foldersColRef, newFolder);
  };

  const handleRename = (newName: string) => {
    if (!dialogState.activeItem || !user || !firestore) return;
    
    const item = dialogState.activeItem;
    const itemType = item.type === 'folder' ? 'folders' : 'files';
    const docRef = doc(firestore, `users/${user.uid}/${itemType}`, item.id);
    
    updateDocumentNonBlocking(docRef, {
      name: newName,
      updatedAt: serverTimestamp(),
    });
    closeDialogs();
  };
  
  const handleDelete = () => {
    if (!dialogState.activeItem || !user || !firestore || !storage) return;

    const item = dialogState.activeItem;
    const dbItem = item.db_item;
    const itemType = item.type === 'folder' ? 'folders' : 'files';
    
    const docRef = doc(firestore, 'users', user.uid, itemType, item.id);
    deleteDocumentNonBlocking(docRef);

    if (item.type !== 'folder' && (dbItem as DbFile).storagePath) {
      const fileStorageRef = storageRef(storage, (dbItem as DbFile).storagePath);
      deleteObject(fileStorageRef).catch(e => {
        console.error("Failed to delete file from storage:", e);
        toast({
          variant: "destructive",
          title: "Storage Error",
          description: "Could not delete the file from storage.",
        });
      });
    }

    closeDialogs();
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user || !storage || !firestore) {
      return;
    }

    const toastRef = toast({
        title: 'Uploading...',
        description: `Your file "${file.name}" is being uploaded.`,
    });

    const uniqueFileName = `${new Date().getTime()}-${file.name}`;
    const fileRefPath = `users/${user.uid}/files/${uniqueFileName}`;
    const sRef = storageRef(storage, fileRefPath);
        
    uploadBytes(sRef, file).then(uploadTask => {
      const metadata = uploadTask.metadata;
      
      const fileDocData = {
        name: file.name,
        ownerId: user.uid,
        folderId: currentFolder.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        sizeBytes: metadata.size,
        mimeType: metadata.contentType || 'application/octet-stream',
        storagePath: sRef.fullPath,
      };

      const filesColRef = collection(firestore, `users/${user.uid}/files`);
      addDocumentNonBlocking(filesColRef, fileDocData);

      toastRef.update({
          id: toastRef.id,
          title: 'Upload Successful!',
          description: `"${file.name}" has been uploaded.`,
      });

    }).catch(error => {
      console.error("Upload failed:", error);
      toastRef.update({
          id: toastRef.id,
          title: 'Upload Failed',
          description: 'There was a problem uploading your file.',
          variant: 'destructive',
      });
    }).finally(() => {
       if (fileInputRef.current) {
          fileInputRef.current.value = '';
      }
    });
  };

  // --- Navigation ---
  const handleNavigate = (item: FSItem) => {
    if (item.type !== 'folder') return;
    setPath((prev) => [...prev, { id: item.id, name: item.name }]);
  };

  const handleBreadcrumbClick = (index: number) => {
    setPath((prev) => prev.slice(0, index + 1));
  };


  // --- Rendering ---

  const renderFileActions = (item: FSItem) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-8 w-8 p-0">
          <span className="sr-only">Open menu</span>
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => openDialog('share', item)}>
          <Share2 className="mr-2 h-4 w-4" />
          Share
        </DropdownMenuItem>
        <DropdownMenuItem>
          <Download className="mr-2 h-4 w-4" />
          Download
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openDialog('rename', item)}>
          <Edit className="mr-2 h-4 w-4" />
          Rename
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => openDialog('delete', item)}>
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  
  const renderSkeleton = (count: number) => {
    return Array.from({ length: count }).map((_, i) => (
      view === 'grid' ?
      <Card key={i}>
        <CardHeader className="p-0 items-center justify-center aspect-square">
          <Skeleton className="w-16 h-16" />
        </CardHeader>
        <CardContent className="p-2">
           <Skeleton className="h-4 w-3/4" />
           <Skeleton className="h-3 w-1/2 mt-1" />
        </CardContent>
      </Card>
      :
      <TableRow key={i}>
        <TableCell><Skeleton className="h-5 w-48" /></TableCell>
        <TableCell className="hidden md:table-cell"><Skeleton className="h-5 w-20" /></TableCell>
        <TableCell className="hidden sm:table-cell"><Skeleton className="h-5 w-24" /></TableCell>
        <TableCell className="hidden md:table-cell"><Skeleton className="h-5 w-16" /></TableCell>
        <TableCell><Skeleton className="h-8 w-8" /></TableCell>
      </TableRow>
    ));
  }

  return (
    <div className="p-4 sm:p-6 h-full flex flex-col gap-4">
       <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            className="hidden"
        />
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Breadcrumb>
          <BreadcrumbList>
            {path.map((p, i) => (
              <BreadcrumbItem key={p.id || 'root'}>
                {i < path.length - 1 ? (
                  <>
                    <BreadcrumbLink
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        handleBreadcrumbClick(i);
                      }}
                    >
                      {p.name}
                    </BreadcrumbLink>
                    <BreadcrumbSeparator />
                  </>
                ) : (
                  <BreadcrumbPage>{p.name}</BreadcrumbPage>
                )}
              </BreadcrumbItem>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search files..."
              className="w-full sm:w-[200px] md:w-[300px] pl-8"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-muted rounded-lg">
            <Button
              variant={view === 'list' ? 'secondary' : 'ghost'}
              size="icon"
              className="h-8 w-8"
              onClick={() => setView('list')}
            >
              <List className="h-4 w-4" />
            </Button>
            <Button
              variant={view === 'grid' ? 'secondary' : 'ghost'}
              size="icon"
              className="h-8 w-8"
              onClick={() => setView('grid')}
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
          </div>
          <Button className="gap-1" onClick={() => openDialog('newFolder')}>
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">New Folder</span>
          </Button>
          <Button variant="outline" className="gap-1" onClick={() => fileInputRef.current?.click()}>
            <UploadCloud className="h-4 w-4" />
            <span className="hidden sm:inline">Upload</span>
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto -mx-4 sm:-mx-6 px-4 sm:px-6">
        {isLoading && (view === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-4">
            {renderSkeleton(8)}
          </div>
        ) : (
           <Table>
            <TableHeader>
               <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden md:table-cell">Owner</TableHead>
                <TableHead className="hidden sm:table-cell">Last Modified</TableHead>
                <TableHead className="hidden md:table-cell">File Size</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>{renderSkeleton(5)}</TableBody>
           </Table>
        ))}

        {!isLoading && view === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-4">
            {filteredFiles.map((item) => (
              <Card key={item.id} className="group relative overflow-hidden" onDoubleClick={() => handleNavigate(item)}>
                <CardHeader className="p-0 items-center justify-center aspect-square">
                  <div className="w-16 h-16">{getFileIcon(item.type)}</div>
                </CardHeader>
                <CardContent className="p-2">
                  <CardTitle className="text-sm font-medium leading-none truncate">{item.name}</CardTitle>
                  <CardDescription className="text-xs">{item.size}</CardDescription>
                </CardContent>
                <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  {renderFileActions(item)}
                </div>
              </Card>
            ))}
          </div>
        ) : !isLoading && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden md:table-cell">Owner</TableHead>
                <TableHead className="hidden sm:table-cell">Last Modified</TableHead>
                <TableHead className="hidden md:table-cell">File Size</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredFiles.map((item) => (
                <TableRow key={item.id} onDoubleClick={() => handleNavigate(item)} className={item.type === 'folder' ? 'cursor-pointer' : ''}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                        <div className="w-6 h-6">{getFileIcon(item.type)}</div>
                        <span>{item.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{item.owner}</TableCell>
                  <TableCell className="hidden sm:table-cell">{item.modified}</TableCell>
                  <TableCell className="hidden md:table-cell">{item.size}</TableCell>
                  <TableCell>{renderFileActions(item)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <NewFolderDialog
        open={dialogState.newFolder}
        onOpenChange={closeDialogs}
        onConfirm={handleCreateFolder}
      />
      <ShareDialog
        open={dialogState.share}
        onOpenChange={closeDialogs}
        fileName={dialogState.activeItem?.name || ''}
      />
      <RenameDialog
        open={dialogState.rename}
        onOpenChange={closeDialogs}
        onConfirm={handleRename}
        itemName={dialogState.activeItem?.name || ''}
      />
      <DeleteDialog
        open={dialogState.delete}
        onOpenChange={closeDialogs}
        onConfirm={handleDelete}
        itemName={dialogState.activeItem?.name || ''}
      />
    </div>
  );
}
