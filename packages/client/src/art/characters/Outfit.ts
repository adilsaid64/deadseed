type Draw = (pen: CanvasRenderingContext2D) => void;

/** Everything needed to draw one person or zombie. Each piece faces right, around its own middle. */
export interface Outfit {
  /** Pictures are reused by everyone with the same key. */
  readonly key: string;
  /** Whether others wear it too, so its pictures must be kept when one of them goes. */
  readonly isShared: boolean;
  /** How much bigger to show it than it is drawn. */
  readonly size: number;
  /** The whole upper body, as it looks on foot. */
  readonly drawBody: Draw;
  /** The pieces of the same body, for when they move separately. The arm starts at the shoulder. */
  readonly drawTorso: Draw;
  readonly drawArm: Draw;
  readonly drawHead: Draw;
}
