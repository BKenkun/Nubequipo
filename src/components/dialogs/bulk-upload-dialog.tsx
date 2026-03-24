'use client';

import { Copy, AlertTriangle, Terminal, Info } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { firebaseConfig } from '@/firebase/config';
import { useUser } from '@/firebase';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface BulkUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BulkUploadDialog({ open, onOpenChange }: BulkUploadDialogProps) {
  const { user } = useUser();
  const { toast } = useToast();
  const storageBucket = firebaseConfig.storageBucket;

  if (!user) return null;

  const destinationPath = `gs://${storageBucket}/users/${user.uid}/`;
  const command = `gsutil -m rsync -r /path/to/your/local/folder ${destinationPath}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(command);
    toast({
      title: 'Comando Copiado!',
      description: 'El comando gsutil ha sido copiado a tu portapapeles.',
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Terminal />
            Herramientas de Carga Masiva (Avanzado)
          </DialogTitle>
          <DialogDescription>
            Herramientas para migrar y sincronizar grandes volúmenes de datos.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="upload" className="w-full py-4">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="upload">1. Carga Masiva con gsutil</TabsTrigger>
            <TabsTrigger value="sync">2. Indexar Archivos</TabsTrigger>
          </TabsList>
          <TabsContent value="upload" className="mt-4">
            <p className="text-sm text-muted-foreground mb-4">
                Para subidas muy grandes (como 2TB!), la interfaz web no es fiable. Usa `gsutil`, una herramienta de línea de comandos profesional, para subidas rápidas y reanudables.
            </p>
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Advertencia Importante</AlertTitle>
              <AlertDescription>
                Los archivos subidos con `gsutil` **no aparecerán automáticamente** en "Mis Archivos". Esta herramienta se salta el catálogo de la aplicación. El paso 2 explica cómo hacerlos visibles.
              </AlertDescription>
            </Alert>

            <div className="space-y-4 py-4 text-sm">
                <p>
                    1. Primero, instala la Google Cloud CLI si no lo has hecho: {' '}
                    <a href="https://cloud.google.com/sdk/docs/install" target="_blank" rel="noopener noreferrer" className="underline text-primary">
                        guía de instalación de gcloud CLI
                    </a>.
                </p>
                <p>
                    2. Luego, ejecuta este comando en tu terminal para iniciar sesión:
                </p>
                <div className="p-2 rounded-md bg-muted font-mono text-xs">
                    gcloud auth login
                </div>
                <p>
                    3. Finalmente, usa `gsutil rsync` para subir tu carpeta. Reemplaza `/path/to/your/local/folder` con la ruta real en tu ordenador.
                </p>

                <div className="relative">
                    <div className="p-3 pr-12 rounded-md bg-muted font-mono text-xs overflow-x-auto">
                        {command}
                    </div>
                    <Button variant="ghost" size="icon" className="absolute top-1/2 right-2 -translate-y-1/2 h-7 w-7" onClick={handleCopy}>
                        <Copy className="h-4 w-4" />
                        <span className="sr-only">Copiar comando</span>
                    </Button>
                </div>
            </div>
          </TabsContent>
          <TabsContent value="sync" className="mt-4">
             <Alert>
              <Info className="h-4 w-4" />
              <AlertTitle>¿Por qué no aparecen mis archivos?</AlertTitle>
              <AlertDescription>
                Esta aplicación usa una base de datos (Firestore) para "catalogar" sus archivos. Al usar `gsutil`, se comunica directamente con el almacén (Cloud Storage), y la aplicación no se entera de que han llegado nuevos archivos. Para que aparezcan, necesitan ser añadidos al catálogo.
              </AlertDescription>
            </Alert>

            <div className="mt-4 space-y-3 pt-2">
               <h4 className="font-semibold">La Solución: Sincronización en el Servidor</h4>
               <p className="text-sm text-muted-foreground">
                 La solución estándar y más robusta es usar una función en el servidor (una <strong>Cloud Function</strong> de Firebase) que se active automáticamente cada vez que un nuevo archivo llega a Cloud Storage.
               </p>
               <p className="text-sm text-muted-foreground">
                 Esta función se encargaría de crear la entrada correspondiente en la base de datos de Firestore, haciendo que el archivo sea visible en la aplicación al instante.
               </p>
               <p className="text-sm text-muted-foreground">
                 Implementar este proceso de backend está fuera del alcance de lo que puedo hacer por ti automáticamente, ya que requiere permisos especiales de servidor (a través del Firebase Admin SDK). Sin embargo, este es el patrón de arquitectura que un desarrollador seguiría para crear una sincronización completa y automática.
               </p>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button">Entendido</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
