# @cymal/mp4-exporter

Offline, frame-exact `.mp4` export in the browser: you draw each frame into a canvas, it captures
the canvas as a `VideoFrame`, encodes with WebCodecs and muxes with `mp4-muxer`. No server, no
ffmpeg, and the GPU image is never read back to the CPU.

Depends only on `mp4-muxer`; the browser supplies WebCodecs. It knows nothing about Pixi or audio
engines: what a frame shows is up to the `renderFrame` callback.

```ts
import { exportMp4 } from '@cymal/mp4-exporter';

const { blob, videoCodec, audioCodec } = await exportMp4({
  canvas, width: 1920, height: 1080, fps: 30,
  durationSec: song.length,
  renderFrame: (i, t) => drawSongAt(t),          // called in order, once per frame
  audio: { left, right, sampleRate },            // optional; sliced to the same range
  from: 20, to: 50,                              // optional range, seconds
});
```

- Codecs are tried in order and the first one the browser can encode wins: video H.264, AV1,
  VP9 (`videoCodecs`); audio AAC, Opus (`audioCodecs`). Chrome on Linux has no AAC encoder, so
  audio there is Opus (plays in browsers and VLC, not QuickTime).
  WebKit's AAC encoder (Safari, and every browser on iOS) describes its stream with a whole ES
  descriptor where an AudioSpecificConfig is expected; `exportMp4` takes the one out of the other,
  or no player decodes the audio track.
- Frame `i` is song time `i / fps`; `frameRange(fps, duration, from, to)` gives the frames a range covers.
- Width and height must be even.

`encodeH264Stream({ ...same options, onData })` skips muxing: it hands a raw H.264 Annex B stream
to `onData` in order (awaiting it, so a slow upload applies backpressure), for a host to mux with
`ffmpeg -f h264 -r <fps> -i video.h264 -c:v copy`. Use it for long videos that should not sit in
browser memory, or to encode the audio elsewhere (AAC on Linux).

Used by Cymal's video export (`exportMp4`) and by this repository's audiovisual tools (`encodeH264Stream`,
muxed by a local ffmpeg).
