'use client';

import { Copy, UserPlus, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PlaceHolderImages } from '@/lib/placeholder-images';

interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fileName: string;
}

export function ShareDialog({ open, onOpenChange, fileName }: ShareDialogProps) {
  const userAvatar = PlaceHolderImages.find(p => p.id === 'user-avatar');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share "{fileName}"</DialogTitle>
          <DialogDescription>
            Anyone with the link can view.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col space-y-4">
          <div className="flex space-x-2">
            <Input
              id="email"
              type="email"
              placeholder="person@example.com"
              className="flex-1"
            />
            <Button type="submit" size="sm" className="gap-1">
              <UserPlus className="h-4 w-4" />
              Add
            </Button>
          </div>
          <Separator />
          <div className="space-y-2">
            <h4 className="text-sm font-medium">People with access</h4>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                 <Avatar className="h-9 w-9">
                    {userAvatar && <AvatarImage src={userAvatar.imageUrl} alt="User avatar" />}
                    <AvatarFallback>U</AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-sm font-medium leading-none">You</p>
                  <p className="text-sm text-muted-foreground">Owner</p>
                </div>
              </div>
              <span className="text-sm text-muted-foreground">Owner</span>
            </div>
             <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                 <Avatar className="h-9 w-9">
                    <AvatarFallback>A</AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-sm font-medium leading-none">Ana</p>
                  <p className="text-sm text-muted-foreground">ana@example.com</p>
                </div>
              </div>
              <Select defaultValue="viewer">
                <SelectTrigger className="w-[110px]">
                  <SelectValue placeholder="Select a role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="viewer">Viewer</SelectItem>
                  <SelectItem value="editor">Editor</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <DialogFooter className="sm:justify-start">
          <div className="flex w-full space-x-2">
            <Input
              id="link"
              defaultValue={`https://nube-equipo.com/share/${fileName.replace(/\s/g, '-')}`}
              readOnly
            />
            <Button type="submit" size="sm" className="px-3">
              <span className="sr-only">Copy</span>
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
