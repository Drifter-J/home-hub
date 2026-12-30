/** How long a download may take to start before its copy in memory is let go. */
const KEEP_MS = 10_000

/**
 * Opens the phone's share sheet with a file, to save or send, or downloads it where files can't be shared.
 * Call it straight from a tap, or the phone refuses. Closing the sheet is not a failure; anything else throws.
 */
export async function shareFile(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) throw error
    }
    return
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(URL.revokeObjectURL, KEEP_MS, link.href)
}
