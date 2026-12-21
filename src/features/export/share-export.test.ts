import { describe, expect, it } from 'vitest';
import {
  type ExportSaveEnvironment,
  isMobileShareDevice,
  saveExportBlob,
  shareReadyExport
} from './share-export';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1';
const DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';

function namedError(name: string): Error {
  return Object.assign(new Error(name), { name });
}

function makeEnv(navigator: ExportSaveEnvironment['navigator']) {
  const anchors: { href: string; download: string; clicks: number }[] = [];
  const revoked: string[] = [];
  const shared: ShareData[] = [];
  const env: ExportSaveEnvironment = {
    navigator,
    createObjectURL: () => 'blob:export',
    revokeObjectURL: (url) => revoked.push(url),
    createAnchor: () => {
      const anchor = { href: '', download: '', clicks: 0 };
      anchors.push(anchor);
      return {
        set href(value: string) {
          anchor.href = value;
        },
        get href() {
          return anchor.href;
        },
        set download(value: string) {
          anchor.download = value;
        },
        get download() {
          return anchor.download;
        },
        click() {
          anchor.clicks += 1;
        }
      };
    }
  };
  return { env, anchors, revoked, shared };
}

describe('isMobileShareDevice', () => {
  it('detects iPhone browsers including Chrome for iOS', () => {
    expect(isMobileShareDevice({ userAgent: IPHONE_UA })).toBe(true);
  });

  it('detects iPadOS desktop-mode browsers via touch points', () => {
    expect(isMobileShareDevice({ userAgent: DESKTOP_UA, platform: 'MacIntel', maxTouchPoints: 5 })).toBe(
      true
    );
  });

  it('keeps desktop browsers on downloads even when they expose share()', () => {
    expect(isMobileShareDevice({ userAgent: DESKTOP_UA, platform: 'MacIntel', maxTouchPoints: 0 })).toBe(
      false
    );
  });
});

describe('saveExportBlob', () => {
  it('downloads directly on desktop without opening a share sheet', async () => {
    let shareCalled = false;
    const { env, anchors, revoked } = makeEnv({
      userAgent: DESKTOP_UA,
      platform: 'MacIntel',
      maxTouchPoints: 0,
      canShare: () => true,
      share: async () => {
        shareCalled = true;
      }
    });
    const blob = new Blob(['png'], { type: 'image/png' });

    const outcome = await saveExportBlob(blob, { filename: 'traingles-art.png', title: 'Art' }, env);

    expect(outcome).toEqual({ kind: 'downloaded', filename: 'traingles-art.png' });
    expect(shareCalled).toBe(false);
    expect(anchors).toEqual([{ href: 'blob:export', download: 'traingles-art.png', clicks: 1 }]);
    expect(revoked).toEqual(['blob:export']);
  });

  it('shares a File through navigator.share on mobile when canShare accepts it', async () => {
    const { env, anchors, shared } = makeEnv({
      userAgent: IPHONE_UA,
      canShare: (data) => data?.files?.length === 1,
      share: async (data) => {
        if (data) shared.push(data);
      }
    });
    const blob = new Blob(['png'], { type: 'image/png' });

    const outcome = await saveExportBlob(blob, { filename: 'traingles-art.png', title: 'Art' }, env);

    expect(outcome).toEqual({ kind: 'shared', filename: 'traingles-art.png' });
    expect(anchors).toEqual([]);
    expect(shared).toHaveLength(1);
    expect(shared[0]?.title).toBe('Art');
    const file = shared[0]?.files?.[0];
    expect(file).toBeInstanceOf(File);
    expect(file?.name).toBe('traingles-art.png');
    expect(file?.type).toBe('image/png');
  });

  it('falls back to download when mobile share cannot share files', async () => {
    let shareCalled = false;
    const { env, anchors } = makeEnv({
      userAgent: IPHONE_UA,
      canShare: () => false,
      share: async () => {
        shareCalled = true;
      }
    });

    const outcome = await saveExportBlob(
      new Blob(['jpg'], { type: 'image/jpeg' }),
      { filename: 'art.jpg', title: 'Art' },
      env
    );

    expect(outcome).toEqual({ kind: 'downloaded', filename: 'art.jpg' });
    expect(shareCalled).toBe(false);
    expect(anchors[0]?.download).toBe('art.jpg');
  });

  it('returns cancelled silently when the share sheet is dismissed', async () => {
    const { env, anchors } = makeEnv({
      userAgent: IPHONE_UA,
      canShare: () => true,
      share: async () => {
        throw namedError('AbortError');
      }
    });

    const outcome = await saveExportBlob(
      new Blob(['png'], { type: 'image/png' }),
      { filename: 'art.png', title: 'Art' },
      env
    );

    expect(outcome).toEqual({ kind: 'cancelled', filename: 'art.png' });
    expect(anchors).toEqual([]);
  });

  it('returns a ready File on NotAllowedError so the UI can offer a fresh tap', async () => {
    const { env, anchors, shared } = makeEnv({
      userAgent: IPHONE_UA,
      canShare: () => true,
      share: async (data) => {
        shared.push(data ?? {});
        throw namedError('NotAllowedError');
      }
    });

    const outcome = await saveExportBlob(
      new Blob(['png'], { type: 'image/png' }),
      { filename: 'art.png', title: 'Art' },
      env
    );

    expect(outcome.kind).toBe('ready');
    if (outcome.kind !== 'ready') throw new Error('expected ready outcome');
    expect(outcome.filename).toBe('art.png');
    expect(outcome.title).toBe('Art');
    expect(outcome.file.name).toBe('art.png');
    expect(outcome.file.type).toBe('image/png');
    expect(anchors).toEqual([]);
    expect(shared).toHaveLength(1);

    // The following tap shares the already-fetched File, still inside the click gesture.
    const retryShared: ShareData[] = [];
    const retry = makeEnv({
      userAgent: IPHONE_UA,
      canShare: () => true,
      share: async (data) => {
        retryShared.push(data ?? {});
      }
    });
    const retryOutcome = await shareReadyExport(outcome.file, outcome.title, retry.env);
    expect(retryOutcome).toBe('shared');
    expect(retryShared[0]?.files?.[0]).toBe(outcome.file);
  });
});

describe('shareReadyExport', () => {
  it('maps AbortError to cancelled and NotAllowedError to blocked', async () => {
    const file = new File(['png'], 'art.png', { type: 'image/png' });
    const cancelled = makeEnv({
      userAgent: IPHONE_UA,
      canShare: () => true,
      share: async () => {
        throw namedError('AbortError');
      }
    });
    const blocked = makeEnv({
      userAgent: IPHONE_UA,
      canShare: () => true,
      share: async () => {
        throw namedError('NotAllowedError');
      }
    });

    await expect(shareReadyExport(file, 'Art', cancelled.env)).resolves.toBe('cancelled');
    await expect(shareReadyExport(file, 'Art', blocked.env)).resolves.toBe('blocked');
  });
});
