export type FSItem = {
  id: string;
  name: string;
  type: 'folder' | 'image' | 'document' | 'video' | 'audio' | 'archive' | 'other';
  size: string;
  modified: string;
  owner: string;
  path: string[];
};
