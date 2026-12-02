
import { useEffect, useRef, useState } from 'react'

type RecordingStatus =
  | 'idle'
  | 'requesting-permission'
  | 'recording'
  | 'stopped'
  | 'error'

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    switch (error.name) {
      case 'NotAllowedError':
        return 'Microphone permission was denied. Please allow microphone access in your browser settings.'

      case 'NotFoundError':
        return 'No microphone was found. Please connect a microphone and try again.'

      case 'NotReadableError':
        return 'The microphone is currently being used by another application.'

      case 'SecurityError':
        return 'Microphone access is blocked by browser security settings.'

      case 'OverconstrainedError':
        return 'The requested microphone settings are not supported.'
    }

    return error.message
  }

  return 'Unable to start recording. Please try again.'
}

function useAudioRecorder() {
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const startTimeRef = useRef<number>(0)
  const mountedRef = useRef(true)

  const [status, setStatus] = useState<RecordingStatus>('idle')
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    mountedRef.current = true

    return () => {
      mountedRef.current = false

      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current)
      }

      const recorder = recorderRef.current

      if (recorder && recorder.state !== 'inactive') {
        recorder.stop()
      }

      streamRef.current?.getTracks().forEach((track) => {
        track.stop()
      })

      streamRef.current = null
    }
  }, [])

  async function start() {
    try {
      setStatus('requesting-permission')
      setError(null)
      setElapsedSeconds(0)
      chunksRef.current = []

      if (!window.isSecureContext) {
        throw new Error(
          'Microphone access requires HTTPS or localhost.'
        )
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Your browser does not support microphone recording.'
        )
      }

      const mediaStream =
        await navigator.mediaDevices.getUserMedia({
          audio: true
        })

      if (!mountedRef.current) {
        mediaStream.getTracks().forEach((track) => track.stop())
        return
      }

      streamRef.current = mediaStream
      setStream(mediaStream)

      const recorder = new MediaRecorder(mediaStream)
      recorderRef.current = recorder

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      recorder.start()

      startTimeRef.current = Date.now()
      setStatus('recording')

      timerRef.current = window.setInterval(() => {
        const seconds = Math.floor(
          (Date.now() - startTimeRef.current) / 1000
        )

        setElapsedSeconds(seconds)
      }, 1000)

    } catch (err) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current)
        timerRef.current = null
      }

      streamRef.current?.getTracks().forEach((track) => {
        track.stop()
      })

      streamRef.current = null
      setStream(null)

      if (mountedRef.current) {
        setStatus('error')
        setError(getErrorMessage(err))
      }
    }
  }

  function stop(): Promise<Blob | null> {
    const recorder = recorderRef.current

    if (!recorder || recorder.state !== 'recording') {
      return Promise.resolve(null)
    }

    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }

    const seconds = Math.floor(
      (Date.now() - startTimeRef.current) / 1000
    )

    setElapsedSeconds(seconds)

    return new Promise((resolve) => {
      recorder.addEventListener(
        'stop',
        () => {
          const audioBlob = new Blob(chunksRef.current, {
            type: recorder.mimeType
          })

          streamRef.current?.getTracks().forEach((track) => {
            track.stop()
          })

          streamRef.current = null

          if (mountedRef.current) {
            setStream(null)
            setStatus('stopped')
          }

          resolve(audioBlob)
        },
        { once: true }
      )

      recorder.stop()
    })
  }

  return {
    status,
    start,
    stop,
    stream,
    elapsedSeconds,
    error
  }
}

export default useAudioRecorder

