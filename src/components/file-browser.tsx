'use client';

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import Image from 'next/image';
import {
  ChevronDown,
  Download,
  Edit,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileImage,
  FileUp,
  FileVideo,
  Folder as FolderIcon,
  FolderPlus,
  FolderUp,
  LayoutGrid,
  List,
  MoreVertical,
  Plus,
  Search,
  Share2,
  Trash2,
  Terminal,
  Copy,
  Info,
} from 'lucide-react';
import {
  collection,
  query,
  where,
  orderBy,
  serverTimestamp,
  doc,
  limit,
  getDocs,
  startAfter,
  QueryDocumentSnapshot,
  increment,
  QueryConstraint,
  Timestamp,
  writeBatch,
  addDoc,
  updateDoc,
  getDoc,
} from 'firebase/firestore';
import { ref as storageRef, uploadBytesResumable, getDownloadURL, deleteObject, type UploadTask } from 'firebase/storage';

import { formatDistanceToNow } from 'date-fns';
import { useDrag, useDrop } from 'react-dnd';

import {
  useStorage,
  useUser,
  useFirestore,
  updateDocumentNonBlocking,
  useDoc,
  useMemoFirebase,
} from '@/firebase';
import type { FSItem, FSItemType, DbFile, DbFolder, DbFileVersion, DbUser } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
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
import { Skeleton } from './ui/skeleton';
import { NewFolderDialog } from './dialogs/new-folder-dialog';
import { ShareDialog } from './dialogs/share-dialog';
import { RenameDialog } from './dialogs/rename-dialog';
import { DeleteDialog } from './dialogs/delete-dialog';
import { PreviewDialog } from './dialogs/preview-dialog';
import { BulkUploadDialog } from './dialogs/bulk-upload-dialog';
import { FileConflictDialog } from './dialogs/file-conflict-dialog';
import { UploadProgressToast, type UploadItem } from './upload-progress';


// --- Helper Functions ---

