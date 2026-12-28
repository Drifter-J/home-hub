/** The wall is always drawn at this size, then rotated and scaled to fit the screen. */
export const WALL_WIDTH = 1080
export const WALL_HEIGHT = 1920

export type Rotation = 0 | 90 | 270

export function parseRotation(value: string | null): Rotation | null {
  return value === '0' || value === '90' || value === '270' ? (Number(value) as Rotation) : null
}

/** A landscape screen means the monitor is on its side, so the page has to turn itself. */
export function defaultRotation(width: number, height: number): Rotation {
  return width > height ? 90 : 0
}

export function nextRotation(current: Rotation): Rotation {
  return current === 90 ? 270 : current === 270 ? 0 : 90
}

export function fitScale(width: number, height: number, rotation: Rotation): number {
  const [w, h] = rotation === 0 ? [WALL_WIDTH, WALL_HEIGHT] : [WALL_HEIGHT, WALL_WIDTH]
  return Math.min(width / w, height / h)
}
