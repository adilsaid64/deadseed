import { GameObjects, type Scene } from "phaser";
import { palette } from "../../palette.ts";

const HEIGHT_ABOVE = 30;

export interface Label {
  readonly name: string;
  /** Whether they are in your squad. */
  readonly isFriend: boolean;
}

/** Someone's name, floating above them. */
export class NameTag {
  readonly text: GameObjects.Text;
  #shown: Label | undefined;

  constructor(scene: Scene) {
    this.text = new GameObjects.Text(scene, 0, -HEIGHT_ABOVE, "", {
      fontFamily: "system-ui, sans-serif",
      fontSize: 13,
      fontStyle: "bold",
      stroke: palette.name.edge,
      strokeThickness: 3,
      // Stays sharp when the camera is close.
      resolution: 2,
    }).setOrigin(0.5, 1);
  }

  /** Friends have a mark as well as a colour, for anyone who can't tell the colours apart. */
  show(label: Label | undefined): void {
    // Drawing words is slow, so only when they change.
    if (label?.name === this.#shown?.name && label?.isFriend === this.#shown?.isFriend) return;
    this.#shown = label;
    if (!label) this.text.setText("");
    else if (label.isFriend) this.text.setText(`◆ ${label.name}`).setColor(palette.name.friend);
    else this.text.setText(label.name).setColor(palette.name.other);
  }
}
