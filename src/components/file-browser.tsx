'use client';

import { useState, useMemo, useRef } from 'react';
import {
  Archive,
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
import type { FSItem } from '@/lib/types';
import { mockData } from '@/lib/mock-data';
import { NewFolderDialog } from './dialogs/new-folder-dialog';
import { ShareDialog } from './dialogs/share-dialog';
import { RenameDialog } from './dialogs/rename-dialog';
import { DeleteDialog } from './dialogs/delete-dialog';
import Image from 'next/image';
import { useStorage, useUser } from '@/firebase';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { useToast } from '@/hooks/use-toast';

const getFileIcon = (type: FSItem['type']) => {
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

export function FileBrowser() {
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [files, setFiles] = useState<FSItem[]>(mockData);
  const [searchQuery, setSearchQuery] = useState('');
  const [path, setPath] = useState<string[]>(['My Files']);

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
  const { toast } = useToast();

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

  const handleCreateFolder = (name: string) => {
    const newFolder: FSItem = {
      id: (files.length + 1).toString(),
      name,
      type: 'folder',
      size: '0 KB',
      modified: 'Just now',
      owner: 'You',
      path,
    };
    setFiles([newFolder, ...files]);
  };

  const handleRename = (newName: string) => {
    if (!dialogState.activeItem) return;
    setFiles(
      files.map((file) =>
        file.id === dialogState.activeItem!.id
          ? { ...file, name: newName }
          : file
      )
    );
  };
  
  const handleDelete = () => {
    if (!dialogState.activeItem) return;
    setFiles(files.filter((file) => file.id !== dialogState.activeItem!.id));
    closeDialogs();
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user || !storage) {
      return;
    }

    const { update } = toast({
        title: 'Uploading...',
        description: `Your file "${file.name}" is being uploaded.`,
    });

    try {
        const fileRefPath = `users/${user.uid}/files/${file.name}`;
        const sRef = storageRef(storage, fileRefPath);
        
        await uploadBytes(sRef, file);
        const downloadURL = await getDownloadURL(sRef);
        
        console.log('File available at', downloadURL);

        update({
            title: 'Upload Successful!',
            description: `"${file.name}" has been uploaded.`,
        });

    } catch (error) {
        console.error("Upload failed:", error);
        update({
            title: 'Upload Failed',
            description: 'There was a problem uploading your file.',
            variant: 'destructive',
        });
    } finally {
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    }
  };

  const filteredFiles = useMemo(() => 
    files.filter(file => file.name.toLowerCase().includes(searchQuery.toLowerCase())),
    [files, searchQuery]
  );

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
              <BreadcrumbItem key={i}>
                {i < path.length - 1 ? (
                  <>
                    <BreadcrumbLink href="#">{p}</BreadcrumbLink>
                    <BreadcrumbSeparator />
                  </>
                ) : (
                  <BreadcrumbPage>{p}</BreadcrumbPage>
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
        {view === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-4">
            {filteredFiles.map((item) => (
              <Card key={item.id} className="group relative overflow-hidden">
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
              {filteredFiles.map((item) => (
                <TableRow key={item.id}>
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
