/**
 * An AAC encoder's `decoderConfig.description` should be the AudioSpecificConfig, the two bytes or so an
 * MP4's `esds` box wraps. WebKit's encoder (Safari, and every browser on iOS) gives the whole ES descriptor
 * of that box instead, and a muxer that wraps it again writes an audio track no player can decode.
 */

const ES_DESCRIPTOR = 0x03;
const DECODER_CONFIG = 0x04;
const DECODER_SPECIFIC_INFO = 0x05;

/** A descriptor's header at `at`: its tag, and where its body starts and ends. Null when the bytes run out. */
function descriptor(bytes: Uint8Array, at: number): { tag: number; start: number; end: number } | null {
  if (at >= bytes.length) return null;
  const tag = bytes[at]!;
  let size = 0;
  let i = at + 1;
  // the size: seven bits a byte, the top bit says another follows (at most four)
  for (let n = 0; n < 4; n++, i++) {
    if (i >= bytes.length) return null;
    size = (size << 7) | (bytes[i]! & 0x7f);
    if (!(bytes[i]! & 0x80)) {
      i++;
      break;
    }
  }
  return i + size <= bytes.length ? { tag, start: i, end: i + size } : null;
}

/**
 * The AudioSpecificConfig in `description`: the description itself, or what is in the ES descriptor when
 * it is one. An AudioSpecificConfig cannot be taken for a descriptor: its first byte's top five bits are
 * the object type, 2 for AAC-LC, so it starts 0x10 to 0x17.
 */
export function audioSpecificConfig(description: Uint8Array): Uint8Array {
  if (description[0] !== ES_DESCRIPTOR) return description;
  const es = descriptor(description, 0);
  if (!es || es.end - es.start < 3) return description;
  // ES_ID (2), then flags: each of the top three says an optional field follows
  const flags = description[es.start + 2]!;
  let at = es.start + 3;
  if (flags & 0x80) at += 2;
  if (flags & 0x40) at += 1 + (description[at] ?? 0);
  if (flags & 0x20) at += 2;
  const config = descriptor(description, at);
  if (!config || config.tag !== DECODER_CONFIG || config.end > es.end) return description;
  // object type, stream type, buffer size (3), max and average bitrate (4 each)
  const info = descriptor(description, config.start + 13);
  if (!info || info.tag !== DECODER_SPECIFIC_INFO || info.end > config.end) return description;
  return description.subarray(info.start, info.end);
}

/** What an AAC encoder says of a chunk, with its description made the AudioSpecificConfig a muxer expects. */
export function aacChunkMeta(meta: EncodedAudioChunkMetadata | undefined): EncodedAudioChunkMetadata | undefined {
  const description = meta?.decoderConfig?.description;
  if (!meta?.decoderConfig || !description) return meta;
  const bytes = ArrayBuffer.isView(description)
    ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength)
    : new Uint8Array(description);
  return { ...meta, decoderConfig: { ...meta.decoderConfig, description: audioSpecificConfig(bytes) } };
}
