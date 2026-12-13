/** Keep the illustrated corners at the plot edges and stretch only the plain paper between them. */
export function drawChartBackdrop(context: CanvasRenderingContext2D, image: HTMLImageElement, width: number, height: number, top: number) {
  const sourceWidth = image.naturalWidth
  const sourceHeight = image.naturalHeight
  if (width <= 0 || height <= 0 || !sourceWidth || !sourceHeight) return

  const paperX = Math.floor(sourceWidth / 2)
  const paperY = Math.floor(sourceHeight / 2)
  const scale = Math.min(width / sourceWidth, height / sourceHeight)
  if (width / sourceWidth <= height / sourceHeight) {
    // The horizontal seam sits below the hanging ornaments and above the lower artwork.
    const split = Math.round(sourceHeight * .4)
    const upperHeight = split * scale
    const lowerHeight = (sourceHeight - split) * scale
    const lowerTop = top + height - lowerHeight
    context.drawImage(image, 0, 0, sourceWidth, split, 0, top, width, upperHeight)
    context.drawImage(image, paperX, paperY, 1, 1, 0, top + upperHeight, width, Math.max(0, height - upperHeight - lowerHeight))
    context.drawImage(image, 0, split, sourceWidth, sourceHeight - split, 0, lowerTop, width, lowerHeight)
  } else {
    const leftWidth = paperX * scale
    const rightWidth = (sourceWidth - paperX) * scale
    context.drawImage(image, 0, 0, paperX, sourceHeight, 0, top, leftWidth, height)
    context.drawImage(image, paperX, paperY, 1, 1, leftWidth, top, Math.max(0, width - leftWidth - rightWidth), height)
    context.drawImage(image, paperX, 0, sourceWidth - paperX, sourceHeight, width - rightWidth, top, rightWidth, height)
  }
}
