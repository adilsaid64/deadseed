import { GameObjects, type Scene } from "phaser";
import { palette } from "../../palette.ts";

const HEIGHT_ABOVE = 30;

/** Someone's name, floating above them. */
export class NameTag {
  readonly text: GameObjects.Text;

  constructor(scene: Scene) {
    this.text = new GameObjects.Text(scene, 0, -HEIGHT_ABOVE, "", {
      fontFamily: "system-ui, sans-serif",
      fontSize: 13,
      fontStyle: "bold",
      color: palette.name.letters,
      stroke: palette.name.edge,
      strokeThickness: 3,
      // Stays sharp when the camera is close.
      resolution: 2,
    }).setOrigin(0.5, 1);
  }

  show(name: string): void {
    // Does nothing if it is already showing that.
    this.text.setText(name);
  }
}
