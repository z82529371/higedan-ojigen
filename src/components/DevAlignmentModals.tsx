import type { DevAlignmentWorkspace } from "../lyrics/useDevAlignmentWorkspace";
import { LyricLineModal } from "./LyricLineModal";
import { OuenEditorPanel } from "./OuenEditorPanel";

interface DevAlignmentModalsProps {
  workspace: DevAlignmentWorkspace;
  gestures: string[];
  currentTime: number;
}

export function DevAlignmentModals({
  workspace,
  gestures,
  currentTime,
}: DevAlignmentModalsProps) {
  return (
    <>
      <OuenEditorPanel
        open={workspace.ouenEditorOpen}
        ouenPoints={workspace.ouenPoints}
        gestures={gestures}
        currentTime={currentTime}
        draftRange={workspace.draftOuenRange}
        onClose={workspace.closeOuenEditor}
        onAddOuen={workspace.addOuen}
        onRemoveOuen={workspace.removeOuen}
        onUpdateOuen={workspace.updateOuen}
        onUpdateOuenTime={workspace.updateOuenTime}
        onUpdateLyricText={workspace.updateLyricText}
        onSeek={workspace.seekAndCloseOuenEditor}
      />
      <LyricLineModal
        modal={workspace.lyricModal}
        currentTime={currentTime}
        onClose={workspace.closeLyricModal}
        onConfirmEdit={workspace.confirmEdit}
        onConfirmSplit={workspace.splitLine}
        onConfirmMerge={workspace.mergeLines}
        onConfirmInsert={workspace.insertLine}
        onConfirmDelete={workspace.deleteLine}
      />
    </>
  );
}
