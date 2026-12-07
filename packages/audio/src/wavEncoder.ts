/**
 * 16-bit PCM WAV encoding. Kept apart from offlineExport.ts, which imports Superdough, so the Web Worker
 * (patternWorker.ts) can encode without loading anything that touches Web Audio.
 */

/** Encodes raw channel Float32Arrays into a standard 16-bit PCM RIFF/WAVE ArrayBuffer. */
export function encodeChannelsToWav(channels: Float32Array[], sampleRate: number): ArrayBuffer {
  const numChannels = Math.min(2, Math.max(1, channels.length));
  const numFrames = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;

  // Gentle ceiling normalization only if the mix peaks above 0.98
  let peak = 0;
  for (let ch = 0; ch < numChannels; ch++) {
    const data = channels[ch];
    for (let i = 0; i < numFrames; i++) {
      const a = Math.abs(data[i]);
      if (a > peak) peak = a;
    }
  }
  const normGain = peak > 0.98 ? 0.98 / peak : 1;

  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] * normGain));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return out;
}

/** Encodes a mono or stereo AudioBuffer into a standard 16-bit PCM RIFF/WAVE ArrayBuffer. */
export function encodeAudioBufferToWav(buffer: AudioBuffer): ArrayBuffer {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }
  return encodeChannelsToWav(channels, buffer.sampleRate);
}
