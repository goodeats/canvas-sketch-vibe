const limit = 4 * 1024 * 1024;

export async function readJsonBody(request: Request): Promise<unknown> {
  const oversized = () => Response.json({ message: 'Request body too large.' }, { status: 413 });
  if (Number(request.headers.get('content-length')) > limit) throw oversized();
  const reader = request.body?.getReader();
  try {
    const decoder = new TextDecoder();
    let size = 0;
    let text = '';
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        // Cancelling the Express adapter stream destroys the socket before it can deliver the 413.
        throw oversized();
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof Response) throw error;
    throw Response.json({ message: 'Invalid JSON.' }, { status: 400 });
  } finally {
    reader?.releaseLock();
  }
}
