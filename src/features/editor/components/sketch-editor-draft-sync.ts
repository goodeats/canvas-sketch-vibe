/**
 * After the editor pushes an edit to the parent, the parent can re-render with the
 * previous draft (isSaving / actionData) before onDraftChange lands. Treat that as a
 * stale echo so form.reset() does not clobber the in-progress value.
 */
export function isStaleDraftEcho(incomingSerialized: string, pendingFromSerialized: string | null): boolean {
  return pendingFromSerialized !== null && incomingSerialized === pendingFromSerialized;
}
