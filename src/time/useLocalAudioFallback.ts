import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";

export interface LocalAudioFile {
  url: string;
  name: string;
}

/**
 * Manages browser-local audio fallback (file picker & drag-and-drop)
 * and revokes Object URLs when replaced or unmounted.
 */
export function useLocalAudioFallback(audioMissing: boolean) {
  const [localAudio, setLocalAudio] = useState<LocalAudioFile | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const url = localAudio?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [localAudio?.url]);

  const selectFile = useCallback((file: File | null | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setLocalAudio({ url, name: file.name });
  }, []);

  const clear = useCallback(() => {
    setLocalAudio(null);
  }, []);

  const openPicker = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const dropHandlers = {
    onDragOver: (e: DragEvent<HTMLElement>) => {
      e.preventDefault();
      setIsDragging(true);
    },
    onDragLeave: () => {
      setIsDragging(false);
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      e.preventDefault();
      setIsDragging(false);
      selectFile(e.dataTransfer.files?.[0]);
    },
  };

  return {
    localAudio,
    effectiveAudioMissing: audioMissing && !localAudio,
    isDragging,
    inputRef,
    selectFile,
    clear,
    openPicker,
    dropHandlers,
  };
}
