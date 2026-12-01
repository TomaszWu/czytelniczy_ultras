/**
 * Czas trwania i wymiary obrazu odczytane z nagłówka pliku MP4 (bez ffprobe i bez wczytywania całego pliku).
 * Czas pochodzi z `moov/mvhd`, wymiary z `tkhd` pierwszej ścieżki z obrazem (wymiary wyświetlania).
 */
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';

export interface Mp4Info {
  /** Sekundy. */
  duration: number;
  width: number;
  height: number;
}

interface Box {
  type: string;
  start: number;
  end: number;
}

export function readMp4Info(file: string): Mp4Info | undefined {
  let fd: number;
  try {
    fd = openSync(file, 'r');
  } catch {
    return undefined;
  }
  try {
    const read = (pos: number, length: number) => {
      const buffer = Buffer.alloc(length);
      readSync(fd, buffer, 0, length, pos);
      return buffer;
    };
    const boxes = (start: number, end: number): Box[] => {
      const found: Box[] = [];
      for (let pos = start; pos + 8 <= end; ) {
        const head = read(pos, 16);
        let size = head.readUInt32BE(0);
        let header = 8;
        if (size === 1) {
          size = Number(head.readBigUInt64BE(8));
          header = 16;
        } else if (size === 0) {
          size = end - pos;
        }
        if (size < header) break;
        found.push({ type: head.toString('latin1', 4, 8), start: pos + header, end: Math.min(pos + size, end) });
        pos += size;
      }
      return found;
    };

    const moov = boxes(0, fstatSync(fd).size).find((b) => b.type === 'moov');
    if (!moov) return undefined;
    let duration = 0;
    let width = 0;
    let height = 0;
    for (const box of boxes(moov.start, moov.end)) {
      if (box.type === 'mvhd') {
        const b = read(box.start, 32);
        const v1 = b[0] === 1;
        const timescale = b.readUInt32BE(v1 ? 20 : 12);
        const units = v1 ? Number(b.readBigUInt64BE(24)) : b.readUInt32BE(16);
        duration = timescale ? units / timescale : 0;
      } else if (box.type === 'trak' && !width) {
        const tkhd = boxes(box.start, box.end).find((b) => b.type === 'tkhd');
        if (!tkhd || tkhd.end - tkhd.start < 84) continue;
        // Szerokość i wysokość (16.16) to ostatnie 8 bajtów tkhd; ścieżka dźwięku ma tu zera.
        const b = read(tkhd.end - 8, 8);
        const w = b.readUInt32BE(0) / 65536;
        const h = b.readUInt32BE(4) / 65536;
        if (w && h) [width, height] = [w, h];
      }
    }
    return duration > 0 && width > 0 && height > 0 ? { duration, width, height } : undefined;
  } finally {
    closeSync(fd);
  }
}

/** 216.48 → „3:36” (jak w odtwarzaczu: pełne sekundy). */
export function formatDuration(seconds: number) {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** 216.48 → „PT3M36S” (atrybut datetime). */
export function isoDuration(seconds: number) {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s % 60}S`;
}
