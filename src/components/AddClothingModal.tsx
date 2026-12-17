"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { ChevronDown, Info, Loader2, X } from "lucide-react";
import {
  Saved,
  Upload as JiggiconUpload,
  type JiggiconHandle,
} from "jiggicons-react";
import { Button } from "@/components/Button";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import {
  getErrorMessage,
  isAbortError,
  isApiError,
} from "@/services/apiClient";
import { classifyGarmentImage } from "@/services/wardrobe";
import type {
  Garment,
  GarmentCategory,
  MLGarmentCategory,
} from "@/types/wardrobe";
import { DISPLAY_CATEGORIES } from "@/utils/categories";
import styles from "./AddClothingModal.module.css";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const IMAGE_FADE_IN_MS = 200;
const MIN_PROCESSING_DURATION_MS = 1400;
const GLOW_FADEOUT_MS = 250;
const GLOW_SETTLE_MS = 750;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);
const EXTENSION_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".heic": "image/heic",
  ".heif": "image/heif",
};
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface AddClothingPayload {
  id?: string;
  uploadId?: string;
  name: string;
  category: GarmentCategory;
  mlCategory?: MLGarmentCategory;
  imageFile?: File | null;
}

export interface AddClothingModalProps {
  isOpen: boolean;
  editingGarment?: Garment | null;
  onClose: () => void;
  onSubmit: (payload: AddClothingPayload) => Promise<void>;
}

interface ClassificationState {
  uploadId: string;
  predictedDisplayCategory: GarmentCategory;
  predictedMlCategory: MLGarmentCategory;
  confidence: number;
  displayConfidence: number | null;
  displayMargin: number | null;
  isUncertain: boolean;
  topSuggestions: GarmentCategory[];
  duplicateMatch: {
    id: string;
    name: string;
    displayCategory: GarmentCategory;
  } | null;
  expiresAt: string;
}

type ClassificationErrorKind =
  | "invalid-image"
  | "unsupported"
  | "service-failure";

type AiProcessingPhase =
  | "idle"
  | "image-entering"
  | "analyzing"
  | "glow-fading"
  | "revealing"
  | "uncertain"
  | "settled"
  | "error";

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function resolveValidatedFile(file: File): File | null {
  const mime = file.type.toLowerCase();
  if (ALLOWED_MIME_TYPES.has(mime)) {
    return file;
  }
  const lowerName = file.name.toLowerCase();
  const matchedExt = Object.keys(EXTENSION_TO_MIME).find((ext) =>
    lowerName.endsWith(ext)
  );
  if (!matchedExt) {
    return null;
  }
  const inferredMime = EXTENSION_TO_MIME[matchedExt];
  return new File([file], file.name, {
    type: inferredMime,
    lastModified: file.lastModified,
  });
}

