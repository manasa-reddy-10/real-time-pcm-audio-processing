
/**
 * Converts Float32 audio samples into signed 16-bit PCM samples.
 *
 * Input range:  -1.0 to +1.0
 * Output range: -32768 to +32767
 */
export function floatTo16BitPcm(
  float32Array: Float32Array
): Int16Array {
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

