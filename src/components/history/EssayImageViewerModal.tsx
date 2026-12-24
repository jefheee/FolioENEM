"use client";

import { ImageZoomModal } from "@/components/shared/ImageZoomModal";

interface EssayImageViewerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  imageUrl: string | null;
  year: number;
  title?: string;
}

export function EssayImageViewerModal({
  open,
  onOpenChange,
  imageUrl,
  year,
  title,
}: EssayImageViewerModalProps) {
  return (
    <ImageZoomModal
      open={open}
      onOpenChange={onOpenChange}
      src={imageUrl}
      alt={`Folha de redação do ENEM ${year}`}
      title={title ?? `Folha de Redação — ENEM ${year}`}
      subtitle="Arquivo privado do participante · Use o scroll (1x–4.5x), pinça ou duplo clique para ampliar."
      downloadName={`folha-redacao-enem-${year}.jpg`}
      whiteBackdrop={true}
    />
  );
}
