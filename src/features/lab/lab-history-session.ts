/**
 * LabSession remounts when `sourceKey` changes after save (`/lab?rollId=`).
 * Call `preserveLabHistoryAcrossNavigation()` before that navigate so the
 * parent-held history stack is kept (PAT-303).
 */
let preserveAcrossNextSourceChange = false;

export function preserveLabHistoryAcrossNavigation() {
  preserveAcrossNextSourceChange = true;
}

export function consumePreserveLabHistory(): boolean {
  const value = preserveAcrossNextSourceChange;
  preserveAcrossNextSourceChange = false;
  return value;
}
