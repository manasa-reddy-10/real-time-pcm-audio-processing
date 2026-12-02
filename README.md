# LT-04 – Frontend PCM Audio Chunking

This repository contains the browser-side PCM processing required before WebSocket transmission. It consumes a microphone stream, uses an AudioWorklet, converts mixed input to mono, resamples to 16 kHz, converts samples to signed 16-bit PCM, and emits 4,000-sample/8,000-byte chunks.

## Structure

- src/hooks/usePcmChunks.ts – AudioContext/AudioWorklet lifecycle and chunk callback.
- public/worklets/pcm-chunker.js – real-time mono, resampling, buffering, and PCM conversion.
- src/utils/pcm.ts – conversion utility and unit tests.
- src/hooks/useAudioRecorder.ts – shared microphone-stream provider copied from LT-03.
- src/App.tsx – PCM diagnostics and recent-buffer download demo.

WebSocket transmission is intentionally outside LT-04.

## Run

    npm install
    npm run dev
    npm run test:run
    npm run build

Microphone access requires HTTPS or localhost. Browser AudioWorklet support is required.

