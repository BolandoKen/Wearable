"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { ChevronDown, Info, Upload, X } from "lucide-react";
import { Button } from "@/components/Button";
import type { Garment, GarmentCategory } from "@/types/wardrobe";
import { DISPLAY_CATEGORIES } from "@/utils/categories";
import styles from "./AddClothingModal.module.css";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png"]);
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface AddClothingPayload {
  id?: string;
  name: string;
  category: GarmentCategory;
  imageUrl?: string;
}

export interface AddClothingModalProps {
  isOpen: boolean;
  editingGarment?: Garment | null;
  onClose: () => void;
  onSubmit: (payload: AddClothingPayload) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AddClothingModal({
  isOpen,
  editingGarment = null,
  onClose,
  onSubmit,
}: AddClothingModalProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <AddClothingDialogContent
      key={editingGarment?.id ?? "new-garment"}
      editingGarment={editingGarment}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  );
}

interface AddClothingDialogContentProps {
  editingGarment: Garment | null;
  onClose: () => void;
  onSubmit: (payload: AddClothingPayload) => void;
}

function AddClothingDialogContent({
  editingGarment,
  onClose,
  onSubmit,
}: AddClothingDialogContentProps) {
  const isEditing = Boolean(editingGarment);
  const titleId = useId();
  const nameInputId = useId();
  const categorySelectId = useId();

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const [garmentName, setGarmentName] = useState(
    editingGarment?.name ?? ""
  );
  const [category, setCategory] = useState<GarmentCategory | "">(
    editingGarment?.category ?? ""
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    editingGarment?.imageUrl ?? null
  );
  const [fileName, setFileName] = useState<string | null>(
    editingGarment?.imageUrl ? `${editingGarment.name}.jpg` : null
  );
  const [fileSizeLabel, setFileSizeLabel] = useState<string | null>(
    editingGarment?.imageUrl ? "Existing image" : null
  );
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [onClose]);

  const handleSelectedFile = (file: File) => {
    setErrorMessage(null);

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setErrorMessage(
        "Unsupported file format. Please select a JPG or PNG image."
      );
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMessage("File exceeds the 10 MB maximum size limit.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPreviewUrl(reader.result);
        setFileName(file.name);
        setFileSizeLabel(formatFileSize(file.size));
        if (!garmentName.trim()) {
          const baseName = file.name
            .replace(/\.[^/.]+$/, "")
            .replace(/[-_]+/g, " ");
          setGarmentName(baseName);
        }
      }
    };
    reader.onerror = () => {
      setErrorMessage("Could not read the selected image file.");
    };
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      handleSelectedFile(file);
    }
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      handleSelectedFile(file);
    }
  };

  const handleRemoveImage = () => {
    setPreviewUrl(null);
    setFileName(null);
    setFileSizeLabel(null);
    setErrorMessage(null);
  };

  const hasValidImage = isEditing
    ? Boolean(previewUrl || editingGarment)
    : Boolean(previewUrl);
  const canSubmit =
    hasValidImage && garmentName.trim().length > 0 && category !== "";

  const handleConfirm = () => {
    if (!canSubmit || !category) return;
    onSubmit({
      id: editingGarment?.id,
      name: garmentName.trim(),
      category,
      imageUrl: previewUrl ?? undefined,
    });
    onClose();
  };

  return (
    <div
      className={styles.backdrop}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className={styles.mobileTopBar}>
          <span className={styles.mobileBrand}>Wearable</span>
          <button
            type="button"
            className={styles.iconCloseButton}
            aria-label="Close add clothing dialog"
            onClick={onClose}
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <header className={styles.header}>
          <div className={styles.headingGroup}>
            <p className={styles.eyebrow}>
              {isEditing ? "UPDATE GARMENT" : "ADD TO YOUR WARDROBE"}
            </p>
            <h2 id={titleId} className={styles.title}>
              {isEditing ? "Edit garment" : "Add clothing"}
            </h2>
            <p className={styles.subtitle}>
              One garment at a time. Ready for your next outfit.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className={`${styles.iconCloseButton} ${styles.desktopCloseButton}`}
            aria-label="Close add clothing dialog"
            onClick={onClose}
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>

        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
          className={styles.hiddenInput}
          onChange={handleFileInputChange}
        />

        <div
          className={`${styles.dropzone} ${
            isDragging ? styles.dropzoneActive : ""
          }`}
          role="button"
          tabIndex={0}
          aria-label="Upload garment photo"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          <Upload
            size={20}
            strokeWidth={1.5}
            className={styles.uploadIcon}
            aria-hidden="true"
          />
          <p className={styles.dropzoneTitle}>Drag &amp; drop a garment photo</p>
          <p className={styles.dropzoneHint}>
            or browse files &nbsp;·&nbsp; JPG or PNG, up to 10 MB
          </p>
          <Button
            variant="secondary"
            className={styles.browseButton}
            onClick={(event) => {
              event.stopPropagation();
              fileInputRef.current?.click();
            }}
          >
            Browse files
          </Button>
        </div>

        {errorMessage && (
          <p className={styles.errorText} role="alert">
            {errorMessage}
          </p>
        )}

        {previewUrl && (
          <div className={styles.previewCard}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={fileName ?? "Selected garment preview"}
              className={styles.previewImage}
            />
            <div className={styles.previewBody}>
              <p className={styles.previewFilename}>{fileName}</p>
              <p className={styles.previewMeta}>
                {fileSizeLabel} &nbsp;·&nbsp; Ready to add
              </p>

              <div className={styles.previewLinksDesktop}>
                <button
                  type="button"
                  className={styles.inlineLink}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Replace image
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className={styles.inlineLink}
                  onClick={handleRemoveImage}
                >
                  Remove
                </button>
              </div>

              <div className={styles.previewActionsMobile}>
                <Button
                  variant="secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Replace image
                </Button>
                <Button variant="secondary" onClick={handleRemoveImage}>
                  Remove
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className={styles.formGrid}>
          <div className={styles.field}>
            <label htmlFor={nameInputId} className={styles.fieldLabel}>
              Garment name
            </label>
            <input
              id={nameInputId}
              type="text"
              value={garmentName}
              onChange={(event) => setGarmentName(event.target.value)}
              placeholder="e.g. Oxford shirt"
              className={styles.input}
            />
          </div>

          <div className={styles.field}>
            <label htmlFor={categorySelectId} className={styles.fieldLabel}>
              Category
            </label>
            <div className={styles.selectWrapper}>
              <select
                id={categorySelectId}
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as GarmentCategory | "")
                }
                className={styles.select}
              >
                <option value="">Select category</option>
                {DISPLAY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={16}
                strokeWidth={1.6}
                className={styles.selectIcon}
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        <div className={styles.detectionPanel}>
          <div className={styles.detectionHeader}>
            <Info size={16} strokeWidth={1.6} aria-hidden="true" />
            <p className={styles.detectionTitle}>
              {category
                ? `Selected category: ${category}`
                : "Manual category selection"}
            </p>
          </div>
          <p className={styles.detectionBody}>
            Automatic ViT category detection will run once the backend service
            is connected. Choose a category above before saving to your
            wardrobe.
          </p>
        </div>

        <div className={styles.divider} aria-hidden="true" />

        <footer className={styles.footer}>
          <Button
            variant="secondary"
            className={styles.footerCancelButton}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!canSubmit}
            className={styles.footerConfirmButton}
            onClick={handleConfirm}
          >
            {isEditing ? "Save changes" : "Confirm & add clothing"}
          </Button>
        </footer>
      </div>
    </div>
  );
}
