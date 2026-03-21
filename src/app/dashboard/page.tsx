'use client';

import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { FileBrowser } from '@/components/file-browser';

export default function DashboardPage() {
  return (
    <DndProvider backend={HTML5Backend}>
      <FileBrowser />
    </DndProvider>
  );
}