function isHeicFile(file: File): boolean {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return (
    mime === "image/heic" ||
    mime === "image/heif" ||
    name.endsWith(".heic") ||
    name.endsWith(".heif")
  );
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
  onSubmit: (payload: AddClothingPayload) => Promise<void>;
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
  const uploadIconRef = useRef<JiggiconHandle>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const classifyAbortRef = useRef<AbortController | null>(null);
  const classifySeqRef = useRef(0);
  const aiTimersRef = useRef<number[]>([]);

  const [garmentName, setGarmentName] = useState(
    editingGarment?.name ?? ""
  );
  const [category, setCategory] = useState<GarmentCategory | "">(
    editingGarment?.category ?? ""
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    editingGarment?.imageUrl ?? null
  );
  const [previewFailed, setPreviewFailed] = useState(false);
  const [fileName, setFileName] = useState<string | null>(
    editingGarment?.imageUrl ? `${editingGarment.name}` : null
  );
  const [fileSizeLabel, setFileSizeLabel] = useState<string | null>(
    editingGarment?.imageUrl ? "Existing image" : null
  );
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isClassifying, setIsClassifying] = useState(false);
  const [aiPhase, setAiPhase] = useState<AiProcessingPhase>("idle");
  const [classification, setClassification] =
    useState<ClassificationState | null>(null);
  const [classificationError, setClassificationError] = useState<string | null>(
    null
  );
  const [classificationErrorKind, setClassificationErrorKind] =
    useState<ClassificationErrorKind | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const clearAiTimers = useCallback(() => {
    for (const timerId of aiTimersRef.current) {
      window.clearTimeout(timerId);
    }
    aiTimersRef.current = [];
  }, []);

  const scheduleAiTimer = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      aiTimersRef.current = aiTimersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    aiTimersRef.current.push(id);
    return id;
  }, []);

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const abortClassification = useCallback(() => {
    clearAiTimers();
    if (classifyAbortRef.current) {
      classifyAbortRef.current.abort();
      classifyAbortRef.current = null;
    }
  }, [clearAiTimers]);

  useEffect(() => {
    return () => {
      abortClassification();
      revokeObjectUrl();
    };
  }, [abortClassification, revokeObjectUrl]);

  useBodyScrollLock(true);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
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
      previousFocusRef.current?.focus();
    };
  }, [onClose, isSubmitting]);

  const runClassification = useCallback(
    async (file: File, options?: { skipImageFade?: boolean }) => {
      abortClassification();
      const seq = ++classifySeqRef.current;
      const controller = new AbortController();
      classifyAbortRef.current = controller;

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      setIsClassifying(true);
      setClassification(null);
      setClassificationError(null);
      setClassificationErrorKind(null);
      setErrorMessage(null);

      // Start model inference immediately at t=0
      const startedAt = performance.now();
      const classifyPromise = classifyGarmentImage(file, controller.signal);

      if (prefersReducedMotion || options?.skipImageFade) {
        setAiPhase("analyzing");
      } else {
        setAiPhase("image-entering");
        scheduleAiTimer(() => {
          if (seq === classifySeqRef.current) {
            setAiPhase("analyzing");
          }
        }, IMAGE_FADE_IN_MS);
      }

      try {
        const result = await classifyPromise;
        if (seq !== classifySeqRef.current) {
          return;
        }

        if (!prefersReducedMotion) {
          const elapsed = performance.now() - startedAt;
          const remainingMinMs = Math.max(
            0,
            MIN_PROCESSING_DURATION_MS - elapsed
          );
          if (remainingMinMs > 0) {
            await new Promise<void>((resolve) => {
              scheduleAiTimer(resolve, remainingMinMs);
            });
          }
          if (seq !== classifySeqRef.current) {
            return;
          }

          setAiPhase("glow-fading");
          await new Promise<void>((resolve) => {
            scheduleAiTimer(resolve, GLOW_FADEOUT_MS);
          });
          if (seq !== classifySeqRef.current) {
            return;
          }
        }

        const isUncertain = Boolean(result.is_uncertain);
        const suggestions = (result.top_suggestions ?? [])
          .map((item) => item.category)
          .slice(0, 3);

        setClassification({
          uploadId: result.upload_id,
          predictedDisplayCategory: result.predicted_display_category,
          predictedMlCategory: result.predicted_ml_category,
          confidence: result.confidence,
          displayConfidence: result.display_confidence ?? null,
          displayMargin: result.display_margin ?? null,
          isUncertain,
          topSuggestions:
            suggestions.length > 0
              ? suggestions
              : [result.predicted_display_category],
          duplicateMatch: result.duplicate_match
            ? {
                id: result.duplicate_match.id,
                name: result.duplicate_match.name,
                displayCategory: result.duplicate_match.display_category,
              }
            : null,
          expiresAt: result.expires_at,
        });
        // Require explicit category selection when prediction is uncertain
        setCategory(isUncertain ? "" : result.predicted_display_category);
        setIsClassifying(false);

        if (isUncertain) {
          setAiPhase("uncertain");
        } else if (prefersReducedMotion) {
          setAiPhase("settled");
        } else {
          setAiPhase("revealing");
          scheduleAiTimer(() => {
            if (seq === classifySeqRef.current) {
              setAiPhase("settled");
            }
          }, GLOW_SETTLE_MS);
        }
      } catch (error) {
        if (isAbortError(error) || seq !== classifySeqRef.current) {
          return;
        }
        clearAiTimers();
        setClassification(null);
        let errorKind: ClassificationErrorKind = "service-failure";
        if (isApiError(error)) {
          if (error.status === 400 || error.status === 422) {
            errorKind = "invalid-image";
          } else if (error.status === 413 || error.status === 415) {
            errorKind = "unsupported";
          }
        }
        setClassificationErrorKind(errorKind);
        setClassificationError(
          getErrorMessage(error, "Unable to classify the selected image.")
        );
        setIsClassifying(false);
        setAiPhase("error");
      }
    },
    [abortClassification, clearAiTimers, scheduleAiTimer]
  );

  const handleSelectedFile = (rawFile: File) => {
    setErrorMessage(null);
    setClassificationError(null);

    const validatedFile = resolveValidatedFile(rawFile);
    if (!validatedFile) {
      setErrorMessage(
        "Unsupported file format. Please select a JPG, PNG, WebP, or HEIC image."
      );
      return;
    }

    if (validatedFile.size === 0) {
      setErrorMessage("Selected image file is empty.");
      return;
    }

    if (validatedFile.size > MAX_FILE_SIZE_BYTES) {
      setErrorMessage("File exceeds the 10 MB maximum size limit.");
      return;
    }

    revokeObjectUrl();
    const nextUrl = URL.createObjectURL(validatedFile);
    objectUrlRef.current = nextUrl;

    setSelectedFile(validatedFile);
    setPreviewUrl(nextUrl);
    setPreviewFailed(isHeicFile(validatedFile));
    setFileName(validatedFile.name);
    setFileSizeLabel(formatFileSize(validatedFile.size));

    if (!isEditing) {
      const baseName = validatedFile.name
        .replace(/\.[^/.]+$/, "")
        .replace(/[-_]+/g, " ");
      setGarmentName(baseName);
      setCategory("");
      void runClassification(validatedFile);
    }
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
    abortClassification();
    classifySeqRef.current += 1;
    revokeObjectUrl();

    setSelectedFile(null);
    setPreviewUrl(null);
    setPreviewFailed(false);
    setFileName(null);
    setFileSizeLabel(null);
    setIsDragging(false);
    setClassification(null);
    setClassificationError(null);
    setClassificationErrorKind(null);
    setIsClassifying(false);
    setAiPhase("idle");
    setErrorMessage(null);
    if (!isEditing) {
      setGarmentName("");
      setCategory("");
    }
  };

  const handleRequestClose = () => {
    if (isSubmitting) return;
    abortClassification();
    onClose();
  };

  const hasSelectedImage = Boolean(previewUrl);
  const isDropzoneHidden = hasSelectedImage || isSubmitting;

  const canSubmit = isEditing
    ? garmentName.trim().length > 0 && category !== "" && !isSubmitting
    : Boolean(
        classification?.uploadId &&
          garmentName.trim().length > 0 &&
          category !== "" &&
          !isClassifying &&
          !isSubmitting
      );

  const handleConfirm = async () => {
    if (!canSubmit || !category) return;
    setErrorMessage(null);

    if (!isEditing && classification) {
      const expiresMs = new Date(classification.expiresAt).getTime();
      if (!Number.isNaN(expiresMs) && expiresMs <= Date.now()) {
        setClassification(null);
        setClassificationError(
          "Your staged upload expired. Re-classify the image to continue."
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        id: editingGarment?.id,
        uploadId: classification?.uploadId,
        name: garmentName.trim(),
        category,
        mlCategory:
          classification &&
          category === classification.predictedDisplayCategory
            ? classification.predictedMlCategory
            : undefined,
        imageFile: selectedFile,
      });
      onClose();
    } catch (error) {
      if (isApiError(error) && (error.isExpiredUpload || error.status === 404)) {
        setClassification(null);
        setClassificationErrorKind("service-failure");
        setClassificationError(
          "Your staged upload expired. Re-classify the image to save."
        );
        setAiPhase("error");
      } else {
        setErrorMessage(
          getErrorMessage(error, "Unable to save garment. Please try again.")
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const isGlowVisible = !isEditing && aiPhase === "analyzing";
  const isGlowFading = !isEditing && aiPhase === "glow-fading";
  const isCategoryAnalyzing =
    !isEditing &&
    (aiPhase === "image-entering" ||
      aiPhase === "analyzing" ||
      aiPhase === "glow-fading");
  const isCategoryRevealing = !isEditing && aiPhase === "revealing";
  const isUncertainResult =
    !isEditing && !isClassifying && !classificationError && Boolean(classification?.isUncertain);

  return (
    <div
      className={styles.backdrop}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          handleRequestClose();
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
        <div className={styles.modalHeaderRegion}>
          <div className={styles.mobileTopBar}>
            <span className={styles.mobileBrand}>Wearable</span>
            <button
              type="button"
              className={styles.iconCloseButton}
              aria-label="Close add clothing dialog"
              onClick={handleRequestClose}
              disabled={isSubmitting}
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
              onClick={handleRequestClose}
              disabled={isSubmitting}
            >
              <X size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </header>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif"
          className={styles.hiddenInput}
          onChange={handleFileInputChange}
        />

        <div className={styles.modalBody}>
          <div className={styles.mediaSlotSection}>
          <div
            className={`${styles.mediaCollapse} ${
              hasSelectedImage ? styles.mediaCollapseOpen : ""
            }`}
            aria-hidden={!hasSelectedImage}
          >
            <div className={styles.mediaCollapseInner}>
              {previewUrl && (
                <div className={styles.previewCard}>
                  <div className={styles.previewMediaWrapper}>
                    <div
                      className={`${styles.aiAura} ${
                        isGlowVisible
                          ? styles.aiAuraVisible
                          : isGlowFading
                            ? styles.aiAuraFading
                            : ""
                      }`}
                      aria-hidden="true"
                    />
                    <div className={styles.previewMediaClip}>
                      {previewFailed ? (
                        <div key={previewUrl} className={styles.heicFallback}>
                          <span>HEIC Preview N/A</span>
                        </div>
                      ) : (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          key={previewUrl}
                          src={previewUrl}
                          alt={fileName ?? "Selected garment preview"}
                          className={styles.previewImage}
                          onError={() => setPreviewFailed(true)}
                        />
                      )}
                      <div
                        className={`${styles.aiWaveOverlay} ${
                          isGlowVisible
                            ? styles.aiWaveOverlayVisible
                            : isGlowFading
                              ? styles.aiWaveOverlayFading
                              : ""
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                  <div className={styles.previewBody}>
                    <p className={styles.previewFilename}>{fileName}</p>
                    <p className={styles.previewMeta}>
                      {fileSizeLabel} &nbsp;·&nbsp;{" "}
                      {isClassifying
                        ? "Analyzing garment..."
                        : classificationError
                          ? "Classification failed"
                          : "Ready"}
                    </p>

                    <div className={styles.previewLinksDesktop}>
                      <button
                        type="button"
                        className={styles.inlineLink}
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isSubmitting}
                      >
                        Replace image
                      </button>
                      {!isEditing && (
                        <>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            className={styles.inlineLink}
                            onClick={handleRemoveImage}
                            disabled={isSubmitting}
                          >
                            Remove
                          </button>
                        </>
                      )}
                    </div>

                    <div className={styles.previewActionsMobile}>
                      <Button
                        variant="secondary"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isSubmitting}
                      >
                        Replace image
                      </Button>
                      {!isEditing && (
                        <Button
                          variant="secondary"
                          onClick={handleRemoveImage}
                          disabled={isSubmitting}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div
            className={`${styles.mediaCollapse} ${
              !hasSelectedImage ? styles.mediaCollapseOpen : ""
            }`}
            aria-hidden={hasSelectedImage}
          >
            <div className={styles.mediaCollapseInner}>
              <div
                className={`${styles.dropzone} ${
                  isDragging && !isDropzoneHidden ? styles.dropzoneActive : ""
                }`}
                role="button"
                tabIndex={isDropzoneHidden ? -1 : 0}
                aria-disabled={isDropzoneHidden}
                aria-label="Upload garment photo"
                onClick={() => {
                  if (!isDropzoneHidden) {
                    fileInputRef.current?.click();
                  }
                }}
                onKeyDown={(event) => {
                  if (isDropzoneHidden) return;
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(event) => {
                  if (isDropzoneHidden) return;
                  event.preventDefault();
                  if (!isDragging) {
                    uploadIconRef.current?.play();
                  }
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(event) => {
                  if (isDropzoneHidden) {
                    event.preventDefault();
                    return;
                  }
                  handleDrop(event);
                }}
              >
                <JiggiconUpload
                  ref={uploadIconRef}
                  size={20}
                  variant="outline"
                  animate="hover"
                  sound={false}
                  className={styles.uploadIcon}
                />
                <p className={styles.dropzoneTitle}>
                  Drag &amp; drop a garment photo
                </p>
                <p className={styles.dropzoneHint}>
                  or browse files &nbsp;·&nbsp; JPG, PNG, WebP, or HEIC, up to 10
                  MB
                </p>
                <p className={styles.dropzoneGuidance}>
                  For best results, upload one clothing item per photo.
                </p>
                <Button
                  variant="secondary"
                  className={styles.browseButton}
                  disabled={isDropzoneHidden}
                  tabIndex={isDropzoneHidden ? -1 : undefined}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (!isDropzoneHidden) {
                      fileInputRef.current?.click();
                    }
                  }}
                >
                  Browse files
                </Button>
              </div>
            </div>
          </div>

          {errorMessage && (
            <p className={styles.errorText} role="alert">
              {errorMessage}
            </p>
          )}
        </div>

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
              disabled={isSubmitting}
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
                onChange={(event) => {
                  if (aiPhase === "revealing") {
                    setAiPhase("settled");
                  }
                  setCategory(event.target.value as GarmentCategory | "");
                }}
                className={`${styles.select} ${
                  isCategoryAnalyzing ? styles.selectAnalyzing : ""
                } ${isCategoryRevealing ? styles.selectRevealing : ""} ${
                  isCategoryRevealing && category ? styles.selectTextHidden : ""
                }`}
                disabled={isSubmitting}
              >
                <option value="">
                  {isCategoryAnalyzing ? "Analyzing garment..." : "Select category"}
                </option>
                {DISPLAY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {isCategoryRevealing && category && (
                <span className={styles.selectValueReveal} aria-hidden="true">
                  {category}
                </span>
              )}
              <ChevronDown
                size={16}
                strokeWidth={1.6}
                className={styles.selectIcon}
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        <div
          className={`${styles.detectionPanel} ${
            isCategoryAnalyzing
              ? styles.detectionPanelAnalyzing
              : classificationError
                ? styles.detectionPanelError
                : isUncertainResult
                  ? styles.detectionPanelUncertain
                  : isCategoryRevealing
                    ? styles.detectionPanelRevealing
                    : classification
                      ? styles.detectionPanelSuccess
                      : ""
          }`}
          aria-live="polite"
        >
          <div
            key={
              isEditing
                ? "editing"
                : isClassifying
                  ? "analyzing"
                  : classificationError
                    ? "error"
                    : classification
                      ? `result-${classification.uploadId}`
                      : "idle"
            }
            className={`${styles.detectionContent} ${
              !isEditing && (isClassifying || classification || classificationError)
                ? styles.resultReveal
                : ""
            }`}
          >
            <div className={styles.detectionHeader}>
              {isClassifying ? (
                <Loader2
                  size={16}
                  strokeWidth={1.6}
                  className={styles.spinner}
                  aria-hidden="true"
                />
              ) : !isEditing && !classificationError && classification && !isUncertainResult ? (
                <Saved
                  size={16}
                  variant="outline"
                  animate="mount"
                  sound={false}
                  className={`${styles.successIcon} ${
                    aiPhase === "settled" ? styles.successIconSettled : ""
                  }`}
                />
              ) : (
                <Info
                  size={16}
                  strokeWidth={1.6}
                  className={
                    !isEditing && classificationError ? styles.errorIcon : undefined
                  }
                  aria-hidden="true"
                />
              )}
              <p
                className={`${styles.detectionTitle} ${
                  !isEditing && classificationError
                    ? styles.detectionTitleError
                    : ""
                }`}
              >
                {isEditing
                  ? selectedFile
                    ? "New image ready — embedding updates on save"
                    : `Current category: ${category || editingGarment?.category}`
                  : isClassifying
                    ? "Analyzing garment..."
                    : classificationError
                      ? classificationErrorKind === "invalid-image"
                        ? "Image couldn’t be used"
                        : classificationErrorKind === "unsupported"
                          ? "Unsupported file"
                          : "Classification unavailable"
                      : classification
                        ? isUncertainResult
                          ? "Suggested category needs review"
                          : `Suggested category: ${classification.predictedDisplayCategory}`
                        : "Waiting for garment image"}
              </p>
            </div>
            <p className={styles.detectionBody}>
              {isEditing
                ? "Update the name or category, or replace the image to regenerate its visual embedding."
                : isClassifying
                  ? "Extracting visual features and identifying category..."
                  : classificationError
                    ? classificationError
                    : classification
                      ? isUncertainResult
                        ? category
                          ? `Selected ${category}. Confirm below to save this garment.`
                          : "Please select the best matching category above, or replace with a clearer photo of one garment."
                        : category &&
                            category !== classification.predictedDisplayCategory
                          ? `Updated to ${category}. Confirm below to save this garment.`
                          : "You can adjust the garment name or category above before saving."
                      : "Upload a clothing photo above to get a category suggestion."}
            </p>
            {!isEditing && isUncertainResult && classification && (
              <div className={styles.suggestionChips} role="group" aria-label="Category suggestions">
                {classification.topSuggestions.map((suggestedCat) => (
                  <button
                    key={suggestedCat}
                    type="button"
                    className={`${styles.suggestionChip} ${
                      category === suggestedCat ? styles.suggestionChipActive : ""
                    }`}
                    onClick={() => setCategory(suggestedCat)}
                  >
                    {suggestedCat}
                  </button>
                ))}
              </div>
            )}
            {!isEditing && classification?.duplicateMatch && (
              <p className={styles.duplicateNotice}>
                Matches an existing item in your wardrobe ({classification.duplicateMatch.name} ·{" "}
                {classification.duplicateMatch.displayCategory}). You can still add it or replace the image.
              </p>
            )}
            {!isEditing && classificationError && selectedFile && !isClassifying && (
              <div className={styles.detectionActions}>
                {classificationErrorKind === "service-failure" && (
                  <button
                    type="button"
                    className={styles.inlineLink}
                    onClick={() =>
                      void runClassification(selectedFile, { skipImageFade: true })
                    }
                  >
                    Retry classification
                  </button>
                )}
                <button
                  type="button"
                  className={styles.inlineLink}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Replace image
                </button>
                <button
                  type="button"
                  className={styles.inlineLink}
                  onClick={handleRemoveImage}
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        </div>
        </div>

        <div className={styles.modalFooterRegion}>
          <div className={styles.divider} aria-hidden="true" />

          <footer className={styles.footer}>
            <Button
              variant="secondary"
              className={styles.footerCancelButton}
              onClick={handleRequestClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!canSubmit}
              className={styles.footerConfirmButton}
              onClick={() => void handleConfirm()}
            >
              {isSubmitting
                ? isEditing
                  ? "Saving changes..."
                  : "Adding clothing..."
                : isEditing
                  ? "Save changes"
                  : "Confirm & add clothing"}
            </Button>
          </footer>
        </div>
      </div>
    </div>
  );
}