export function formatBytes(bytes: number, decimals = 2) {
  if (!+bytes) return '0 Bytes'

  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']

  const i = Math.floor(Math.log(bytes) / Math.log(k))

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`
}

export const getFileTypeFromMime = (mimeType: string): FSItemType => {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  if (mimeType === 'application/pdf' || mimeType.includes('document') || mimeType.includes('text')) return 'document';
  if (mimeType.includes('zip') || mimeType.includes('archive') || mimeType.includes('rar')) return 'archive';
  return 'other';
};

export const getFileIcon = (type: FSItemType) => {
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

const ItemTypes = {
  FS_ITEM: 'fs-item',
};

// --- Thumbnail Component ---
const ItemThumbnail = ({ item }: { item: FSItem }) => {
    const [imageUrl, setImageUrl] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const storage = useStorage();

    useEffect(() => {
        let isMounted = true;
        if (item.type !== 'image' || !storage || !('storagePath' in item.db_item)) {
            setIsLoading(false);
            return;
        }

        setIsLoading(true);
        
        const originalPath = (item.db_item as DbFile).storagePath;
        const lastDotIndex = originalPath.lastIndexOf('.');
        const pathWithoutExtension = originalPath.substring(0, lastDotIndex);
        const extension = originalPath.substring(lastDotIndex);
        // Assuming user sets up a 200x200 resize
        const resizedPath = `${pathWithoutExtension}_200x200${extension}`;

        const resizedFileRef = storageRef(storage, resizedPath);

        getDownloadURL(resizedFileRef)
            .then(url => {
                if (isMounted) {
                    setImageUrl(url);
                    setIsLoading(false);
                }
            })
            .catch(error => {
                // If resized doesn't exist, fall back to original
                console.warn(`Resized image not found for ${originalPath}, falling back to original. Error: ${error.code}`);
                const originalFileRef = storageRef(storage, originalPath);
                getDownloadURL(originalFileRef)
                    .then(url => {
                        if (isMounted) setImageUrl(url);
                    })
                    .catch(err => {
                        console.error("Error getting download URL for original image:", err);
                        if (isMounted) setImageUrl(null);
                    })
                    .finally(() => {
                        if (isMounted) setIsLoading(false);
                    });
            });
        
        return () => { isMounted = false; };
    }, [item, storage]);

    if (item.type === 'image') {
        if (isLoading) {
            return <Skeleton className="h-full w-full" />;
        }
        if (imageUrl) {
            return <Image src={imageUrl} alt={item.name} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" className="object-cover" />;
        }
    }

    return <div className="w-16 h-16">{getFileIcon(item.type)}</div>;
};


// --- Main Component ---

export function FileBrowser() {
  const [view, setView] = useState<'grid' | 'list'>();
  const [searchQuery, setSearchQuery] = useState('');
  const [path, setPath] = useState<{ id: string | null; name: string }[]>([
    { id: null, name: 'My Files' },
  ]);

  type DialogState = {
    newFolder: boolean;
    share: boolean;
    rename: boolean;
    delete: boolean;
    preview: boolean;
    bulkUpload: boolean;
    fileConflict: {
        open: boolean;
        fileName: string;
        onConfirm?: (resolution: 'replace' | 'keep-both') => void;
    };
    activeItem: FSItem | null;
  };

  const [dialogState, setDialogState] = useState<DialogState>({
    newFolder: false,
    share: false,
    rename: false,
    delete: false,
    preview: false,
    bulkUpload: false,
    fileConflict: { open: false, fileName: '' },
    activeItem: null,
  });


  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; item: FSItem } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const clickTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const storage = useStorage();
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const userDocRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(firestore, 'users', user.uid);
  }, [user, firestore]);
  const { data: userData } = useDoc<DbUser>(userDocRef);

  useEffect(() => {
    if (userData && !view) {
      setView(userData.defaultView || 'grid');
    }
  }, [userData, view]);

  const handleSetView = (newView: 'grid' | 'list') => {
    setView(newView);
    if (user && firestore && (!userData || userData.defaultView !== newView)) {
        const userRef = doc(firestore, 'users', user.uid);
        updateDocumentNonBlocking(userRef, {
            defaultView: newView,
        });
    }
  };

  const currentFolder = path[path.length - 1];

  // --- Data Fetching & Pagination State ---
  const [items, setItems] = useState<FSItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const paginationRef = useRef({
    lastFolder: null as QueryDocumentSnapshot | null,
    lastFile: null as QueryDocumentSnapshot | null,
    hasMoreFolders: true,
    hasMoreFiles: true,
  });
  const [shouldShowLoadMore, setShouldShowLoadMore] = useState(true);

  // --- Selection State ---
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [lastClickedIndex, setLastClickedIndex] = useState<number | null>(null);

  // --- Upload State ---
  const [uploads, setUploads] = useState<UploadItem[]>([]);

  const loadItems = useCallback(async (loadMore = false) => {
    if (!user || !firestore) return;
    
    setIsLoading(true);

    const isInitialLoad = !loadMore;
    if (isInitialLoad) {
        setItems([]);
        paginationRef.current = {
            lastFolder: null,
            lastFile: null,
            hasMoreFolders: true,
            hasMoreFiles: true,
        };
    }
    
    const queriesToRun = [];

    // Folder Query
    if (isInitialLoad || paginationRef.current.hasMoreFolders) {
        const folderCollection = collection(firestore, `users/${user.uid}/folders`);
        const folderConstraints: QueryConstraint[] = [
            where('parentId', '==', currentFolder.id),
            where('trashedAt', '==', null),
            orderBy('name', 'asc'),
            limit(10),
        ];
        if (loadMore && paginationRef.current.lastFolder) {
            folderConstraints.push(startAfter(paginationRef.current.lastFolder));
        }
        const folderQuery = query(folderCollection, ...folderConstraints);
        queriesToRun.push(getDocs(folderQuery));
    } else {
        queriesToRun.push(Promise.resolve(null));
    }

    // File Query
    if (isInitialLoad || paginationRef.current.hasMoreFiles) {
        const fileCollection = collection(firestore, `users/${user.uid}/files`);
        const fileConstraints: QueryConstraint[] = [
            where('folderId', '==', currentFolder.id),
            where('trashedAt', '==', null),
            orderBy('name', 'asc'),
            limit(10),
        ];
        if (loadMore && paginationRef.current.lastFile) {
            fileConstraints.push(startAfter(paginationRef.current.lastFile));
        }
        const fileQuery = query(fileCollection, ...fileConstraints);
        queriesToRun.push(getDocs(fileQuery));
    } else {
        queriesToRun.push(Promise.resolve(null));
    }

    try {
        const [foldersSnapshot, filesSnapshot] = await Promise.all(queriesToRun);

        const newFolders: FSItem[] = [];
        if (foldersSnapshot && !foldersSnapshot.empty) {
            foldersSnapshot.docs.forEach(doc => {
                const data = doc.data() as DbFolder;
                newFolders.push({
                    id: doc.id,
                    name: data.name,
                    type: 'folder',
                    size: '-',
                    modified: data.updatedAt ? formatDistanceToNow((data.updatedAt as Timestamp).toDate()) + ' ago' : '...',
                    owner: 'You',
                    db_item: { id: doc.id, ...data },
                });
            });
            paginationRef.current.lastFolder = foldersSnapshot.docs[foldersSnapshot.docs.length - 1];
            paginationRef.current.hasMoreFolders = foldersSnapshot.docs.length === 10;
        } else if(foldersSnapshot) {
            paginationRef.current.hasMoreFolders = false;
        }

        const newFiles: FSItem[] = [];
        if (filesSnapshot && !filesSnapshot.empty) {
             filesSnapshot.docs.forEach(doc => {
                const data = doc.data() as DbFile;
                newFiles.push({
                    id: doc.id,
                    name: data.name,
                    type: getFileTypeFromMime(data.mimeType),
                    size: formatBytes(data.sizeBytes),
                    modified: data.updatedAt ? formatDistanceToNow((data.updatedAt as Timestamp).toDate()) + ' ago' : '...',
                    owner: 'You',
                    db_item: { id: doc.id, ...data },
                });
            });
            paginationRef.current.lastFile = filesSnapshot.docs[filesSnapshot.docs.length - 1];
            paginationRef.current.hasMoreFiles = filesSnapshot.docs.length === 10;
        } else if (filesSnapshot) {
            paginationRef.current.hasMoreFiles = false;
        }
        
        const combined = [...newFolders, ...newFiles];
        setItems(prevItems => isInitialLoad ? combined : [...prevItems, ...combined]);
        setShouldShowLoadMore(paginationRef.current.hasMoreFolders || paginationRef.current.hasMoreFiles);

    } catch (error) {
        console.error("Error loading items:", error);
        toast({
            variant: 'destructive',
            title: 'Error loading files',
            description: 'Could not fetch your files. Please check your connection and permissions.',
        });
    } finally {
        setIsLoading(false);
    }
  }, [user, firestore, currentFolder.id, toast]);

  useEffect(() => {
    if (user && firestore) {
      loadItems(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, firestore, currentFolder.id]);

  useEffect(() => {
    // Clear selection when path changes
    setSelectedItems(new Set());
    setLastClickedIndex(null);
    if (clickTimeoutRef.current) {
        clearTimeout(clickTimeoutRef.current);
        clickTimeoutRef.current = null;
    }
  }, [currentFolder.id]);

  useEffect(() => {
    // Cleanup timer on unmount
    return () => {
        if (clickTimeoutRef.current) {
            clearTimeout(clickTimeoutRef.current);
        }
        // Cancel any ongoing uploads
        uploads.forEach(upload => {
            if (upload.task && (upload.status === 'uploading' || upload.status === 'pending')) {
                upload.task.cancel();
            }
        });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleClickOutside = () => {
        if (contextMenu) {
            setContextMenu(null);
        }
    };
    const handleEsc = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
            setContextMenu(null);
        }
    };

    document.addEventListener('click', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
        document.removeEventListener('click', handleClickOutside);
        document.removeEventListener('keydown', handleEsc);
    };
}, [contextMenu]);

  const filteredFiles = useMemo(() =>
    items.filter(item => item.name.toLowerCase().includes(searchQuery.toLowerCase())),
    [items, searchQuery]
  );

  // --- Dialog Management ---

  const openSimpleDialog = (
    dialog: 'newFolder' | 'share' | 'rename' | 'delete' | 'preview' | 'bulkUpload',
    item: FSItem | null = null
  ) => {
    setDialogState(prev => ({ ...prev, [dialog]: true, activeItem: item }));
  };

  const closeDialogs = useCallback(() => {
    setDialogState(prev => ({
        ...prev,
        newFolder: false,
        share: false,
        rename: false,
        delete: false,
        preview: false,
        bulkUpload: false,
        fileConflict: { open: false, fileName: '', onConfirm: prev.fileConflict.onConfirm },
    }));
  }, []);

  // --- Navigation ---
  const handleNavigate = (item: FSItem) => {
    if (item.type !== 'folder') return;
    setPath((prev) => [...prev, { id: item.id, name: item.name }]);
  };

  const handleBreadcrumbClick = (index: number) => {
    setPath((prev) => prev.slice(0, index + 1));
  };
  
  // --- Selection & Click Handling ---
  const handleDoubleClick = (item: FSItem) => {
    if (item.type === 'folder') {
      handleNavigate(item);
    } else {
      openSimpleDialog('preview', item);
    }
  };
  
  const handleItemClick = (e: React.MouseEvent, item: FSItem, index: number) => {
    e.stopPropagation();

    if (clickTimeoutRef.current) {
      clearTimeout(clickTimeoutRef.current);
      clickTimeoutRef.current = null;
      handleDoubleClick(item);
    } else {
      const { metaKey, ctrlKey, shiftKey } = e;
      clickTimeoutRef.current = setTimeout(() => {
        const newSelected = new Set(selectedItems);
        
        if (metaKey || ctrlKey) {
            if (newSelected.has(item.id)) {
                newSelected.delete(item.id);
            } else {
                newSelected.add(item.id);
            }
        } else if (shiftKey && lastClickedIndex !== null) {
            const start = Math.min(lastClickedIndex, index);
            const end = Math.max(lastClickedIndex, index);
            for (let i = start; i <= end; i++) {
                if (filteredFiles[i]) newSelected.add(filteredFiles[i].id);
            }
        } else {
            newSelected.clear();
            newSelected.add(item.id);
        }

        setSelectedItems(newSelected);
        setLastClickedIndex(index);
        clickTimeoutRef.current = null;
      }, 200); 
    }
  };

  const handleContainerClick = () => {
    setSelectedItems(new Set());
    setLastClickedIndex(null);
    setContextMenu(null);
  };
  
  const handleContextMenu = (e: React.MouseEvent, item: FSItem) => {
    e.preventDefault();
    e.stopPropagation();

    const newSelected = new Set(selectedItems);
    if (!newSelected.has(item.id)) {
        newSelected.clear();
        newSelected.add(item.id);
        setSelectedItems(newSelected);
    }

    const itemIndex = filteredFiles.findIndex(f => f.id === item.id);
    if (itemIndex !== -1) {
        setLastClickedIndex(itemIndex);
    }

    setContextMenu({ x: e.clientX, y: e.clientY, item });
  };

  // --- CRUD & Drag-n-Drop Operations ---
  
  const handleMoveItems = useCallback((movedItems: FSItem[], targetFolderId: string | null) => {
    if (!user || !firestore || movedItems.length === 0) return;

    if (movedItems.some(item => item.id === targetFolderId && item.type === 'folder')) {
        toast({
            variant: 'destructive',
            title: 'Invalid Move',
            description: 'Cannot move items into a folder that is part of the selection.',
        });
        return;
    }

    const batch = writeBatch(firestore);
    const movedItemIds = new Set<string>();

    movedItems.forEach(draggedItem => {
        if (draggedItem.id === targetFolderId) return;

        const isFolder = 'parentId' in draggedItem.db_item;
        const itemType = isFolder ? 'folders' : 'files';
        const parentIdField = isFolder ? 'parentId' : 'folderId';
        const currentParentId = isFolder ? draggedItem.db_item.parentId : draggedItem.db_item.folderId;

        if (currentParentId === targetFolderId) return;

        const docRef = doc(firestore, `users/${user.uid}/${itemType}`, draggedItem.id);
        batch.update(docRef, {
            [parentIdField]: targetFolderId,
            updatedAt: serverTimestamp(),
        });
        movedItemIds.add(draggedItem.id);
    });

    if (movedItemIds.size > 0) {
        batch.commit().catch(error => {
            console.error("Error moving items:", error);
            toast({
                variant: 'destructive',
                title: 'Error',
                description: 'Could not move items.',
            });
        });

        setItems(prevItems => prevItems.filter(i => !movedItemIds.has(i.id)));
        setSelectedItems(new Set()); 

        toast({
            title: movedItemIds.size > 1 ? `${movedItemIds.size} Items Moved` : 'Item Moved',
            description: `Moved successfully.`,
        });
    }
  }, [user, firestore, toast]);

  const handleCreateFolder = async (name: string) => {
    if (!user || !firestore) return;
  
    const newFolderData: Omit<DbFolder, 'id'> = {
      name,
      ownerId: user.uid,
      parentId: currentFolder.id,
      trashedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  
    try {
      const foldersColRef = collection(firestore, `users/${user.uid}/folders`);
      const docRef = await addDoc(foldersColRef, newFolderData);
  
      const now = new Timestamp(Date.now() / 1000, 0);
      const newFolderItem: FSItem = {
        id: docRef.id,
        name: newFolderData.name as string,
        type: 'folder',
        size: '-',
        modified: 'Just now',
        owner: 'You',
        db_item: {
          id: docRef.id,
          name: newFolderData.name as string,
          ownerId: newFolderData.ownerId,
          parentId: newFolderData.parentId,
          trashedAt: null,
          createdAt: now,
          updatedAt: now,
        },
      };
  
      setItems(prevItems => [...prevItems, newFolderItem].sort((a, b) => a.name.localeCompare(b.name)));
    } catch (error) {
      console.error("Error creating folder:", error);
      toast({
        variant: 'destructive',
        title: 'Error creating folder',
        description: 'Could not create the folder in the database.',
      });
    }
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
    setItems(items.map(i => i.id === item.id ? { ...i, name: newName, modified: 'Just now' } : i));
    closeDialogs();
  };
  
  const handleDelete = (itemsToDelete: FSItem[]) => {
    if (!user || !firestore || itemsToDelete.length === 0) return;
  
    const batch = writeBatch(firestore);
    itemsToDelete.forEach(item => {
      const itemType = item.type === 'folder' ? 'folders' : 'files';
      const docRef = doc(firestore, 'users', user.uid, itemType, item.id);
      batch.update(docRef, { trashedAt: serverTimestamp() });
    });
  
    batch.commit().then(() => {
        const message = itemsToDelete.length > 1
            ? `${itemsToDelete.length} elementos movidos a la papelera.`
            : `"${itemsToDelete[0].name}" movido a la papelera.`;
        toast({
            title: 'Movido a la papelera',
            description: message,
        });
    }).catch(error => {
      console.error("Error trashing items:", error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'No se pudieron mover los elementos a la papelera.',
      });
    });
  
    setItems(items.filter(i => !itemsToDelete.some(d => d.id === i.id)));
    setSelectedItems(new Set());
    closeDialogs();
  };

  const handleCopy = async (itemToCopy: FSItem) => {
    if (!user || !firestore) return;

    const isFolder = itemToCopy.type === 'folder';
    const newName = `Copia de ${itemToCopy.name}`;

    try {
        let newItem: FSItem;
        const now = new Timestamp(Date.now() / 1000, 0);

        if (isFolder) {
            const folder = itemToCopy.db_item as DbFolder;
            const newFolderData: Omit<DbFolder, 'id'> = {
                name: newName,
                ownerId: folder.ownerId,
                parentId: folder.parentId,
                trashedAt: null,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            };
            
            const colRef = collection(firestore, `users/${user.uid}/folders`);
            const docRef = await addDoc(colRef, newFolderData);

            newItem = {
                id: docRef.id,
                name: newName,
                type: 'folder',
                size: '-',
                modified: 'Justo ahora',
                owner: 'Tú',
                db_item: { ...newFolderData, id: docRef.id, createdAt: now, updatedAt: now } as DbFolder,
            };

        } else { // It's a file
            const file = itemToCopy.db_item as DbFile;
            const newFileData: Omit<DbFile, 'id'> = {
                name: newName,
                ownerId: file.ownerId,
                folderId: file.folderId,
                sizeBytes: file.sizeBytes,
                mimeType: file.mimeType,
                storagePath: file.storagePath, // Point to same file
                trashedAt: null,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            };

            const colRef = collection(firestore, `users/${user.uid}/files`);
            const docRef = await addDoc(colRef, newFileData);

            newItem = {
                id: docRef.id,
                name: newName,
                type: getFileTypeFromMime(newFileData.mimeType),
                size: formatBytes(newFileData.sizeBytes),
                modified: 'Justo ahora',
                owner: 'Tú',
                db_item: { ...newFileData, id: docRef.id, createdAt: now, updatedAt: now } as DbFile,
            };
        }
        
        setItems(prevItems => [...prevItems, newItem].sort((a, b) => a.name.localeCompare(b.name)));
        toast({ title: 'Elemento copiado', description: `Se ha creado "${newName}".` });

    } catch (error) {
        console.error("Copy failed:", error);
        toast({
            variant: 'destructive',
            title: 'Error al copiar',
            description: 'No se ha podido crear la copia.',
        });
    }
  };

  const handleDownload = async (item: FSItem) => {
      if (!storage || item.type === 'folder' || !('storagePath' in item.db_item)) return;
      
      const toastRef = toast({ title: 'Preparando descarga...', description: `"${item.name}" empezará a descargarse en breve.` });
      try {
          const fileRef = storageRef(storage, (item.db_item as DbFile).storagePath);
          const url = await getDownloadURL(fileRef);

          const response = await fetch(url);
          if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
          const blob = await response.blob();
          
          const link = document.createElement('a');
          link.href = window.URL.createObjectURL(blob);
          link.download = item.name;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.URL.revokeObjectURL(link.href);

          toastRef.update({
            id: toastRef.id,
            title: 'Descarga iniciada',
            description: `Se está descargando "${item.name}".`
          });

      } catch (error) {
          console.error("Download failed:", error);
          toastRef.update({
            id: toastRef.id,
            variant: 'destructive',
            title: 'Error en la descarga',
            description: `No se pudo descargar "${item.name}".`,
          });
      }
  };

  const executeUpload = useCallback(async (upload: UploadItem) => {
    if (!user || !storage || !firestore) return;

    try {
      const { file, targetFolderId, existingFileDocId } = upload;

      const uniqueStorageFileName = `${new Date().getTime()}-${file.name}`;
      const fileRefPath = `users/${user.uid}/files/${uniqueStorageFileName}`;
      const sRef = storageRef(storage, fileRefPath);
      const task = uploadBytesResumable(sRef, file);
      
      setUploads(prev => prev.map(u => u.id === upload.id ? { ...u, task } : u));

      task.on('state_changed',
        (snapshot) => {
          const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
          setUploads(prev => prev.map(u => u.id === upload.id ? { ...u, progress } : u));
        },
        (error) => {
          console.error("Upload failed:", error);
          if (error.code !== 'storage/canceled') {
            setUploads(prev => prev.map(u => u.id === upload.id ? { ...u, status: 'error', error: error.message } : u));
          }
        },
        async () => {
          setUploads(prev => prev.map(u => u.id === upload.id ? { ...u, status: 'processing', progress: 100 } : u));
          try {
            const metadata = (await task).metadata;
            const fileDocData = {
              name: file.name,
              ownerId: user.uid,
              folderId: targetFolderId,
              sizeBytes: metadata.size,
              mimeType: metadata.contentType || 'application/octet-stream',
              storagePath: sRef.fullPath,
              trashedAt: null,
              updatedAt: serverTimestamp(),
            };

            if (existingFileDocId) {
                const existingFileDocRef = doc(firestore, `users/${user.uid}/files`, existingFileDocId);
                const oldFileData = (await getDoc(existingFileDocRef)).data() as DbFile;

                if (oldFileData) {
                    const historyData: Omit<DbFileVersion, 'id'> = {
                        name: oldFileData.name,
                        ownerId: oldFileData.ownerId,
                        folderId: oldFileData.folderId,
                        sizeBytes: oldFileData.sizeBytes,
                        mimeType: oldFileData.mimeType,
                        storagePath: oldFileData.storagePath,
                        createdAt: oldFileData.updatedAt,
                    };
                    const historyColRef = collection(firestore, existingFileDocRef.path, 'history');
                    await addDoc(historyColRef, historyData);
                }

                await updateDoc(existingFileDocRef, fileDocData);
                
                if (targetFolderId === currentFolder.id) {
                    const updatedItem: FSItem = {
                        id: existingFileDocId,
                        name: file.name,
                        type: getFileTypeFromMime(fileDocData.mimeType),
                        size: formatBytes(fileDocData.sizeBytes),
                        modified: 'Just now',
                        owner: 'You',
                        db_item: { ...(oldFileData || {}), ...fileDocData } as DbFile,
                    };
                    setItems(prev => prev.map(i => i.id === existingFileDocId ? updatedItem : i));
                }
            } else { 
                const docRef = await addDoc(collection(firestore, `users/${user.uid}/files`), {
                   ...fileDocData,
                   createdAt: serverTimestamp(),
                });
                if (targetFolderId === currentFolder.id) {
                    const now = new Timestamp(Date.now() / 1000, 0);
                    const newFileItem: FSItem = {
                        id: docRef.id,
                        name: file.name,
                        type: getFileTypeFromMime(fileDocData.mimeType),
                        size: formatBytes(fileDocData.sizeBytes),
                        modified: 'Just now',
                        owner: 'You',
                        db_item: { ...fileDocData, id: docRef.id, createdAt: now, updatedAt: now } as DbFile,
                    };
                    setItems((prevItems) => [...prevItems, newFileItem].sort((a, b) => a.name.localeCompare(b.name)));
                }
            }
            
            const userDocRef = doc(firestore, 'users', user.uid);
            updateDocumentNonBlocking(userDocRef, { storageUsedMb: increment(metadata.size / (1024 * 1024)) });
            setUploads(prev => prev.map(u => u.id === upload.id ? { ...u, status: 'completed' } : u));
          } catch(e) {
             console.error("Error creating Firestore entry:", e);
             setUploads(prev => prev.map(u => u.id === upload.id ? { ...u, status: 'error', error: 'Failed to save file.' } : u));
          }
        }
      );
    } catch (error) {
        console.error(`An error occurred while uploading ${upload.file.name}.`, error);
        setUploads(prev => prev.map(u => u.id === upload.id ? { ...u, status: 'error', error: (error as Error).message || 'Upload failed.' } : u));
    }
  }, [user, storage, firestore, currentFolder.id, setItems, setUploads]);

  useEffect(() => {
    const CONCURRENCY_LIMIT = 4;

    const currentlyUploading = uploads.filter(u => u.status === 'uploading').length;
    const pendingUploads = uploads.filter(u => u.status === 'pending');

    if (currentlyUploading < CONCURRENCY_LIMIT && pendingUploads.length > 0) {
      const availableSlots = CONCURRENCY_LIMIT - currentlyUploading;
      const uploadsToStart = pendingUploads.slice(0, availableSlots);

      for (const upload of uploadsToStart) {
        setUploads(prev => prev.map(u => u.id === upload.id ? { ...u, status: 'uploading' } : u));
        executeUpload(upload);
      }
    }
  }, [uploads, executeUpload]);
  
  const startUploads = useCallback(async (filesToUpload: File[], targetFolderId: string | null) => {
    if (!user || !storage || !firestore) return;

    const uploadsToQueue: UploadItem[] = [];

    for (const file of filesToUpload) {
        try {
            const fileCheckQuery = query(
                collection(firestore, `users/${user.uid}/files`),
                where('folderId', '==', targetFolderId),
                where('name', '==', file.name),
                where('trashedAt', '==', null),
                limit(1)
            );

            const existingFiles = await getDocs(fileCheckQuery);
            let resolution: 'replace' | 'keep-both' | 'new' = 'new';
            let existingFileDoc: QueryDocumentSnapshot | undefined;
            let finalFileName = file.name;
            let finalFile = file;

            if (!existingFiles.empty) {
                existingFileDoc = existingFiles.docs[0];
                resolution = await new Promise((resolve) => {
                    setDialogState(prev => ({
                        ...prev,
                        fileConflict: {
                            open: true,
                            fileName: file.name,
                            onConfirm: (res) => resolve(res),
                        },
                    }));
                });
                closeDialogs();
            }
            
            if (resolution === 'keep-both') {
                let i = 1;
                const lastDotIndex = file.name.lastIndexOf('.');
                const baseName = lastDotIndex !== -1 ? file.name.substring(0, lastDotIndex) : file.name;
                const ext = lastDotIndex !== -1 ? file.name.substring(lastDotIndex) : '';

                let newName: string;
                
                while (true) {
                    newName = `${baseName} (${i})${ext}`;
                    const newNameCheckQuery = query(
                        collection(firestore, `users/${user.uid}/files`),
                        where('folderId', '==', targetFolderId),
                        where('name', '==', newName),
                        where('trashedAt', '==', null),
                        limit(1)
                    );
                    const conflict = await getDocs(newNameCheckQuery);
                    if (conflict.empty) {
                        finalFileName = newName;
                        break;
                    }
                    i++;
                }
                finalFile = new File([file], finalFileName, { type: file.type });
            }

            const uploadItem: UploadItem = {
              id: `${finalFileName}-${Date.now()}`,
              file: finalFile,
              status: 'pending',
              progress: 0,
              targetFolderId: targetFolderId,
              existingFileDocId: resolution === 'replace' ? existingFileDoc!.id : undefined,
            };

            uploadsToQueue.push(uploadItem);

        } catch (error) {
            console.error(`An error occurred while preparing a file for upload, skipping.`, error);
            toast({
              variant: 'destructive',
              title: `Error preparing ${file.name}`,
              description: 'This file will be skipped.',
            });
        }
    }

    if (uploadsToQueue.length > 0) {
      setUploads(prev => [...prev, ...uploadsToQueue]);
    }
  }, [user, storage, firestore, setDialogState, closeDialogs, setUploads, toast]);

  const handleFilesUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    startUploads(Array.from(files), currentFolder.id);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };
  
  const handleFolderUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!user || !firestore) return;
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const folderCache = new Map<string, string | null>();
    folderCache.set('', currentFolder.id);

    const getOrCreateFolderId = async (fullPath: string): Promise<string | null> => {
      if (folderCache.has(fullPath)) {
        return folderCache.get(fullPath)!;
      }

      const pathParts = fullPath.split('/');
      const folderName = pathParts.pop()!;
      const parentPath = pathParts.join('/');
      const parentFolderId = await getOrCreateFolderId(parentPath);

      const foldersColRef = collection(firestore, `users/${user.uid}/folders`);
      const q = query(
        foldersColRef,
        where('parentId', '==', parentFolderId),
        where('name', '==', folderName),
        where('trashedAt', '==', null),
        limit(1)
      );

      const querySnapshot = await getDocs(q);
      let folderId: string;
      let isNew = false;
      if (!querySnapshot.empty) {
        folderId = querySnapshot.docs[0].id;
      } else {
        isNew = true;
        const newFolderData = {
          name: folderName,
          ownerId: user.uid,
          parentId: parentFolderId,
          trashedAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        const docRef = await addDoc(foldersColRef, newFolderData);
        folderId = docRef.id;
      }
      folderCache.set(fullPath, folderId);
      
      // If it's a new folder and a direct child of the current view, add it to UI
      if (isNew && parentFolderId === currentFolder.id) {
         const now = new Timestamp(Date.now() / 1000, 0);
         const newFolderItem: FSItem = {
            id: folderId, name: folderName, type: 'folder', size: '-', modified: 'Just now', owner: 'You',
            db_item: { id: folderId, name: folderName, ownerId: user.uid, parentId: parentFolderId, trashedAt: null, createdAt: now, updatedAt: now },
         };
         setItems(prev => [...prev, newFolderItem].sort((a,b) => a.name.localeCompare(b.name)));
      }

      return folderId;
    };
    
    const filesByDirectory: { path: string, files: File[] }[] = [];
    const directoryMap: Record<string, File[]> = {};

    for (const file of Array.from(files)) {
        const relativePath = (file as any).webkitRelativePath;
        if (!relativePath) continue;
        const pathParts = relativePath.split('/');
        pathParts.pop();
        const directoryPath = pathParts.join('/');
        if (!directoryMap[directoryPath]) {
            directoryMap[directoryPath] = [];
        }
        directoryMap[directoryPath].push(file);
    }

    const sortedDirs = Object.keys(directoryMap).sort((a,b) => a.localeCompare(b));
    
    for (const directoryPath of sortedDirs) {
        let targetFolderId = currentFolder.id;
        if (directoryPath) {
          targetFolderId = await getOrCreateFolderId(directoryPath);
        }
        await startUploads(directoryMap[directoryPath], targetFolderId);
    }

    if (folderInputRef.current) {
        folderInputRef.current.value = '';
    }
  };

  const handleCancelUpload = (id: string) => {
    const upload = uploads.find(u => u.id === id);
    if (upload && upload.task) {
      upload.task.cancel();
    }
    setUploads(prev => prev.filter(u => u.id !== id));
  };


  // --- Rendering ---
  
  const DraggableItem = ({ item, children }: { item: FSItem; children: React.ReactElement }) => {
    const ref = useRef<HTMLDivElement>(null);

    const [{ isDragging }, drag] = useDrag(() => ({
      type: ItemTypes.FS_ITEM,
      item: () => {
        if (selectedItems.has(item.id)) {
          const selectedItemsArray = items.filter(i => selectedItems.has(i.id));
          return { draggedItems: selectedItemsArray };
        }
        return { draggedItems: [item] };
      },
      collect: (monitor) => ({
        isDragging: monitor.isDragging(),
      }),
    }));

    const [{ canDrop, isOver }, drop] = useDrop(() => ({
      accept: ItemTypes.FS_ITEM,
      drop: (payload: { draggedItems: FSItem[] }) => {
        if (item.type === 'folder') {
          handleMoveItems(payload.draggedItems, item.id);
        }
      },
      canDrop: (payload: { draggedItems: FSItem[] }) => {
        if (item.type !== 'folder') return false;
        if (payload.draggedItems.some(draggedItem => draggedItem.id === item.id)) {
            return false;
        }
        return true;
      },
      collect: (monitor) => ({
        isOver: monitor.isOver(),
        canDrop: monitor.canDrop(),
      }),
    }));

    drag(drop(ref));

    return React.cloneElement(children, {
      ref: ref,
      className: cn(
        children.props.className,
        isDragging && 'opacity-40',
        isOver && canDrop && 'ring-2 ring-primary ring-offset-2 bg-accent/20'
      )
    });
  };

  const renderFileActions = (item: FSItem) => {
    const isMultiSelect = selectedItems.size > 1 && selectedItems.has(item.id);
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-8 w-8 p-0" onClick={(e) => e.stopPropagation()}>
            <span className="sr-only">Abrir menú</span>
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
          <DropdownMenuItem onClick={() => openSimpleDialog('preview', item)} disabled={isMultiSelect}>
            <Info className="mr-2 h-4 w-4" />
            <span>Información y vista previa</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openSimpleDialog('share', item)} disabled={isMultiSelect}>
            <Share2 className="mr-2 h-4 w-4" />
            <span>Compartir</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => handleDownload(item)} disabled={item.type === 'folder' || isMultiSelect}>
            <Download className="mr-2 h-4 w-4" />
            <span>Descargar</span>
          </DropdownMenuItem>
           <DropdownMenuItem onClick={() => handleCopy(item)} disabled={isMultiSelect}>
            <Copy className="mr-2 h-4 w-4" />
            <span>Hacer una copia</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openSimpleDialog('rename', item)} disabled={isMultiSelect}>
            <Edit className="mr-2 h-4 w-4" />
            <span>Cambiar nombre</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive" onClick={() => openSimpleDialog('delete', item)}>
            <Trash2 className="mr-2 h-4 w-4" />
            {isMultiSelect ? `Mover ${selectedItems.size} elementos a la papelera` : 'Mover a la papelera'}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  
  const renderSkeleton = (count: number) => {
    const currentView = view || 'grid';
    return Array.from({ length: count }).map((_, i) => (
      currentView === 'grid' ?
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
  
  const [{ isOverRoot }, dropRoot] = useDrop(() => ({
    accept: ItemTypes.FS_ITEM,
    drop: (payload: { draggedItems: FSItem[] }) => {
      handleMoveItems(payload.draggedItems, currentFolder.id);
    },
    collect: (monitor) => ({
      isOverRoot: monitor.isOver(),
    }),
  }), [currentFolder.id, handleMoveItems]);

  const itemsForDeleteDialog = useMemo(() => {
    if (!dialogState.delete || !dialogState.activeItem) return [];
    const activeItem = dialogState.activeItem;
    if (selectedItems.has(activeItem.id)) {
      return items.filter(i => selectedItems.has(i.id));
    }
    return [activeItem];
  }, [dialogState.delete, dialogState.activeItem, selectedItems, items]);

  const ContextualMenu = () => {
    if (!contextMenu) return null;

    const { item } = contextMenu;
    const isMultiSelect = selectedItems.size > 1 && selectedItems.has(item.id);

    const menuItemClass = "relative flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground";
    const disabledMenuItemClass = "cursor-not-allowed opacity-50";
    const separatorClass = "-mx-1 my-1 h-px bg-muted";

    const exec = (action: () => void) => {
        action();
        setContextMenu(null);
    };

    const handleItemClick = (e: React.MouseEvent, action: () => void, disabled: boolean) => {
        e.stopPropagation();
        if (disabled) return;
        exec(action);
    };

    return (
        <div
            style={{ top: contextMenu.y, left: contextMenu.x }}
            className="fixed z-50 min-w-[14rem] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md animate-in fade-in-0 zoom-in-95"
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => e.stopPropagation()}
        >
            <div onClick={(e) => handleItemClick(e, () => openSimpleDialog('preview', item), isMultiSelect)} className={cn(menuItemClass, isMultiSelect && disabledMenuItemClass)}>
                <Info className="mr-2 h-4 w-4" />
                <span>Información y vista previa</span>
            </div>
            <div onClick={(e) => handleItemClick(e, () => openSimpleDialog('share', item), isMultiSelect)} className={cn(menuItemClass, isMultiSelect && disabledMenuItemClass)}>
                <Share2 className="mr-2 h-4 w-4" />
                <span>Compartir</span>
            </div>
            <div className={separatorClass} />
            <div onClick={(e) => handleItemClick(e, () => handleDownload(item), item.type === 'folder' || isMultiSelect)} className={cn(menuItemClass, (item.type === 'folder' || isMultiSelect) && disabledMenuItemClass)}>
                <Download className="mr-2 h-4 w-4" />
                <span>Descargar</span>
            </div>
            <div onClick={(e) => handleItemClick(e, () => handleCopy(item), isMultiSelect)} className={cn(menuItemClass, isMultiSelect && disabledMenuItemClass)}>
                <Copy className="mr-2 h-4 w-4" />
                <span>Hacer una copia</span>
            </div>
            <div onClick={(e) => handleItemClick(e, () => openSimpleDialog('rename', item), isMultiSelect)} className={cn(menuItemClass, isMultiSelect && disabledMenuItemClass)}>
                <Edit className="mr-2 h-4 w-4" />
                <span>Cambiar nombre</span>
            </div>
            <div className={separatorClass} />
            <div onClick={(e) => handleItemClick(e, () => openSimpleDialog('delete', item), false)} className={cn(menuItemClass, "text-destructive hover:text-destructive hover:bg-destructive/10")}>
                <Trash2 className="mr-2 h-4 w-4" />
                <span>{isMultiSelect ? `Mover ${selectedItems.size} elementos a la papelera` : 'Mover a la papelera'}</span>
            </div>
        </div>
    );
  };

  return (
    <div className="p-4 sm:p-6 h-full flex flex-col gap-4" onClick={handleContainerClick}>
       <input
            type="file"
            ref={fileInputRef}
            onChange={handleFilesUpload}
            className="hidden"
            multiple
        />
        <input
          type="file"
          ref={folderInputRef}
          onChange={handleFolderUpload}
          className="hidden"
          // @ts-ignore
          webkitdirectory="true"
          // @ts-ignore
          mozdirectory="true"
        />
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Breadcrumb>
          <BreadcrumbList>
            {path.map((p, i) => (
              <React.Fragment key={p.id || 'root'}>
                <BreadcrumbItem>
                  {i < path.length - 1 ? (
                    <BreadcrumbLink
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        handleBreadcrumbClick(i);
                      }}
                    >
                      {p.name}
                    </BreadcrumbLink>
                  ) : (
                    <BreadcrumbPage>{p.name}</BreadcrumbPage>
                  )}
                </BreadcrumbItem>
                {i < path.length - 1 && <BreadcrumbSeparator />}
              </React.Fragment>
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
              onClick={() => handleSetView('list')}
            >
              <List className="h-4 w-4" />
            </Button>
            <Button
              variant={view === 'grid' ? 'secondary' : 'ghost'}
              size="icon"
              className="h-8 w-8"
              onClick={() => handleSetView('grid')}
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="gap-1">
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => openSimpleDialog('newFolder')}>
                <FolderPlus className="mr-2 h-4 w-4" />
                <span>New Folder</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                <FileUp className="mr-2 h-4 w-4" />
                <span>File Upload</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => folderInputRef.current?.click()}>
                <FolderUp className="mr-2 h-4 w-4" />
                <span>Folder Upload</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => openSimpleDialog('bulkUpload')}>
                <Terminal className="mr-2 h-4 w-4" />
                <span>Bulk Upload</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div ref={dropRoot} className={cn("flex-1 overflow-auto -mx-4 sm:-mx-6 px-4 sm:px-6 rounded-lg", isOverRoot && 'bg-accent/10')}>
        {(!view || (isLoading && items.length === 0)) && (
          view === 'grid' || !view ? (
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
          )
        )}

        {view && (!isLoading || items.length > 0) ? (
          view === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-4">
              {filteredFiles.map((item, index) => (
                <DraggableItem key={item.id} item={item}>
                  <Card 
                    onClick={(e) => handleItemClick(e, item, index)}
                    onContextMenu={(e) => handleContextMenu(e, item)}
                    data-selected={selectedItems.has(item.id)}
                    className="group relative overflow-hidden cursor-pointer data-[selected=true]:ring-2 data-[selected=true]:ring-primary"
                  >
                    <CardHeader className="relative p-0 items-center justify-center aspect-square">
                      <ItemThumbnail item={item} />
                    </CardHeader>
                    <CardContent className="p-2">
                      <CardTitle className="text-sm font-medium leading-none truncate">{item.name}</CardTitle>
                      <CardDescription className="text-xs">{item.size}</CardDescription>
                    </CardContent>
                    <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {renderFileActions(item)}
                    </div>
                  </Card>
                </DraggableItem>
              ))}
            </div>
          ) : (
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
                {filteredFiles.map((item, index) => (
                  <DraggableItem key={item.id} item={item}>
                    <TableRow 
                      onClick={(e) => handleItemClick(e, item, index)}
                      onContextMenu={(e) => handleContextMenu(e, item)}
                      data-selected={selectedItems.has(item.id)}
                      className={cn(
                        'cursor-pointer',
                        'data-[selected=true]:bg-accent/50'
                      )}
                    >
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
                  </DraggableItem>
                ))}
              </TableBody>
            </Table>
          )
        ) : null}

        {shouldShowLoadMore && (
            <div className="mt-6 flex justify-center">
                <Button onClick={() => loadItems(true)} disabled={isLoading}>
                    {isLoading ? 'Loading...' : 'Load More'}
                </Button>
            </div>
        )}
      </div>

      <ContextualMenu />

      <UploadProgressToast 
        uploads={uploads} 
        onCancel={handleCancelUpload} 
        onClear={() => setUploads(prev => prev.filter(u => u.status !== 'completed' && u.status !== 'error'))}
      />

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
        onConfirm={() => handleDelete(itemsForDeleteDialog)}
        items={itemsForDeleteDialog}
      />
       <PreviewDialog
        open={dialogState.preview}
        onOpenChange={closeDialogs}
        item={dialogState.activeItem}
      />
      <BulkUploadDialog
        open={dialogState.bulkUpload}
        onOpenChange={closeDialogs}
      />
      <FileConflictDialog
        open={dialogState.fileConflict.open}
        fileName={dialogState.fileConflict.fileName}
        onOpenChange={(open) => {
            if (!open && dialogState.fileConflict.onConfirm) {
                dialogState.fileConflict.onConfirm('keep-both'); 
                closeDialogs();
            }
        }}
        onConfirm={(resolution) => {
            if (dialogState.fileConflict.onConfirm) {
              dialogState.fileConflict.onConfirm(resolution);
            }
        }}
      />
    </div>
  );
}
