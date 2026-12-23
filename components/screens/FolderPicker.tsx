"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/client-api";
import type { Slot } from "@/lib/rotation";
import { BottomBar } from "@/components/ui/BottomBar";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Row } from "@/components/ui/Row";
import { Spinner } from "@/components/ui/Spinner";

type Folder = { id: number; title: string };

type FolderPickerProps = {
  /** onboarding: saves the folder and continues to the rotation. plan: saves; workouts outside the folder leave the rotation. */
  mode: "onboarding" | "plan";
  currentFolderId: number | null;
};

/** English (US) is also a common phone language elsewhere, so the time zone has to be American too. */
const usesPounds = () => /^(America|US)\/|^Pacific\/Honolulu$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone);

/** Lists the Hevy routine folders and saves the one the user picks. */
export function FolderPicker({ mode, currentFolderId }: FolderPickerProps) {
  const router = useRouter();
  const [folders, setFolders] = useState<Folder[] | null>(null);
  const [loadError, setLoadError] = useState<{ code: string; message: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(currentFolderId);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [preview, setPreview] = useState<{ folderId: number; routineIds: Set<string> } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiRequest<{ folders: Folder[] }>("/api/hevy/folders").then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setFolders(result.data.folders);
      } else {
        setLoadError({ code: result.code, message: result.message });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (mode !== "plan") {
      return;
    }
    let cancelled = false;
    apiRequest<{ slots: Slot[]; week: Slot[] }>("/api/rotation").then((result) => {
      if (!cancelled && result.ok) {
        setSlots([...result.data.slots, ...result.data.week]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  // Plan mode: which routines the newly picked folder still contains.
  useEffect(() => {
    if (mode !== "plan" || selectedId === null || selectedId === currentFolderId) {
      return;
    }
    let cancelled = false;
    apiRequest<{ routines: { id: string }[] }>(`/api/hevy/routines?folderId=${selectedId}`).then((result) => {
      if (!cancelled && result.ok) {
        setPreview({ folderId: selectedId, routineIds: new Set(result.data.routines.map((routine) => routine.id)) });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mode, selectedId, currentFolderId]);

  const loading = folders === null && loadError === null;
  const selected = folders?.find((folder) => folder.id === selectedId) ?? null;
  const changingFolder = mode === "plan" && selectedId !== null && selectedId !== currentFolderId;
  const previewReady = changingFolder && preview?.folderId === selectedId;
  const affected =
    previewReady && slots !== null && preview
      ? [...new Set(slots.flatMap((slot) => (slot.routineId === null || preview.routineIds.has(slot.routineId) ? [] : [slot.title.trim()])))]
      : [];
  const canSave =
    selected !== null &&
    !saving &&
    (!changingFolder || (previewReady && slots !== null));

  function retry() {
    setLoadError(null);
    setFolders(null);
    setReloadKey((key) => key + 1);
  }

  async function onSave() {
    if (!selected) {
      return;
    }
    setSaving(true);
    setSaveError(null);

    if (mode === "onboarding") {
      const result = await apiRequest("/api/settings", {
        method: "PUT",
        body: {
          folder_id: selected.id,
          folder_title: selected.title,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          // First time only. Everyone can switch in Settings.
          ...(currentFolderId === null && navigator.language === "en-US" && usesPounds() ? { unit: "lb" } : {}),
        },
      });
      if (!result.ok) {
        setSaveError(result.message);
        setSaving(false);
        return;
      }
      // Next keeps this page's state when you navigate away and come back (Activity): reset it.
      setSaving(false);
      router.push("/onboarding/days");
      return;
    }

    if (!changingFolder) {
      setSaving(false);
      router.push("/plan");
      // The same folder can have a new name in Hevy.
      router.refresh();
      return;
    }

    const folderResult = await apiRequest("/api/settings", {
      method: "PUT",
      body: { folder_id: selected.id, folder_title: selected.title },
    });
    if (!folderResult.ok) {
      setSaveError(folderResult.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    router.push("/plan");
    router.refresh();
  }

  return (
    <>
      {loading ? (
        <InsetGroup>
          <Row
            label={
              <span className="flex items-center gap-3">
                <Spinner />
                Loading folders…
              </span>
            }
          />
        </InsetGroup>
      ) : null}

      {loadError !== null && loadError.code === "hevy_disconnected" ? (
        <InsetGroup>
          <Row label={loadError.message} />
          <Row label="Sign in with Hevy again" href="/connect" chevron />
        </InsetGroup>
      ) : null}

      {loadError !== null && loadError.code !== "hevy_disconnected" ? (
        <InsetGroup>
          <Row label={loadError.message} />
          <Row label="Try again" onClick={retry} />
        </InsetGroup>
      ) : null}

      {folders !== null && folders.length === 0 ? (
        <InsetGroup>
          <Row label="No folders in Hevy. Create a folder with your routines in Hevy, then come back." />
          <Row label="Try again" onClick={retry} />
        </InsetGroup>
      ) : null}

      {folders !== null && folders.length > 0 ? (
        <InsetGroup
          header="Choose the Hevy folder with your current routines"
          footer={
            affected.length > 0
              ? `${affected.join(" and ")} will leave your plan, because ${affected.length > 1 ? "they are" : "it is"} not in this folder.`
              : undefined
          }
        >
          {folders.map((folder) => (
            <Row
              key={folder.id}
              label={folder.title}
              checked={folder.id === selectedId}
              onClick={() => setSelectedId(folder.id)}
            />
          ))}
        </InsetGroup>
      ) : null}

      {saveError !== null ? (
        <InsetGroup>
          <Row label={saveError} />
        </InsetGroup>
      ) : null}

      <BottomBar>
        <PrimaryButton onClick={onSave} disabled={!canSave}>
          {mode === "onboarding" ? "Continue" : "Done"}
        </PrimaryButton>
      </BottomBar>
    </>
  );
}
