
const CHUNK_SIZE = 4000
const TARGET_SAMPLE_RATE = 16000

class PcmChunkerProcessor extends AudioWorkletProcessor {
  constructor() {
    super()

    // AudioWorklet's actual input sample rate.
    this.sourceSampleRate = sampleRate

    // Number of source samples between consecutive output samples.
    this.sourceStep = this.sourceSampleRate / TARGET_SAMPLE_RATE

    // Continuous source timeline and next output position.
    this.sourceSampleIndex = 0
    this.nextOutputPosition = 0
    this.previousInputSample = 0

    // Buffer for exactly 4000 resampled Float32 samples.
    this.buffer = new Float32Array(CHUNK_SIZE)
    this.bufferIndex = 0
  }

  floatTo16BitPcm(float32Array) {
    const pcm16 = new Int16Array(float32Array.length)

    for (let i = 0; i < float32Array.length; i++) {
      const sample = Math.max(-1, Math.min(1, float32Array[i]))

      if (sample < 0) {
        pcm16[i] = sample * 32768
      } else {
        pcm16[i] = sample * 32767
      }
    }

    return pcm16
  }

  addOutputSample(sample) {
    this.buffer[this.bufferIndex] = sample
    this.bufferIndex++

    if (this.bufferIndex === CHUNK_SIZE) {
      const pcmChunk = this.floatTo16BitPcm(this.buffer)

      let minSample = 32767
      let maxSample = -32768

      for (let i = 0; i < pcmChunk.length; i++) {
        minSample = Math.min(minSample, pcmChunk[i])
        maxSample = Math.max(maxSample, pcmChunk[i])
      }

      this.port.postMessage({
        type: 'chunk',
        samples: pcmChunk,
        sampleCount: pcmChunk.length,
        byteLength: pcmChunk.byteLength,
        minSample,
        maxSample,
      })

      this.bufferIndex = 0
    }
  }

  process(inputs, outputs) {
    const input = inputs[0]
    const output = outputs[0]

    // Keep the output silent. We only need the input for processing.
    if (output) {
      for (const channel of output) {
        channel.fill(0)
      }
    }

    if (!input || input.length === 0 || !input[0]) {
      return true
    }

    const frameCount = input[0].length
    const channelCount = input.length

    for (let frame = 0; frame < frameCount; frame++) {
      // Convert the input to mono by averaging its channels.
      let monoSample = 0

      for (let channel = 0; channel < channelCount; channel++) {
        monoSample += input[channel][frame] ?? 0
      }

      monoSample /= channelCount

      const currentPosition = this.sourceSampleIndex

      if (currentPosition === 0) {
        this.addOutputSample(monoSample)
        this.nextOutputPosition += this.sourceStep
      } else {
        // Interpolate between the previous and current source samples.
        while (this.nextOutputPosition <= currentPosition) {
          const fraction =
            this.nextOutputPosition - (currentPosition - 1)

          const interpolatedSample =
            this.previousInputSample +
            (monoSample - this.previousInputSample) * fraction

          this.addOutputSample(interpolatedSample)
          this.nextOutputPosition += this.sourceStep
        }
      }

      this.previousInputSample = monoSample
      this.sourceSampleIndex++
    }

    return true
  }
}

registerProcessor('pcm-chunker', PcmChunkerProcessor)

