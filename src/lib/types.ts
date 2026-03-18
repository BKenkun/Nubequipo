import type { Timestamp } from 'firebase/firestore';

export type FSItemType = 'folder' | 'image' | 'document' | 'video' | 'audio' | 'archive' | 'other';

// This is the view model for the FileBrowser component
export interface FSItem {
  id: string;
  name: string;
  type: FSItemType;
  size: string;
  modified: string;
  owner: string;
  // Raw data from Firestore
  db_item: DbFile | DbFolder;
}

// These represent the data structure in Firestore, based on backend.json
export interface DbFolder {
  id?: string;
  name: string;
  ownerId: string;
  parentId: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DbFile {
  id?: string;
  name: string;
  ownerId: string;
  folderId: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  sizeBytes: number;
  mimeType: string;
  storagePath: string;
}
