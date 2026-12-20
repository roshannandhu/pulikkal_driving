import { Camera, FileUp, UploadCloud } from 'lucide-react';
import { type DragEvent, type KeyboardEvent, useRef, useState } from 'react';
import { Button } from './Button';
import { cn } from './cn';
import { useIsPhone } from './use-is-phone';

export interface DropzoneProps {
  accept?: string;
  label?: string;
  caption?: string;
  disabled?: boolean;
  /** When true (or when `accept` includes `image`), phones show "Take photo" + "Choose file". */
  photoMode?: boolean;
  onFileSelect: (file: File) => void;
  className?: string;
}

/**
 * CMP-Dropzone (docs/07 §5.4).
 * Dashed border drop area on desktop/tablet; on phones becomes two `lg` buttons for pictures
 * ("Take photo" with capture="environment" and "Choose file") or one button for other files.
 */
export function Dropzone({
  accept,
  label = 'Drag and drop a file here, or click to choose',
  caption,
  disabled = false,
  photoMode,
  onFileSelect,
  className,
}: DropzoneProps) {
  const isPhone = useIsPhone();
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const isImage = photoMode ?? Boolean(accept && accept.includes('image'));

  function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    onFileSelect(files[0]);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    handleFiles(e.dataTransfer.files);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInputRef.current?.click();
    }
  }

  const hiddenFileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept={accept}
      aria-label={label}
      disabled={disabled}
      className="sr-only"
      tabIndex={-1}
      onChange={(e) => {
        handleFiles(e.target.files);
        e.target.value = '';
      }}
    />
  );

  if (isPhone) {
    return (
      <div className={cn('space-y-2', className)}>
        {hiddenFileInput}
        {isImage && (
          <input
            ref={cameraInputRef}
            type="file"
            accept={accept ?? 'image/*'}
            capture="environment"
            aria-label="Take photo"
            disabled={disabled}
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        )}
        <div className={cn('grid gap-2', isImage ? 'grid-cols-2' : 'grid-cols-1')}>
          {isImage && (
            <Button
              variant="dark"
              size="lg"
              fullWidth
              disabled={disabled}
              className="px-3 md:px-5"
              icon={<Camera className="h-[18px] w-[18px]" />}
              onClick={() => cameraInputRef.current?.click()}
            >
              Take photo
            </Button>
          )}
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            disabled={disabled}
            className="px-3 md:px-5"
            icon={<FileUp className="h-[18px] w-[18px]" />}
            onClick={() => fileInputRef.current?.click()}
          >
            Choose file
          </Button>
        </div>
        {caption && <p className="text-[12px] leading-[1.4] text-text-muted">{caption}</p>}
      </div>
    );
  }

  return (
    <div className={className}>
      {hiddenFileInput}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (!disabled) fileInputRef.current?.click();
        }}
        onKeyDown={handleKeyDown}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'ui-transition-colors flex cursor-pointer flex-col items-center justify-center rounded-md border-[1.5px] border-dashed p-7 text-center',
          dragging
            ? 'border-red bg-red-soft'
            : 'border-border-strong bg-surface hover:border-black hover:bg-subtle',
          disabled && 'cursor-not-allowed opacity-50',
        )}
      >
        <UploadCloud className="mb-2 h-8 w-8 text-text-muted" aria-hidden="true" />
        <p className="text-[14px] font-medium text-text">{label}</p>
        {caption && <p className="mt-1 text-[12px] text-text-muted">{caption}</p>}
      </div>
    </div>
  );
}
