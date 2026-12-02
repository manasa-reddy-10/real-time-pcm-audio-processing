
import { useEffect, useState } from 'react'

export interface PcmChunkMetadata {
  sampleCount: number
  byteLength: number
  minSample: number
  maxSample: number
}

interface UsePcmChunksResult {
  sampleRate: number | null
  contextSampleRate: number | null
  error: string | null
}

interface WorkletChunkMessage {
  type: 'chunk'
  samples: Int16Array
  sampleCount: number
  byteLength: number
  minSample: number
  maxSample: number
}

const TARGET_SAMPLE_RATE = 16000

export function usePcmChunks(
  stream: MediaStream | null,
  onChunk: (
    buffer: ArrayBuffer,
    metadata: PcmChunkMetadata
  ) => void
): UsePcmChunksResult {
  const [sampleRate, setSampleRate] = useState<number | null>(null)

  const [contextSampleRate, setContextSampleRate] =
    useState<number | null>(null)

  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!stream) {
      return
    }

    let cancelled = false

    let audioContext: AudioContext | null = null
    let source: MediaStreamAudioSourceNode | null = null
    let workletNode: AudioWorkletNode | null = null
    let gain: GainNode | null = null

    function releaseAudioGraph() {
      if (workletNode) {
        workletNode.port.onmessage = null
        workletNode.port.close()
        workletNode.disconnect()
        workletNode = null
      }

      source?.disconnect()
      source = null

      gain?.disconnect()
      gain = null

      if (audioContext && audioContext.state !== 'closed') {
        void audioContext.close()
      }
    }

    async function setupAudioWorklet() {
      try {
        // First, request the target sample rate.
        try {
          audioContext = new AudioContext({
            sampleRate: TARGET_SAMPLE_RATE,
          })
        } catch {
          // Fall back to the browser's default sample rate.
          audioContext = new AudioContext()
        }

        if (cancelled) {
          releaseAudioGraph()
          return
        }

        if (!stream) {
          return
        }

        // Actual browser AudioContext sample rate.
        setContextSampleRate(audioContext.sampleRate)

        // Final PCM output is always 16 kHz.
        setSampleRate(TARGET_SAMPLE_RATE)

        setError(null)

        await audioContext.audioWorklet.addModule(
          '/worklets/pcm-chunker.js'
        )

        if (cancelled || !audioContext || !stream) {
          return
        }

        source = audioContext.createMediaStreamSource(stream)

        workletNode = new AudioWorkletNode(
          audioContext,
          'pcm-chunker',
          {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [1],
          }
        )

        gain = audioContext.createGain()
        gain.gain.value = 0

        workletNode.port.onmessage = (
          event: MessageEvent<WorkletChunkMessage>
        ) => {
          if (cancelled || event.data.type !== 'chunk') {
            return
          }

          const pcmChunk = event.data.samples

          const pcmBytes = new Uint8Array(
            pcmChunk.byteLength
          )

          pcmBytes.set(
            new Uint8Array(
              pcmChunk.buffer,
              pcmChunk.byteOffset,
              pcmChunk.byteLength
            )
          )

          onChunk(pcmBytes.buffer, {
            sampleCount: event.data.sampleCount,
            byteLength: event.data.byteLength,
            minSample: event.data.minSample,
            maxSample: event.data.maxSample,
          })
        }

        source.connect(workletNode)
        workletNode.connect(gain)
        gain.connect(audioContext.destination)

        await audioContext.resume()
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'AudioWorklet initialization failed.'
          )
        }

        releaseAudioGraph()
      }
    }

    void setupAudioWorklet()

    return () => {
      cancelled = true
      releaseAudioGraph()
    }
  }, [stream, onChunk])

  return {
    sampleRate: stream ? sampleRate : null,
    contextSampleRate: stream ? contextSampleRate : null,
    error: stream ? error : null,
  }
}

