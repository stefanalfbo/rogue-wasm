import * as ROT from "rot-js";
import init, { Engine, PlayerCore } from "rogue-wasm";

type Stats = {
  hitpoints: number;
  max_hitpoints: number;
  moves: number;
};
function stats_updated(stats: Stats): void {
  const hitPoints = document.getElementById("hitPoints");
  const maxHitPoints = document.getElementById("maxHitPoints");
  const moves = document.getElementById("moves");

  if (!hitPoints || !maxHitPoints || !moves) {
    return;
  }

  hitPoints.textContent = String(stats.hitpoints);
  maxHitPoints.textContent = String(stats.max_hitpoints);
  moves.textContent = String(stats.moves);
}

type WindowWithStats = Window & {
  stats_updated?: (stats: Stats) => void;
};

(window as WindowWithStats).stats_updated = stats_updated;

type FreeCell = string;

type BeingConstructor<T extends Actor> = new (x: number, y: number, game: Game) => T;

interface Actor {
  act(): void;
}

class Game {
  private display: ROT.Display | null = null;
  private engine: Engine | null = null;
  private player: Player | null = null;
  private enemy: Checko | null = null;
  private rotEngine: ROT.Engine | null = null;

  init(): void {
    const display = new ROT.Display({ width: 125, height: 40 });
    this.display = display;

    const rogueCanvas = document.getElementById("rogueCanvas");
    const displayContainer = display.getContainer();

    if (!rogueCanvas) {
      throw new Error('Element with id "rogueCanvas" was not found.');
    }

    if (!displayContainer) {
      throw new Error("ROT display container was not created.");
    }

    rogueCanvas.appendChild(displayContainer);

    this.engine = new Engine(display) as Engine;
    this.generateMap();

    if (!this.player || !this.enemy) {
      throw new Error("Failed to initialize actors.");
    }

    const scheduler = new ROT.Scheduler.Simple();
    scheduler.add(this.player, true);
    scheduler.add(this.enemy, true);

    this.rotEngine = new ROT.Engine(scheduler);
    this.rotEngine.start();
  }

  getEngine(): Engine {
    if (!this.engine) {
      throw new Error("Engine has not been initialized.");
    }
    return this.engine;
  }

  getDisplay(): ROT.Display {
    if (!this.display) {
      throw new Error("Display has not been initialized.");
    }
    return this.display;
  }

  getRotEngine(): ROT.Engine {
    if (!this.rotEngine) {
      throw new Error("ROT engine has not been initialized.");
    }
    return this.rotEngine;
  }

  getPlayer(): Player {
    if (!this.player) {
      throw new Error("Player has not been initialized.");
    }
    return this.player;
  }

  private takeFreeCell(freeCells: FreeCell[]): { x: number; y: number } {
    const index = Math.floor(ROT.RNG.getUniform() * freeCells.length);
    const key = freeCells.splice(index, 1)[0];
    const parts = key.split(",");
    const x = parseInt(parts[0], 10);
    const y = parseInt(parts[1], 10);
    return { x, y };
  }

  private generateMap(): void {
    const engine = this.getEngine();
    const digger = new ROT.Map.Digger(125, 40);
    const freeCells: FreeCell[] = [];

    const digCallback = (x: number, y: number, value: number) => {
      if (!value) {
        freeCells.push(`${x},${y}`);
      }
      engine.on_dig(x, y, value);
    };

    digger.create(digCallback);

    this.generateBoxes(freeCells);
    engine.draw_map();

    this.player = this.createBeing(Player, freeCells);
    this.enemy = this.createBeing(Checko, freeCells);
  }

  private generateBoxes(freeCells: FreeCell[]): void {
    const engine = this.getEngine();

    for (let i = 0; i < 10; i += 1) {
      const { x, y } = this.takeFreeCell(freeCells);
      engine.place_box(x, y);
      if (i === 9) {
        engine.mark_wasmprize(x, y);
      }
    }
  }

  private createBeing<T extends Actor>(ctor: BeingConstructor<T>, freeCells: FreeCell[]): T {
    const { x, y } = this.takeFreeCell(freeCells);
    return new ctor(x, y, this);
  }
}

class Checko implements Actor {
  private core: PlayerCore;
  private game: Game;

  constructor(x: number, y: number, game: Game) {
    this.game = game;
    this.core = new PlayerCore(x, y, "B", "red", game.getDisplay());
    this.core.draw();
  }

  act(): void {
    const player = this.game.getPlayer();
    const engine = this.game.getEngine();
    const rotEngine = this.game.getRotEngine();

    const targetX = player.getX();
    const targetY = player.getY();

    const passableCallback = (x: number, y: number) => engine.free_cell(x, y);
    const astar = new ROT.Path.AStar(targetX, targetY, passableCallback, { topology: 4 });

    const path: Array<[number, number]> = [];
    const pathCallback = (x: number, y: number) => {
      path.push([x, y]);
    };

    astar.compute(this.core.x(), this.core.y(), pathCallback);

    path.shift();
    if (path.length <= 1) {
      rotEngine.lock();
      alert("Game over - you were captured by the Borrow Checker!!");
    } else {
      const [x, y] = path[0];
      engine.move_player(this.core, x, y);
    }
  }
}

class Player implements Actor, EventListenerObject {
  private core: PlayerCore;
  private game: Game;

  constructor(x: number, y: number, game: Game) {
    this.game = game;
    this.core = new PlayerCore(x, y, "@", "#ff0", game.getDisplay());
    this.core.draw();
  }

  act(): void {
    this.game.getRotEngine().lock();
    window.addEventListener("keydown", this);
  }

  handleEvent(e: KeyboardEvent): void {
    const keyMap: Record<number, number> = {
      38: 0,
      33: 1,
      39: 2,
      34: 3,
      40: 4,
      35: 5,
      37: 6,
      36: 7,
    };

    const code = e.keyCode;

    if (code === 13 || code === 32) {
      const engine = this.game.getEngine();
      engine.open_box(this.core, this.core.x(), this.core.y());
      return;
    }

    const dirIndex = keyMap[code];
    if (dirIndex === undefined) {
      return;
    }

    const dir = ROT.DIRS[8][dirIndex];
    const newX = this.core.x() + dir[0];
    const newY = this.core.y() + dir[1];

    const engine = this.game.getEngine();
    if (!engine.free_cell(newX, newY)) {
      return;
    }

    engine.move_player(this.core, newX, newY);
    window.removeEventListener("keydown", this);
    this.game.getRotEngine().unlock();
  }

  getX(): number {
    return this.core.x();
  }

  getY(): number {
    return this.core.y();
  }
}

async function run(): Promise<void> {
  await init();
  const game = new Game();
  game.init();
}

run().catch((err) => {
  console.error("Failed to initialize wasm module", err);
});



