import { describe, expect, it } from 'vitest';
import { aacChunkMeta, audioSpecificConfig } from '../src/aacDescription';

const bytes = (hex: string) => Uint8Array.from(hex.match(/../g)!.map((pair) => parseInt(pair, 16)));

describe('audioSpecificConfig', () => {
  it("takes the AudioSpecificConfig out of the ES descriptor WebKit's AAC encoder gives (an iPhone, iOS 27)", () => {
    const fromWebKit = bytes('038080802200000004808080144014001800000000000000000005808080021210068080800102');
    expect([...audioSpecificConfig(fromWebKit)]).toEqual([0x12, 0x10]);
  });

  it('leaves an AudioSpecificConfig as it is (Chrome)', () => {
    expect([...audioSpecificConfig(bytes('1210'))]).toEqual([0x12, 0x10]);
    // 48 kHz stereo AAC-LC starts 0x11: not a descriptor's tag either
    expect([...audioSpecificConfig(bytes('1190'))]).toEqual([0x11, 0x90]);
  });

  it('reads a descriptor whose lengths are one byte, and one with optional fields before the decoder config', () => {
    expect([...audioSpecificConfig(bytes('0319000000' + '041140150000000000000000000000' + '05021210' + '060102'))]).toEqual([0x12, 0x10]);
    // flags 0x80: a two-byte dependsOn_ES_ID follows
    expect([...audioSpecificConfig(bytes('031b000080' + 'abcd' + '041140150000000000000000000000' + '05021210' + '060102'))]).toEqual([0x12, 0x10]);
  });

  it('leaves what it cannot read as it is', () => {
    const cut = bytes('0380808022000000048080');
    expect(audioSpecificConfig(cut)).toBe(cut);
  });
});

describe('aacChunkMeta', () => {
  const config = { codec: 'mp4a.40.2', sampleRate: 44100, numberOfChannels: 2 };

  it("gives the muxer the AudioSpecificConfig, whatever buffer the encoder's description is in", () => {
    const fromWebKit = bytes('038080802200000004808080144014001800000000000000000005808080021210068080800102');
    for (const description of [fromWebKit, fromWebKit.buffer, new DataView(fromWebKit.buffer)]) {
      const meta = aacChunkMeta({ decoderConfig: { ...config, description } });
      expect(meta!.decoderConfig).toMatchObject(config);
      expect([...(meta!.decoderConfig!.description as Uint8Array)]).toEqual([0x12, 0x10]);
    }
  });

  it('leaves a chunk with no description as it is', () => {
    const plain = { decoderConfig: config };
    expect(aacChunkMeta(plain)).toBe(plain);
    expect(aacChunkMeta(undefined)).toBeUndefined();
    expect(aacChunkMeta({})).toEqual({});
  });
});
