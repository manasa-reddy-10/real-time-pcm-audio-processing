
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'

import useAudioRecorder from './hooks/useAudioRecorder'
import {
  usePcmChunks,
  type PcmChunkMetadata,
} from './hooks/usePcmChunks'

import './App.css'

const CHUNK_SIZE = 4000
const CHUNK_BYTES = 8000
const MAX_CHUNKS = 20

function App() {
  const {
    status,
    start,
    stop,
    stream,
    elapsedSeconds,
    error,
  } = useAudioRecorder()

  const [audioUrl, setAudioUrl] = useState<string | null>(null)

  const [chunkCount, setChunkCount] = useState(0)
  const [lastChunkSamples, setLastChunkSamples] = useState(0)
  const [lastChunkBytes, setLastChunkBytes] = useState(0)

  const [minSample, setMinSample] = useState<number | null>(null)
  const [maxSample, setMaxSample] = useState<number | null>(null)

  const [processingError, setProcessingError] =
    useState<string | null>(null)

  const [savedChunkCount, setSavedChunkCount] = useState(0)

  const recentPcmChunksRef = useRef<Int16Array[]>([])

  // Handle each PCM chunk received from the AudioWorklet.
  // useCallback keeps the function identity stable.
  const handlePcmChunk = useCallback(
    (
      buffer: ArrayBuffer,
      metadata: PcmChunkMetadata
    ) => {
      const pcmChunk = new Int16Array(buffer)

      // Save a copy of the PCM chunk.
      recentPcmChunksRef.current.push(
        new Int16Array(pcmChunk)
      )

      // Keep only the latest 20 chunks (5 seconds).
      if (recentPcmChunksRef.current.length > MAX_CHUNKS) {
        recentPcmChunksRef.current.shift()
      }

      setSavedChunkCount(recentPcmChunksRef.current.length)

      console.log('PCM Chunk received:', {
        samples: metadata.sampleCount,
        bytes: metadata.byteLength,
        dataType: pcmChunk.constructor.name,
        minSample: metadata.minSample,
        maxSample: metadata.maxSample,
      })

      setChunkCount((count) => count + 1)
      setLastChunkSamples(metadata.sampleCount)
      setLastChunkBytes(metadata.byteLength)
      setMinSample(metadata.minSample)
      setMaxSample(metadata.maxSample)
    },
    []
  )

  // The hook manages AudioContext, AudioWorklet,
  // resampling, PCM conversion and cleanup.
  const {
    sampleRate,
    contextSampleRate,
    error: pcmError,
  } = usePcmChunks(stream, handlePcmChunk)

  async function handleStart() {
    setChunkCount(0)
    setLastChunkSamples(0)
    setLastChunkBytes(0)

    setMinSample(null)
    setMaxSample(null)

    setProcessingError(null)
    setSavedChunkCount(0)

    recentPcmChunksRef.current = []

    try {
      await start()
    } catch (err) {
      setProcessingError(
        err instanceof Error
          ? err.message
          : 'Unable to start recording.'
      )
    }
  }

  async function handleStop() {
    try {
      const audioBlob = await stop()

      if (audioBlob) {
        const url = URL.createObjectURL(audioBlob)

        setAudioUrl(url)

        console.log('Recording completed!')
        console.log('Audio Blob:', audioBlob)
        console.log('Audio size:', audioBlob.size, 'bytes')
      }
    } catch (err) {
      setProcessingError(
        err instanceof Error
          ? err.message
          : 'Unable to stop recording.'
      )
    }
  }

  function handleDownloadPcm() {
    const chunks = recentPcmChunksRef.current

    if (chunks.length === 0) {
      setProcessingError(
        'No PCM chunks are available to download.'
      )
      return
    }

    const totalBytes = chunks.reduce(
      (total, chunk) => total + chunk.byteLength,
      0
    )

    const combinedBuffer = new ArrayBuffer(totalBytes)
    const combinedBytes = new Uint8Array(combinedBuffer)

    let offset = 0

    for (const chunk of chunks) {
      const chunkBytes = new Uint8Array(
        chunk.buffer,
        chunk.byteOffset,
        chunk.byteLength
      )

      combinedBytes.set(chunkBytes, offset)
      offset += chunkBytes.byteLength
    }

    const pcmBlob = new Blob([combinedBuffer], {
      type: 'application/octet-stream',
    })

    const downloadUrl = URL.createObjectURL(pcmBlob)
    const link = document.createElement('a')

    link.href = downloadUrl
    link.download = 'last-5-seconds.pcm'

    document.body.appendChild(link)
    link.click()
    link.remove()

    URL.revokeObjectURL(downloadUrl)

    console.log('PCM download prepared:', {
      chunks: chunks.length,
      durationSeconds: chunks.length * 0.25,
      totalBytes,
    })
  }

  // Release the playback URL when it is replaced
  // or when the component is unmounted.
  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl)
      }
    }
  }, [audioUrl])

  const minutes = Math.floor(elapsedSeconds / 60)
  const seconds = elapsedSeconds % 60

  const formattedTime =
    `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`

  return (
    <div>
      <h1>Audio Recorder</h1>

      <p>Record your voice and play it back.</p>

      <h2>{formattedTime}</h2>

      <p>Status: {status}</p>

      <h3>Audio Sample Rates</h3>

      <p>
        PCM Output Sample Rate:{' '}
        {sampleRate !== null
          ? `${sampleRate} Hz`
          : 'Not started'}
      </p>

      <p>
        Browser AudioContext Sample Rate:{' '}
        {contextSampleRate !== null
          ? `${contextSampleRate} Hz`
          : 'Not started'}
      </p>

      <h3>Audio Chunk Processing</h3>

      <p>Chunk Count: {chunkCount}</p>
      <p>Last Chunk Samples: {lastChunkSamples}</p>
      <p>Last Chunk Bytes: {lastChunkBytes}</p>
      <p>Expected Chunk Samples: {CHUNK_SIZE}</p>
      <p>Expected Chunk Duration: 0.25 seconds</p>
      <p>Expected Chunk Bytes: {CHUNK_BYTES}</p>

      <h3>PCM Sample Diagnostics</h3>

      <p>Minimum Sample: {minSample ?? 'Not available'}</p>
      <p>Maximum Sample: {maxSample ?? 'Not available'}</p>
      <p>Valid PCM Range: -32768 to 32767</p>

      <h3>Recent PCM Buffer</h3>

      <p>
        Saved Chunks: {savedChunkCount} / {MAX_CHUNKS}
      </p>

      <p>
        Saved Duration: {(savedChunkCount * 0.25).toFixed(2)} seconds
      </p>

      <p>Saved Bytes: {savedChunkCount * CHUNK_BYTES}</p>

      <button
        type="button"
        onClick={handleStart}
        disabled={
          status === 'recording' ||
          status === 'requesting-permission'
        }
      >
        Record
      </button>

      <button
        type="button"
        onClick={handleStop}
        disabled={status !== 'recording'}
      >
        Stop
      </button>

      <button
        type="button"
        onClick={handleDownloadPcm}
        disabled={savedChunkCount === 0}
      >
        Download Last 5 Seconds PCM
      </button>

      {processingError && <p>{processingError}</p>}

      {error && <p>{error}</p>}

      {pcmError && <p>{pcmError}</p>}

      {audioUrl && (
        <div>
          <h3>Your Recording</h3>
          <audio controls src={audioUrl} />
        </div>
      )}
    </div>
  )
}

export default App

