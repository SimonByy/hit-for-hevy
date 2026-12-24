"use client";

import { Share } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import type { ShareCard } from "@/lib/share";
import { shareImage } from "@/lib/share-image";

type Picture = { file: File; url: string };

/** A row that opens the picture of a workout or week, ready to share. */
export function ShareButton({ card, label }: { card: ShareCard; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 px-4 text-[17px] font-semibold text-accent active:bg-fill"
      >
        <Share size={20} strokeWidth={2} aria-hidden="true" />
        {label}
      </button>
      {/* Outside the card: a glass card would keep the sheet inside its own edges. */}
      {open
        ? createPortal(
            <BottomSheet open onClose={() => setOpen(false)} title={label}>
              <SharePicture card={card} />
            </BottomSheet>,
            document.body,
          )
        : null}
    </>
  );
}

/** Made before the tap on Share: phones only open their share menu right after a tap. */
function SharePicture({ card }: { card: ShareCard }) {
  const [picture, setPicture] = useState<Picture | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let url: string | null = null;
    let left = false;
    shareImage(card).then(
      (file) => {
        if (left) return;
        url = URL.createObjectURL(file);
        setPicture({ file, url });
      },
      () => setFailed(true),
    );
    return () => {
      left = true;
      if (url !== null) URL.revokeObjectURL(url);
    };
  }, [card]);
  const canShare = picture !== null && typeof navigator.canShare === "function" && navigator.canShare({ files: [picture.file] });

  async function share() {
    if (picture === null) return;
    setFailed(false);
    if (!canShare) {
      const link = document.createElement("a");
      link.href = picture.url;
      link.download = picture.file.name;
      link.click();
      return;
    }
    try {
      await navigator.share({ files: [picture.file] });
    } catch (error) {
      // Closing the share menu is no failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
    }
  }

  return (
    <div className="px-4">
      <div className="mx-auto mb-4 aspect-[4/5] max-h-[52dvh] overflow-hidden rounded-[18px] bg-fill">
        {picture !== null ? (
          // eslint-disable-next-line @next/next/no-img-element -- made on the phone itself, nothing to optimize
          <img src={picture.url} alt={`${card.headline}, ${card.kicker}`} className="h-full w-full object-contain" />
        ) : null}
      </div>
      {failed ? (
        <p role="alert" className="pb-3 text-center text-[15px] leading-[20px] text-label">
          Could not share the picture. Try again.
        </p>
      ) : null}
      <PrimaryButton onClick={() => void share()} disabled={picture === null}>
        {picture === null || canShare ? "Share" : "Save image"}
      </PrimaryButton>
    </div>
  );
}
